package com.pelakauto.nativeapp

import android.content.Context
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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.request.CachePolicy
import coil.request.ImageRequest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.async
import kotlinx.coroutines.Deferred
import org.json.JSONArray
import org.json.JSONObject
import java.math.BigDecimal

internal val publicMarketCategories = setOf("property", "motor", "services", "parts", "car_wanted",
    "newspaper", "jobs", "lost_items", "lost_documents", "roommates")
internal val marketUuid = Regex("^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$", RegexOption.IGNORE_CASE)
private val marketTime = Regex("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,9})?(?:Z|[+-]\\d{2}:\\d{2})$")
internal fun marketPhotoPath(id: String, path: String): Boolean =
    marketUuid.matches(id) && path.startsWith("$id/") && path.endsWith(".jpg") &&
        marketUuid.matches(path.removePrefix("$id/").removeSuffix(".jpg"))

internal data class NativeMarketAd(val id: String, val category: String, val title: String, val city: String,
    val details: Map<String, String>, val amountToman: String?, val intent: String,
    val photos: List<String>, val publishedAt: String?) {
    val label: String get() = when (category) {
        "property" -> "املاک"; "motor" -> "موتورسیکلت"; "parts" -> "لوازم یدکی"
        "services" -> "خدمات و کسب‌وکارها"; "car_wanted" -> "درخواست خرید خودرو"
        "jobs" -> "فرصت شغلی"; "lost_items", "lost_documents" -> "گمشده و پیداشده"
        "roommates" -> "هم‌خانه"; else -> "روزنامه"
    }
    val officialUrl: String get() = "https://pelakauto.ir" + when (category) {
        "property" -> "/property/"; "motor" -> "/motorcycles/"; "parts" -> "/parts/"
        "services" -> "/services/"; "car_wanted" -> "/wanted-cars/"; else -> "/newspaper/"
    } + "?ad=" + Uri.encode(id) + (if (category in setOf("jobs","lost_items","lost_documents","roommates")) "&section=" + category else "")
    val shareUrl: String get() = "https://pelakauto.ir/all/?focus=ad:" + Uri.encode(id)
    // Presentation adapter only. It is never passed to vehicle APIs, favorites, or comments.
    fun cardPresentation(): Car {
        val factNames = setOf("نوع معامله", "نوع درخواست خرید یا اجاره", "نوع ملک", "متراژ (متر مربع)", "محله",
            "مدل", "مدل موردنظر", "سال ساخت", "نام قطعه", "وضعیت قطعه", "برند و مدل موردنظر",
            "نوع همکاری", "نوع وسیله", "نوع مدرک", "نوع درخواست", "محدودهٔ خدمت")
        val facts = details.entries.filter { it.key in factNames }.take(3).map { it.value.take(60) }
        return Car(id=id, userId="", title=title, make=label, model=facts.joinToString(" · "), trim="",
            year=0, mileageKm=null, price=amountToman?.toBigDecimalOrNull()?.multiply(BigDecimal.TEN)?.toPlainString(),
            priceNegotiable=false, currency="IRR", country="", city=city, description="", vehicleStatus="",
            listingStatus="published", imagePaths=photos, sellerPhone="", publishedAt=publishedAt)
    }
}
internal fun parsePublicMarketAds(raw: String): List<NativeMarketAd> {
    val array = JSONArray(raw)
    return (0 until array.length()).map { index ->
        val row = array.getJSONObject(index)
        val id = row.getString("id")
        val category = row.getString("category")
        require(marketUuid.matches(id) && category in publicMarketCategories)
        val detail = row.opt("details")
        val obj = when (detail) {
            is JSONObject -> detail
            is String -> runCatching { JSONObject(detail) }.getOrNull()
            else -> null
        }
        val fields = obj?.keys()?.asSequence()?.take(50)?.mapNotNull { key ->
            val value = obj?.opt(key) as? String
            if (value.isNullOrBlank()) null else key to value.take(300)
        }?.toMap().orEmpty()
        val paths = row.optJSONArray("photo_paths")
        val photos = if (category == "lost_documents" || paths == null) emptyList() else
            (0 until paths.length()).mapNotNull { paths.optString(it).takeIf { path -> marketPhotoPath(id,path) } }.distinct().take(8)
        NativeMarketAd(id, category, row.getString("title"), row.optString("city").takeUnless { it == "null" }.orEmpty(),
            fields, row.opt("amount_toman")?.takeUnless { it == JSONObject.NULL }?.toString(),
            row.optString("intent", "offer"), photos, row.optString("published_at").takeIf { marketTime.matches(it) })
    }
}
internal fun marketCategoryFilter(destination: MarketplaceDestination): Set<String> = when (destination) {
    MarketplaceDestination.PROPERTY -> setOf("property")
    MarketplaceDestination.MOTOR -> setOf("motor")
    MarketplaceDestination.MARKET -> setOf("services","parts")
    MarketplaceDestination.NEWS -> setOf("newspaper","jobs","lost_items","lost_documents","roommates")
    MarketplaceDestination.ALL -> publicMarketCategories
    else -> emptySet()
}
internal fun marketSearchTerm(text: String): String = text.replace(Regex("[^\\p{L}\\p{N}\\s]"), " ").trim().replace(Regex("\\s+"), " ").take(80)
internal data class NativeMarketCursor(val id: String, val time: String?) {
    init { require(marketUuid.matches(id) && (time == null || marketTime.matches(time))) }
    fun parameters(): String {
        val stamp = time ?: return "&published_at=is.null&id=lt." + id
        return "&or=(published_at.lt." + Uri.encode(stamp) + ",and(published_at.eq." + Uri.encode(stamp) + ",id.lt." + id + "),published_at.is.null)"
    }
}

internal fun openOfficialMarketAd(context: Context, ad: NativeMarketAd, share: Boolean = false) {
    try {
        if (share) context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"; putExtra(Intent.EXTRA_TEXT, ad.title + "\n" + ad.shareUrl)
        }, "اشتراک‌گذاری آگهی"))
        else context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(ad.officialUrl)))
    } catch (_: android.content.ActivityNotFoundException) {
        Toast.makeText(context, "برنامهٔ مناسب برای باز کردن آگهی پیدا نشد.", Toast.LENGTH_SHORT).show()
    }
}

@Composable
internal fun NativeCategoryGallery(ad: NativeMarketAd, api: PelakApi,
    photoLoader: suspend (String) -> String? = { api.publicCategoryPhoto(ad.id,it) }, full: Boolean = false, onOpen: () -> Unit) {
    val count = ad.photos.size
    if (count == 0) {
        Box(Modifier.fillMaxSize().background(Color(0xFFEDF1F5)).clickable(onClick = onOpen), contentAlignment = Alignment.Center) {
            Text(ad.label, fontWeight = FontWeight.SemiBold, color = Color(0xFF52647A))
        }
        return
    }
    val pager = rememberCycleGalleryPager(count)
    val scope = rememberCoroutineScope()
    val urls = remember(ad.id,ad.photos) { mutableMapOf<String,Pair<Long,Deferred<String?>>>() }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Rtl) {
        HorizontalPager(state = pager, modifier = Modifier.fillMaxSize().testTag("category-gallery-" + ad.id),
            beyondViewportPageCount = if (count > 1) 1 else 0) { page ->
            val path = ad.photos[galleryLogicalIndex(page,count)]
            val context = LocalContext.current
            var retry by remember(path) { mutableIntStateOf(0) }
            var failed by remember(path,retry) { mutableStateOf(false) }
            var loaded by remember(path,retry) { mutableStateOf(false) }
            val url by produceState<String?>(null, path, retry) {
                value = null
                val now=android.os.SystemClock.elapsedRealtime()
                val pending=synchronized(urls) {
                    val previous=urls[path]
                    if (retry==0 && previous!=null && previous.first>now) previous.second
                    else scope.async { photoLoader(path) }.also { urls[path]=(now+120_000L) to it }
                }
                value=try {pending.await()} catch(cancel:CancellationException){throw cancel} catch(_:Exception){null}
                failed=value==null
                if(failed) synchronized(urls){if(urls[path]?.second===pending) urls.remove(path)}
            }
            Box(Modifier.fillMaxSize().background(Color(0xFFEDF1F5)), contentAlignment = Alignment.Center) {
                if (url != null) {
                    val request = remember(url, path) { ImageRequest.Builder(context).data(url)
                        .diskCachePolicy(CachePolicy.DISABLED).memoryCacheKey("market-public:" + path)
                        .crossfade(false).build() }
                    AsyncImage(request, ad.title, Modifier.fillMaxSize().clickable(onClick = onOpen),
                        contentScale = if (full || ad.category == "services") ContentScale.Fit else ContentScale.Crop,
                        onSuccess = { loaded = true; failed = false },
                        onError = { failed = true })
                }
                if (failed) TextButton(onClick = { retry++ }) { Text("تلاش مجدد برای عکس") }
                else if (!loaded) ListingPhotoWaiting()
            }
        }
        }
        ListingPhotoCount(galleryLogicalIndex(pager.currentPage,count),count,Modifier.align(Alignment.BottomCenter).padding(8.dp))
    }
}

@Composable
internal fun NativeCategoryBrowse(destination: MarketplaceDestination, api: PelakApi,
    session: PelakSession?, social: NativeSocialState, favoriteIds: Set<String>, favoriteBusy: Boolean,
    onFavorite: (Car) -> Unit, onLogin: () -> Unit, onComments: (Car) -> Unit, onOpenCar: (Car) -> Unit,
    onChoose: (MarketplaceDestination) -> Unit) {
    val context = LocalContext.current
    var selectedAd by remember(destination) { mutableStateOf<NativeMarketAd?>(null) }
    selectedAd?.let { ad -> NativeMarketDetail(ad, api, onClose = { selectedAd = null }) }
    var query by rememberSaveable(destination.name) { mutableStateOf("") }
    var city by rememberSaveable(destination.name) { mutableStateOf("") }
    var revision by rememberSaveable(destination.name) { mutableIntStateOf(0) }
    var rows by remember(destination, query, city, revision) { mutableStateOf<List<NativeMarketRow>>(emptyList()) }
    var cursor by remember(destination, query, city, revision) { mutableStateOf<NativeMarketCursor?>(null) }
    var more by remember(destination, query, city, revision) { mutableStateOf(true) }
    var loading by remember(destination, query, city, revision) { mutableStateOf(false) }
    var error by remember(destination, query, city, revision) { mutableStateOf(false) }
    var nextRequest by remember(destination, query, city, revision) { mutableIntStateOf(0) }
    LaunchedEffect(destination, query, city, revision, nextRequest) {
        loading = true; error = false
        try {
            if (nextRequest == 0) delay(300)
            val page = api.publicMarketPage(destination, query, city, cursor)
            rows = (rows + page).distinctBy { it.kind + ":" + it.id }
            more = page.size == 18
            cursor = page.lastOrNull()?.let { NativeMarketCursor(it.id,it.time) } ?: cursor
        } catch (cancel: CancellationException) { throw cancel }
        catch (_: Exception) { error = true }
        finally { loading = false }
    }
    LazyColumn(Modifier.fillMaxSize().testTag("native-market-catalogue"), contentPadding = PaddingValues(bottom = 14.dp),
        verticalArrangement = Arrangement.spacedBy(9.dp)) {
        item("market-controls") {
            MarketplaceCategoryGrid(destination,onChoose)
            Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp),verticalArrangement = Arrangement.spacedBy(7.dp)) {
                OutlinedTextField(query,{ query=it }, label={Text("جستجو در " + destination.title)},singleLine = true,
                    modifier=Modifier.fillMaxWidth())
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(city,{ city=it }, label={Text("شهر")}, singleLine=true,modifier=Modifier.weight(1f))
                    TextButton(onClick={query="";city="";revision++}) { Text("پاک کردن") }
                }
                Text("جدیدترین آگهی‌ها",fontWeight=FontWeight.Bold,color=Color(0xFF11243D))
                if (destination == MarketplaceDestination.MARKET || destination == MarketplaceDestination.PROPERTY || destination == MarketplaceDestination.MOTOR)
                    TextButton(onClick={ openMarketplaceDestination(context,destination) }) { Text("فروشگاه‌ها و فیلترهای تخصصی · ادامه در وب پلاک") }
            }
        }
        items(rows,key={it.kind + ":" + it.id}) { row ->
            Box(Modifier.padding(horizontal = 10.dp)) {
                val car = row.car
                val ad = row.ad
                if (car != null) NativeFeedCard(car,session,false,car.id in favoriteIds,favoriteBusy,
                    { onFavorite(car) },social,onLogin,{onComments(car)},{onOpenCar(car)})
                else if (ad != null) NativeFeedCard(ad.cardPresentation(),null,false,false,false,null,null,{}, {},
                    {selectedAd=ad},marketMedia = { NativeCategoryGallery(ad,api) {selectedAd=ad} },
                    marketShare = {openOfficialMarketAd(context,ad,true)},marketDetailLabel = "مشاهده آگهی کامل")
            }
        }
        item("market-footer") {
            when {
                error -> Column(Modifier.fillMaxWidth().padding(12.dp),horizontalAlignment=Alignment.CenterHorizontally) {
                    Text("دریافت آگهی‌ها ناموفق بود.")
                    TextButton(onClick={nextRequest++}) {Text("تلاش مجدد")}
                }
                loading -> LinearProgressIndicator(Modifier.fillMaxWidth().padding(12.dp))
                more -> {
                    Text("در حال دریافت ادامه آگهی‌ها…",Modifier.padding(12.dp))
                    LaunchedEffect(rows.size, more, loading, error) { if (rows.isNotEmpty() && !loading && !error) nextRequest++ }
                }
                rows.isEmpty() -> Text("آگهی مطابق جستجو پیدا نشد.",Modifier.padding(16.dp))
            }
        }
    }
}

internal data class NativeMarketRow(val car: Car? = null, val ad: NativeMarketAd? = null) {
    init { require((car != null) xor (ad != null)) }
    val id get() = car?.id ?: ad!!.id
    val kind get() = if (car != null) "car" else "ad"
    val time get() = car?.publishedAt ?: ad?.publishedAt
}

// Parse Postgres UTC values without relying on java.time on Android 7. Fractions
// are retained as a separate sort key so same-second posts do not reorder.
private fun marketTimeKey(time: String?): Pair<Long,String> {
    if (time == null || !marketTime.matches(time)) return Long.MIN_VALUE to ""
    val fraction = Regex("\\.(\\d+)").find(time)?.groupValues?.get(1).orEmpty().padEnd(9,'0')
    val plain = time.replace(Regex("\\.\\d+"),"")
    val date = runCatching {
        java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX",java.util.Locale.US).apply { isLenient=false }.parse(plain)
    }.getOrNull()
    return (date?.time ?: Long.MIN_VALUE) to fraction
}
internal fun mergeMarketRows(cars: List<Car>, ads: List<NativeMarketAd>, limit: Int = 18): List<NativeMarketRow> =
    (cars.map { NativeMarketRow(car=it) } + ads.map {NativeMarketRow(ad=it)})
        .distinctBy {it.kind + ":" + it.id}
        .sortedWith(compareByDescending<NativeMarketRow> {marketTimeKey(it.time).first}
            .thenByDescending {marketTimeKey(it.time).second}.thenByDescending {it.id}).take(limit)
