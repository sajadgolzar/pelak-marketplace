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
    "newspaper", "jobs", "lost_items", "lost_documents", "roommates", "other")
internal val marketUuid = Regex("^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$", RegexOption.IGNORE_CASE)
private val marketTime = Regex("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,9})?(?:Z|[+-]\\d{2}:\\d{2})$")
internal fun marketPhotoPath(id: String, path: String): Boolean =
    marketUuid.matches(id) && path.startsWith("$id/") && path.endsWith(".jpg") &&
        marketUuid.matches(path.removePrefix("$id/").removeSuffix(".jpg"))

internal data class NativeMarketAd(val id: String, val category: String, val title: String, val city: String,
    val details: Map<String, String>, val amountToman: String?, val intent: String,
    val photos: List<String>, val publishedAt: String?,val photoRelayIndices:List<Int> = photos.indices.toList()) {
    val label: String get() = when (category) {
        "property" -> "املاک"; "motor" -> "موتورسیکلت"; "parts" -> "لوازم یدکی"
        "services" -> "خدمات و کسب‌وکارها"; "car_wanted" -> "درخواست خرید خودرو"
        "jobs" -> "فرصت شغلی"; "lost_items", "lost_documents" -> "گمشده و پیداشده"
        "roommates" -> "هم‌خانه"; "other" -> "سایر"; else -> "روزنامه"
    }
    val officialUrl: String get() = "https://pelakauto.ir" + when (category) {
        "property" -> "/property/"; "motor" -> "/motorcycles/"; "parts" -> "/parts/"
        "services" -> "/services/"; "car_wanted" -> "/wanted-cars/"; "other" -> "/all/"; else -> "/newspaper/"
    } + (if(category=="other")"?focus=ad:" else "?ad=") + Uri.encode(id) + (if (category in setOf("jobs","lost_items","lost_documents","roommates")) "&section=" + category else "")
    val shareUrl: String get() = "https://pelakauto.ir/all/?focus=ad:" + Uri.encode(id)
    // Presentation adapter only. It is never passed to vehicle APIs or vehicle-owned social state.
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
    return (0 until array.length()).mapNotNull { index ->
        val row = array.optJSONObject(index) ?: return@mapNotNull null
        val id = row.optString("id")
        val category = row.optString("category")
        if(!marketUuid.matches(id)||category !in publicMarketCategories)return@mapNotNull null
        val detail = row.opt("details")
        val obj = when (detail) {
            is JSONObject -> detail
            is String -> runCatching { JSONObject(detail) }.getOrNull()
            else -> null
        }
        val fields = obj?.keys()?.asSequence()?.take(50)?.mapNotNull { key ->
            val value = obj?.opt(key) as? String
            if (value.isNullOrBlank()) null else key to value.take(1300)
        }?.toMap().orEmpty()
        val paths = row.optJSONArray("photo_paths")
        val indexed=if(category=="lost_documents"||paths==null)emptyList() else (0 until paths.length()).mapNotNull{idx->paths.optString(idx).takeIf{path->marketPhotoPath(id,path)}?.let{idx to it}}.distinctBy{it.second}.take(8)
        NativeMarketAd(id, category, row.optString("title").takeIf{it.isNotBlank()}?:return@mapNotNull null, row.optString("city").takeUnless { it == "null" }.orEmpty(),
            fields, row.opt("amount_toman")?.takeUnless { it == JSONObject.NULL }?.toString(),
            row.optString("intent", "offer"),indexed.map{it.second},row.optString("published_at").takeIf{marketTime.matches(it)},indexed.map{it.first})
    }
}
internal fun marketCategoryFilter(destination: MarketplaceDestination): Set<String> = when (destination) {
    MarketplaceDestination.PROPERTY -> setOf("property")
    MarketplaceDestination.MOTOR -> setOf("motor")
    MarketplaceDestination.VEHICLES -> setOf("motor","car_wanted")
    MarketplaceDestination.OTHER -> setOf("other")
    MarketplaceDestination.MARKET -> setOf("services","parts")
    MarketplaceDestination.NEWS -> setOf("newspaper","jobs","lost_items","lost_documents","roommates")
    MarketplaceDestination.ALL -> publicMarketCategories
    else -> emptySet()
}
// The same anonymous, no-store first-page API used by the web home. Validate
// its exact public data envelope before use, otherwise use normal REST paging.
internal const val FAST_MARKET_PAGE=12
internal fun validNativeMixedFeed(raw:String,nowMillis:Long):Pair<JSONArray,JSONArray>?=runCatching {
    val p=JSONObject(raw)
    if(p.optInt("v")!=1||p.opt("propertyReady")!=true)return@runCatching null
    val snapshot=marketTimeKey(p.optString("snapshot")).first
    if(snapshot==Long.MIN_VALUE||kotlin.math.abs(nowMillis-snapshot)>120000L)return@runCatching null
    val cars=p.optJSONArray("car")?:return@runCatching null
    val catalog=p.optJSONArray("catalog")?:return@runCatching null
    if(cars.length()>13||catalog.length()>25)return@runCatching null
    fun valid(rows:JSONArray,car:Boolean):Boolean {
        val seen=mutableSetOf<String>()
        for(i in 0 until rows.length()){
            val row=rows.optJSONObject(i)?:return false
            val id=row.optString("id");if(!marketUuid.matches(id)||!seen.add(id.lowercase())||!row.has("expires_at"))return false
            if(!row.isNull("expires_at")&&marketTimeKey(row.optString("expires_at")).first<=nowMillis)return false
            if(car&&row.optString("listing_status")!="published")return false
            if(!car&&row.optString("category") !in publicMarketCategories)return false
            if(!row.has("published_at")||(!row.isNull("published_at")&&!marketTime.matches(row.optString("published_at"))))return false
            val paths=row.optJSONArray(if(car)"image_paths" else "photo_paths")
            if(paths!=null&&(paths.length()>20||(0 until paths.length()).any{idx->!safeNativePhotoPath(paths.optString(idx))}))return false
        }
        return true
    }
    if(!valid(cars,true)||!valid(catalog,false))return@runCatching null
    cars to catalog
}.getOrNull()
internal fun safeNativePhotoPath(value:String):Boolean=value.isNotBlank()&&value.length<=500&&!Regex("^[a-z][a-z0-9+.-]*:|[\\\\?#]",RegexOption.IGNORE_CASE).containsMatchIn(value)&&value.split('/').none{it.isBlank()||it=="."||it==".."}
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
    photoLoader: (suspend (String) -> String?)? = null, full:Boolean=false,expanded:Boolean=false,initialIndex:Int=0,onOpenIndex:((Int)->Unit)?=null,onOpen:()->Unit) {
    val count=ad.photos.size
    if(count==0){
        Box(Modifier.fillMaxSize().background(Color(0xFFEDF1F5)).clickable(onClick=onOpen),contentAlignment=Alignment.Center){Text(ad.label,fontWeight=FontWeight.SemiBold,color=Color(0xFF52647A))}
        return
    }
    val pager=rememberCycleGalleryPager(count,initialIndex)
    Box(Modifier.fillMaxSize(),contentAlignment=Alignment.Center){
        CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Rtl){
            HorizontalPager(state=pager,modifier=Modifier.fillMaxSize().testTag("category-gallery-"+ad.id),beyondViewportPageCount=0){physical->
                val index=galleryLogicalIndex(physical,count); val path=ad.photos[index]; val context=LocalContext.current
                var retry by remember(path){mutableIntStateOf(0)}
                var failed by remember(path,retry){mutableStateOf(false)};var loaded by remember(path,retry){mutableStateOf(false)}
                val resolved by produceState<Triple<String,Int,String>?>(null,path,retry,full,expanded){
                    value=null
                    val url=try {kotlinx.coroutines.withTimeoutOrNull(12_000L){
                        if(photoLoader!=null)photoLoader(path)
                        else if(retry==0)ad.photoRelayIndices.getOrNull(index)?.let{publicListingPhotoRelay(ad.id,true,it,!full)}?:api.publicCategoryPhoto(ad.id,path,!full)
                        else api.publicCategoryPhoto(ad.id,path,!full)
                    }}catch(c:CancellationException){throw c}catch(_:Exception){null}
                    value=url?.let{Triple(path,retry,it)};failed=url==null
                }
                val url=resolved?.takeIf{it.first==path&&it.second==retry}?.third
                Box(Modifier.fillMaxSize().background(Color(0xFFEDF1F5)),contentAlignment=Alignment.Center){
                    if(url!=null){
                        val request=remember(url,path,full,expanded){ImageRequest.Builder(context).data(url).size(if(expanded)1600 else if(full)960 else 400)
                            .diskCachePolicy(CachePolicy.DISABLED).memoryCacheKey("tehran-market-public:"+path+(if(expanded)":full" else if(full)":detail" else ":card")).crossfade(false).build()}
                        AsyncImage(request,ad.title.takeIf { physical == pager.currentPage },Modifier.fillMaxSize().clickable{if(onOpenIndex!=null)onOpenIndex(index)else onOpen()},contentScale=if(full)ContentScale.Fit else ContentScale.Crop,
                            onSuccess={loaded=true;failed=false},onError={if(retry==0&&photoLoader==null)retry++ else failed=true})
                    }
                    if(failed)TextButton(onClick={retry++}){Text("تلاش مجدد برای عکس")}else if(!loaded)ListingPhotoWaiting()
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
    onChoose: (MarketplaceDestination) -> Unit,categorySocial:NativeSocialState,
    onOpenCategory:(NativeMarketAd)->Unit,onCategoryLogin:(NativeMarketAd)->Unit,onCategoryComments:(NativeMarketAd)->Unit,
    onWebDestination:(MarketplaceDestination)->Unit,discover:Boolean=false) {
    val context = LocalContext.current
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
            if(nextRequest==0&&(query.isNotBlank()||city.isNotBlank()))delay(300)
            val first=cursor==null
            val page = api.publicMarketPage(destination, query, city, cursor)
            rows = (rows + page).distinctBy { it.kind + ":" + it.id }
            more = page.size >= (if(first&&destination==MarketplaceDestination.ALL&&query.isBlank()&&city.isBlank())FAST_MARKET_PAGE else 18)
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
                Text(if(discover) "کشف آگهی‌های پلاک" else "جدیدترین آگهی‌ها",fontWeight=FontWeight.Bold,color=Color(0xFF11243D))
                MarketplaceCategoryWebActions(destination,onWebDestination)
                if(destination==MarketplaceDestination.VEHICLES)Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(6.dp)){
                    TextButton(onClick={onChoose(MarketplaceDestination.AUTO)},modifier=Modifier.weight(1f)){Text("فیلترهای خودرو")}
                    TextButton(onClick={onChoose(MarketplaceDestination.MOTOR)},modifier=Modifier.weight(1f)){Text("فقط موتورسیکلت")}
                }
            }
        }
        items(rows,key={it.kind + ":" + it.id}) { row ->
            Box(Modifier.padding(horizontal = 10.dp)) {
                val car = row.car
                val ad = row.ad
                if (car != null) NativeFeedCard(car,session,false,car.id in favoriteIds,favoriteBusy,
                    { onFavorite(car) },social,onLogin,{onComments(car)},{onOpenCar(car)})
                else if (ad != null) NativeCategoryCard(ad,api,categorySocial,session,{onOpenCategory(ad)},
                    {onCategoryLogin(ad)},{onCategoryComments(ad)})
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
