package com.pelakauto.nativeapp

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.BorderStroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException

internal fun shareNativeListing(context: android.content.Context, car: Car) {
    try {
        context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, car.title + "\nhttps://pelakauto.ir/?listing=" + Uri.encode(car.id) + "&src=share")
        }, "اشتراک‌گذاری آگهی"))
    } catch (_: android.content.ActivityNotFoundException) {
        Toast.makeText(context, "برنامه اشتراک‌گذاری پیدا نشد.", Toast.LENGTH_SHORT).show()
    }
}

@Composable
internal fun NativeFeedCard(car: Car, session: PelakSession?, cached: Boolean, saved: Boolean, favoriteBusy: Boolean,
    onFavorite: (() -> Unit)?, social: NativeSocialState?, onLogin: () -> Unit, onComments: () -> Unit, onOpen: () -> Unit,
    coverWarmup: ListingPhotoWarmup<androidx.compose.ui.graphics.ImageBitmap>? = null,
    onCoverReady: () -> Unit = {},
    marketMedia: (@Composable () -> Unit)? = null,
    marketShare: (() -> Unit)? = null,
    marketDetailLabel: String = "مشاهده آگهی کامل",
    marketActions: (@Composable () -> Unit)? = null
) {
    val context = LocalContext.current
    val navy = Color(0xFF10233F)
    val muted = Color(0xFF52647A)
    Card(Modifier.fillMaxWidth().testTag("feed-card-"+car.id), shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = Color.White), border = BorderStroke(1.dp, Color(0xFFE0E7EF))) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 9.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(car.title, fontWeight = FontWeight.Bold, color = navy, fontSize = 17.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            val model = listOf(car.make,car.model,car.trim).filter(::listingHasValue).joinToString(" · ")
            if (model.isNotBlank() && model != car.title) Text(model,color = muted,fontSize = 12.sp,maxLines = 1,overflow = TextOverflow.Ellipsis)
        }
        val count = car.imagePaths.size
        Box(Modifier.fillMaxWidth().aspectRatio(if (count > 0) 1f else 2f).background(Color(0xFFEDF1F5))) {
            if (marketMedia != null) marketMedia()
            else if (count > 0) {
                val pager = rememberCycleGalleryPager(count)
                val displayed = remember(car.imagePaths) { mutableStateMapOf<String, Boolean>() }
                val warm = if (!cached) PrefetchAdjacentListingPhoto(car.imagePaths, galleryLogicalIndex(pager.settledPage,count), displayed.keys, null, ListingPhotoSize.CARD, cyclic = true,listingId=car.id.takeIf{car.listingStatus=="published"},relayIndices=car.photoRelayIndices) else null
                CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Rtl) {
                HorizontalPager(state = pager,modifier = Modifier.fillMaxSize().testTag("feed-gallery-"+car.id),beyondViewportPageCount = 0) { physical ->
                    val i = galleryLogicalIndex(physical,count)
                    // Adjacent pages may already be composed to keep swiping smooth.
                    // Only the selected photo should expose the listing's accessible label.
                    CarPhoto(car.imagePaths.getOrNull(i),car.title.takeIf { physical == pager.currentPage },null,
                        Modifier.fillMaxSize().then(if (cached) Modifier else Modifier.clickable(onClick = onOpen)),
                        thumbnail = true, cacheOnly = cached, warmup = if (i == 0) coverWarmup ?: warm else warm,
                        publicRelayUrl=car.id.takeIf{car.listingStatus=="published"}?.let{id->car.photoRelayIndices.getOrNull(i)?.let{idx->publicListingPhotoRelay(id,false,idx,true)}},
                        showWait = !cached && physical != galleryCycleInitial(count),
                        onPhotoReady = {
                            car.imagePaths.getOrNull(i)?.let { displayed[it] = true }
                            if (i == 0) onCoverReady()
                        })
                }
                }
                ListingPhotoCount(galleryLogicalIndex(pager.currentPage,count),count,Modifier.align(Alignment.BottomCenter).padding(8.dp))
            } else CarPhoto(null,car.title,null,Modifier.fillMaxSize())
        }
        HorizontalDivider()
        Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),verticalArrangement = Arrangement.spacedBy(3.dp)) {
            if ((car.priceNegotiable || listingHasValue(car.price)) && listingHasValue(car.priceLabel())) {
                Text(listingDisplayNumber(car.priceLabel()),fontWeight = FontWeight.Bold,color = navy,fontSize = 19.sp)
            }
            val location = listOf(car.city,car.country).filter(::listingHasValue).joinToString("، ")
            val meta = listOfNotNull(car.year.takeIf { it in 1950..2100 }?.toString(),car.mileageKm?.let { listingMileageLabel(it) },location.takeIf { it.isNotBlank() }).joinToString(" · ")
            if (meta.isNotBlank()) Text(meta,fontSize = 12.sp,color = muted,maxLines = 2,overflow = TextOverflow.Ellipsis)
            val status = when(car.vehicleStatus) { "abroad" -> "خارج از کشور"; "in_transit" -> "در مسیر"; "customs" -> "گمرک"; "ready" -> "آماده تحویل"; else -> "" }
            Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (status.isNotBlank()) Text(status,fontSize = 11.sp,color = navy,modifier = Modifier.background(Color(0xFFE8EEF5),RoundedCornerShape(6.dp)).padding(horizontal = 7.dp,vertical = 3.dp))
                Spacer(Modifier.weight(1f))
                listingPublicationLabel(car)?.let { Text(it,fontSize = 11.sp,color = muted,maxLines = 1,overflow = TextOverflow.Ellipsis) }
            }
            if (!cached) TextButton(onClick = onOpen,modifier = Modifier.fillMaxWidth().heightIn(min = 44.dp).testTag("open-listing-"+car.id),shape = RoundedCornerShape(9.dp),colors = ButtonDefaults.textButtonColors(containerColor = Color(0xFFEDF2F7),contentColor = navy)) { Text(marketDetailLabel,fontSize = 13.sp,fontWeight = FontWeight.SemiBold) }
        }
        if (!cached) {
            HorizontalDivider(color = Color(0xFFE0E7EF), modifier = Modifier.padding(horizontal = 10.dp))
            val share: () -> Unit = marketShare ?: { shareNativeListing(context, car) }
            if(marketActions!=null)marketActions()
            else if (social != null) NativeSocialBar(social, car, session, onLogin, onComments, share, onFavorite, saved, favoriteBusy)
            else androidx.compose.runtime.CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Ltr) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    PelakFeedAction("share", "اشتراک‌گذاری", onClick = share)
                    Spacer(Modifier.weight(1f))
                    if (onFavorite != null) PelakFeedAction("bookmark", "نشان", selected = saved, enabled = !favoriteBusy, onClick = onFavorite)
                }
            }
        }
    }
}

@Composable
internal fun NativeDiscoverPanel(api: PelakApi, session: PelakSession?, social: NativeSocialState,
    favoriteIds: Set<String>, favoriteBusy: Boolean, onFavorite: (Car) -> Unit, onLogin: () -> Unit,
    onComments: (Car) -> Unit, onOpen: (Car) -> Unit) {
    var cars by remember { mutableStateOf<List<Car>>(emptyList()) }
    var mode by remember { mutableIntStateOf(0) }
    var revision by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf(false) }
    LaunchedEffect(revision) {
        loading = true; error = false
        try { cars = api.published(pageSize = 100) }
        catch (c: CancellationException) { throw c }
        catch (_: Exception) { error = true }
        finally { loading = false }
    }
    val visible = remember(cars,mode) {
        when(mode) { 1 -> cars.filter { it.imagePaths.isNotEmpty() }; 2 -> cars.filter { it.vehicleStatus == "ready" }; else -> cars }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(10.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item(key = "discover-controls") { Column {
        Text("کشف پلاک",style = MaterialTheme.typography.headlineSmall,fontWeight = FontWeight.Bold,modifier = Modifier.padding(12.dp))
        Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp),horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("تازه‌ها","عکس‌دار","آماده تحویل").forEachIndexed { index,label ->
                FilterChip(selected = mode == index,onClick = { mode = index },modifier = Modifier.weight(1f),label = { Text(label,fontSize = 10.sp,maxLines = 1,overflow = TextOverflow.Ellipsis) })
            }
        }
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (error) Row(verticalAlignment = Alignment.CenterVertically) {
            Text("دریافت آگهی‌ها ناموفق بود.",Modifier.padding(8.dp).weight(1f))
            TextButton(onClick = { revision++ }) { Text("تلاش مجدد") }
        }
        if (!loading && !error && visible.isEmpty()) Text("آگهی مطابق این بخش پیدا نشد.",Modifier.padding(16.dp))
        } }
            items(visible.distinctBy { it.id },key = { it.id }) { car ->
                NativeFeedCard(car,session,false,car.id in favoriteIds,favoriteBusy,{ onFavorite(car) },social,onLogin,{ onComments(car) },{ onOpen(car) })
            }
    }
}

private val feedGlyphs = mapOf(
    "like" to "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z",
    "dislike" to "M7 3v12m0-12H3v12h4m0-12h11a2 2 0 0 1 2 2l-1 8a2 2 0 0 1-2 2h-4l1 5a2 2 0 0 1-3 1l-4-6",
    "comments" to "M21 11.5a9 9 0 0 1-9 9c-1.8 0-3.5-.5-5-1.5l-4 1 1-4a9 9 0 1 1 17-4.5Z",
    "share" to "M22 2 7 11l-5-2 20-7ZM22 2l-7 20-4-10M11 12l11-10",
    "bookmark" to "M6 3h12v18l-6-4-6 4z",
    "listings" to "M3 16v-4l2-5h14l2 5v4M3 12h18M5 16v3m14-3v3M7 14h.01M17 14h.01",
    "discover" to "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM16 8l-2 6-6 2 2-6Z",
    "post" to "M12 5v14M5 12h14M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
    "account" to "M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5 21v-2a7 7 0 0 1 14 0v2"
)

internal fun nativeSocialCount(count: Int): String = count.coerceAtLeast(0).toString().map { '۰' + (it - '0') }.joinToString("")

@Composable
internal fun PelakGlyph(kind: String, color: Color, modifier: Modifier = Modifier.size(24.dp), selected: Boolean = false) {
    val path = remember(kind) { androidx.compose.ui.graphics.vector.PathParser().parsePathString(requireNotNull(feedGlyphs[kind])).toPath() }
    androidx.compose.foundation.Canvas(modifier) {
        scale(size.width / 24f, size.height / 24f, pivot = androidx.compose.ui.geometry.Offset.Zero) {
            if (selected && (kind == "like" || kind == "bookmark")) drawPath(path, if (kind == "bookmark") Color(0xFFD6A74C) else color)
            drawPath(path, color, style = androidx.compose.ui.graphics.drawscope.Stroke(width = 1.8f,
                cap = androidx.compose.ui.graphics.StrokeCap.Round, join = androidx.compose.ui.graphics.StrokeJoin.Round))
        }
    }
}

@Composable
internal fun PelakFeedAction(kind: String, label: String, count: String? = null, selected: Boolean = false, enabled: Boolean = true, modifier: Modifier = Modifier, fixedSocialSlot:Boolean=false, onClick: () -> Unit) {
    val navy = Color(0xFF10233F)
    val color = when { selected && kind == "like" -> Color(0xFFD52F50); !enabled -> navy.copy(alpha = 0.45f); selected && kind == "bookmark" -> Color(0xFFA77820); else -> navy }
    if(fixedSocialSlot) {
        Column(modifier.height(55.dp)
            .semantics{contentDescription=label;this.selected=selected}
            .clickable(enabled=enabled,role=androidx.compose.ui.semantics.Role.Button,onClick=onClick),
            horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center){
            PelakGlyph(kind,color,Modifier.size(21.dp),selected)
            Box(Modifier.fillMaxWidth().height(16.dp),contentAlignment=Alignment.Center){
                if(count!=null)Text(count,fontSize=10.sp,fontWeight=FontWeight.SemiBold,color=color,maxLines=1,overflow=TextOverflow.Ellipsis,softWrap=false)
            }
        }
        return
    }
    Row(modifier.heightIn(min = 48.dp).widthIn(min = 44.dp)
        .semantics { contentDescription = label; this.selected = selected }
        .clickable(enabled = enabled, role = androidx.compose.ui.semantics.Role.Button, onClick = onClick)
        .padding(horizontal = 3.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
        PelakGlyph(kind,color,Modifier.size(23.dp),selected)
        if (count != null) {
            Spacer(Modifier.width(3.dp))
            Text(count,fontSize = 13.sp,fontWeight = FontWeight.SemiBold,color = color,maxLines = 1,softWrap = false,overflow = TextOverflow.Ellipsis)
        }
    }
}
