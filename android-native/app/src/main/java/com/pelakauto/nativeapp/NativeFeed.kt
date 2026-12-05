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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException

@Composable
internal fun NativeFeedCard(car: Car, session: PelakSession?, cached: Boolean, saved: Boolean, favoriteBusy: Boolean,
    onFavorite: (() -> Unit)?, social: NativeSocialState?, onLogin: () -> Unit, onComments: () -> Unit, onOpen: () -> Unit) {
    val context = LocalContext.current
    val navy = Color(0xFF10233F)
    val muted = Color(0xFF52647A)
    Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = Color.White)) {
        Column(Modifier.fillMaxWidth().padding(12.dp)) {
            Text(car.title, fontWeight = FontWeight.Bold, color = navy, fontSize = 17.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            val model = listOf(car.make,car.model,car.trim).filter(::listingHasValue).joinToString(" · ")
            if (model.isNotBlank()) Text(model,color = muted,fontSize = 12.sp)
        }
        val count = car.imagePaths.size
        Box(Modifier.fillMaxWidth().aspectRatio(4f / 3f).background(Color(0xFFEDF1F5))) {
            if (count > 0) {
                val pager = rememberPagerState(pageCount = { count })
                HorizontalPager(state = pager,modifier = Modifier.fillMaxSize(),beyondViewportPageCount = 0) { i ->
                    CarPhoto(car.imagePaths.getOrNull(i),car.title,null,
                        Modifier.fillMaxSize().then(if (cached) Modifier else Modifier.clickable(onClick = onOpen)),
                        thumbnail = true, cacheOnly = cached)
                }
                ListingPhotoCount(pager.currentPage,count,Modifier.align(Alignment.BottomEnd).padding(8.dp))
            } else CarPhoto(null,car.title,null,Modifier.fillMaxSize())
        }
        if (!cached) {
            if (social != null) NativeSocialBar(social,car,session,onLogin,onComments)
            Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp),horizontalArrangement = Arrangement.SpaceBetween,verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = {
                    try {
                        context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT,car.title + "\nhttps://pelakauto.ir/?listing=" + Uri.encode(car.id) + "&src=share")
                        },"اشتراک‌گذاری آگهی"))
                    } catch (_: android.content.ActivityNotFoundException) {
                        Toast.makeText(context,"برنامه اشتراک‌گذاری پیدا نشد.",Toast.LENGTH_SHORT).show()
                    }
                }) { Text("↗ اشتراک‌گذاری") }
                if (onFavorite != null) TextButton(onClick = onFavorite,enabled = !favoriteBusy) { Text(if (saved) "★ نشان‌شده" else "☆ نشان") }
            }
        }
        HorizontalDivider()
        Column(Modifier.fillMaxWidth().padding(12.dp),verticalArrangement = Arrangement.spacedBy(5.dp)) {
            if ((car.priceNegotiable || listingHasValue(car.price)) && listingHasValue(car.priceLabel())) {
                Text(listingDisplayNumber(car.priceLabel()),fontWeight = FontWeight.Bold,color = navy,fontSize = 19.sp)
            }
            val location = listOf(car.city,car.country).filter(::listingHasValue).joinToString("، ")
            val meta = listOfNotNull(car.year.takeIf { it in 1950..2100 }?.toString(),car.mileageKm?.let { listingMileageLabel(it) },location.takeIf { it.isNotBlank() }).joinToString(" · ")
            if (meta.isNotBlank()) Text(meta,fontSize = 12.sp,color = muted)
            val status = when(car.vehicleStatus) { "abroad" -> "خارج از کشور"; "in_transit" -> "در مسیر"; "customs" -> "گمرک"; "ready" -> "آماده تحویل"; else -> "" }
            if (status.isNotBlank()) Text(status,fontSize = 12.sp,color = muted)
            listingPublicationLabel(car)?.let { Text(it,fontSize = 11.sp,color = muted) }
            if (!cached) OutlinedButton(onClick = onOpen,modifier = Modifier.fillMaxWidth()) { Text("مشاهده آگهی کامل") }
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
    Column(Modifier.fillMaxSize()) {
        Text("کشف پلاک",style = MaterialTheme.typography.headlineSmall,fontWeight = FontWeight.Bold,modifier = Modifier.padding(12.dp))
        Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp),horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("تازه‌ها","عکس‌دار","آماده تحویل").forEachIndexed { index,label ->
                FilterChip(selected = mode == index,onClick = { mode = index },label = { Text(label,fontSize = 11.sp) })
            }
        }
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (error) Row(verticalAlignment = Alignment.CenterVertically) {
            Text("دریافت آگهی‌ها ناموفق بود.",Modifier.padding(8.dp).weight(1f))
            TextButton(onClick = { revision++ }) { Text("تلاش مجدد") }
        }
        if (!loading && !error && visible.isEmpty()) Text("آگهی مطابق این بخش پیدا نشد.",Modifier.padding(16.dp))
        LazyColumn(Modifier.fillMaxSize(),contentPadding = PaddingValues(10.dp),verticalArrangement = Arrangement.spacedBy(12.dp)) {
            items(visible,key = { it.id }) { car ->
                NativeFeedCard(car,session,false,car.id in favoriteIds,favoriteBusy,{ onFavorite(car) },social,onLogin,{ onComments(car) },{ onOpen(car) })
            }
        }
    }
}
