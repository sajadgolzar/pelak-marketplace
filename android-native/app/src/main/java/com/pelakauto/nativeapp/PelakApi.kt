package com.pelakauto.nativeapp

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.math.BigDecimal
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.text.NumberFormat
import java.util.Locale
import java.util.UUID
import java.util.concurrent.TimeUnit
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody

internal data class Car(
    val id: String,
    val userId: String,
    val title: String,
    val make: String,
    val model: String,
    val trim: String,
    val year: Int,
    val mileageKm: Int?,
    val price: String?,
    val priceNegotiable: Boolean,
    val currency: String,
    val country: String,
    val city: String,
    val description: String,
    val vehicleStatus: String,
    val listingStatus: String,
    val imagePaths: List<String>,
    val sellerPhone: String,
    val condition: VehicleCondition = VehicleCondition(),
    val review: PelakApi.RevisionNotice? = null,
    val submitted: Boolean = false,
    val publishedAt: String? = null,
    val createdAt: String? = null
) {
    val imagePath: String? get() = imagePaths.firstOrNull()
    fun priceLabel(): String {
        if (priceNegotiable || price == null) return "قیمت توافقی"
        return try {
            val amount = BigDecimal(price)
            val isIranianRial = currency == "IRR"
            val rendered = if (isIranianRial) amount.divide(BigDecimal.TEN) else amount
            NumberFormat.getNumberInstance(Locale("fa", "IR")).format(rendered) +
                if (isIranianRial) " تومان" else " " + currency
        } catch (_: Exception) { "قیمت نامشخص" }
    }
}
internal data class PelakSession(
    val accessToken: String,
    val userId: String,
    val email: String,
    val refreshToken: String,
    val expiresAtMs: Long
)
internal fun matchesUploadedPhoto(body: String, filename: String, bytes: Int): Boolean = runCatching {
    val rows = JSONArray(body)
    (0 until rows.length()).any { i ->
        val item = rows.optJSONObject(i)
        item != null && item.optString("name") == filename &&
            item.optJSONObject("metadata")?.optLong("size", -1L) == bytes.toLong()
    }
}.getOrDefault(false)

internal data class RadarRule(val id: String, val slot: Int, val make: String, val model: String, val city: String, val budget: Long?, val active: Boolean, val notifyNew: Boolean, val notifyDrop: Boolean, val notifyDevice: Boolean) {
    fun label(): String = listOfNotNull(make.takeIf { it.isNotBlank() }, model.takeIf { it.isNotBlank() }, city.takeIf { it.isNotBlank() }, budget?.let { NumberFormat.getNumberInstance(Locale("fa","IR")).format(it) + " تومان" }).joinToString(" — ").ifBlank { "همه خودروها" }
}
internal data class RadarAlert(val id: String, val radarId: String, val listingId: String, val kind: String, val oldPrice: String?, val newPrice: String?, val currency: String, val observedAt: String, val isRead: Boolean)

internal class PelakApi {
    private val preferredPhotoRelay = java.util.concurrent.atomic.AtomicBoolean(false)
    private val photoUploadClient = okhttp3.OkHttpClient.Builder()
        .connectTimeout(7, TimeUnit.SECONDS)
        .writeTimeout(18, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .callTimeout(25, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .followRedirects(false)
        .followSslRedirects(false)
        .build()
    private val photoProbeClient = photoUploadClient.newBuilder()
        .connectTimeout(6, TimeUnit.SECONDS)
        .callTimeout(6, TimeUnit.SECONDS)
        .build()

    private fun perform(
        route: String,
        method: String = "GET",
        data: JSONObject? = null,
        jwt: String? = null,
        prefer: String = "return=representation"
    ): String {
        val connection = URL(PelakConfig.API_ROOT + route).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = 15000
            connection.readTimeout = 15000
            connection.setRequestProperty("apikey", PelakConfig.PUBLIC_KEY)
            connection.setRequestProperty("Accept", "application/json")
            if (jwt != null) connection.setRequestProperty("Authorization", "Bearer " + jwt)
            if (data != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                connection.setRequestProperty("Prefer", prefer)
                connection.outputStream.use { it.write(data.toString().toByteArray(StandardCharsets.UTF_8)) }
            }
            val code = connection.responseCode
            val source = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = source?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            if (code !in 200..299) {
                if (route == "/auth/v1/token?grant_type=refresh_token") {
                    val error = runCatching { JSONObject(body) }.getOrNull()
                    val reason = error?.optString("error_code").orEmpty().ifBlank { error?.optString("code").orEmpty() }
                    val message = error?.optString("msg").orEmpty().ifBlank { error?.optString("message").orEmpty() }
                    if (invalidRefreshSession(code, reason, message)) throw PelakReauthRequired()
                }
                throw PelakHttpException(code)
            }
            return body
        } finally { connection.disconnect() }
    }

    suspend fun social(action: String, data: JSONObject = JSONObject(), session: PelakSession? = null): Any = withContext(Dispatchers.IO) {
        require(action in setOf("status","stats","vote","comments","post","like","report","delete_own","owner_hide","owner_block","my_profile","save_profile","my_blocks","unblock"))
        if (action !in setOf("status","stats","comments")) requireNotNull(session)
        val raw = perform("/rest/v1/rpc/pelak_social_api_v1", "POST",
            JSONObject().put("p_action", action).put("p_data", data), session?.accessToken)
        val result = org.json.JSONTokener(raw).nextValue()
        if (result is JSONObject && result.has("ok")) check(result.optBoolean("ok"))
        result
    }

    suspend fun categorySocial(action:String,data:JSONObject=JSONObject(),session:PelakSession?=null):Any =
        withContext(Dispatchers.IO) {
            validateCategorySocialRequest(action,data,session)
            val raw=perform("/rest/v1/rpc/pelak_category_social_api_v1","POST",
                JSONObject().put("p_action",action).put("p_data",data),session?.accessToken)
            validateCategorySocialResponse(action,data,org.json.JSONTokener(raw).nextValue())
        }

    suspend fun reportCategoryListing(session:PelakSession,id:String,reason:String):Boolean=withContext(Dispatchers.IO) {
        require(marketUuid.matches(id) && reason.trim().length in 8..500)
        val raw=perform("/rest/v1/rpc/pelak_category_report_listing","POST",
            JSONObject().put("p_listing",id).put("p_reason",reason.trim()),session.accessToken)
        org.json.JSONTokener(raw).nextValue() as? Boolean ?: error("Report not acknowledged")
    }

    suspend fun publicMarketByIds(ids:List<String>):List<NativeMarketAd> = withContext(Dispatchers.IO) {
        require(ids.size<=20 && ids.all(marketUuid::matches))
        if(ids.isEmpty())return@withContext emptyList()
        val expires=java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'",java.util.Locale.US)
            .apply{timeZone=java.util.TimeZone.getTimeZone("UTC")}.format(java.util.Date())
        parsePublicMarketAds(perform("/rest/v1/pelak_category_public_listings?select=id,category,title,city,details,intent,amount_toman,photo_paths,published_at"+
            "&id=in.("+ids.distinct().joinToString(",")+")&or=(expires_at.is.null,expires_at.gt."+Uri.encode(expires)+")&limit=20"))
            .filter{it.id in ids}
    }

    suspend fun socialProfile(action: String, data: JSONObject = JSONObject(), session: PelakSession): Any = withContext(Dispatchers.IO) {
        require(action in setOf("avatar", "inbox", "mark_read"))
        val raw = perform("/rest/v1/rpc/pelak_social_profile_v1", "POST",
            JSONObject().put("p_action", action).put("p_data", data), session.accessToken)
        val result = org.json.JSONTokener(raw).nextValue()
        if (result is JSONObject && result.has("ok")) check(result.optBoolean("ok"))
        result
    }

    private fun checkedAvatarPath(path: String): String {
        require(path.substringAfterLast("/")=="avatar.jpg" && path.count{it=='/'}==1 && marketUuid.matches(path.substringBefore("/")))
        return path
    }

    fun socialAvatarUrl(path: String, version: String): String? =
        runCatching { PelakConfig.API_ROOT + "/storage/v1/object/public/pelak-social-avatars/" +
            Uri.encode(checkedAvatarPath(path), "/") + "?v=" + Uri.encode(version) }.getOrNull()

    suspend fun uploadSocialAvatar(session: PelakSession, resolver: ContentResolver, image: Uri): Unit = withContext(Dispatchers.IO) {
        val profile = socialProfile("avatar", session = session) as JSONObject
        val path = checkedAvatarPath(profile.optString("upload_path"))
        val prepared = preparePhotoBounded(resolver, image, 0, 512 * 1024)
        val original = BitmapFactory.decodeByteArray(prepared, 0, prepared.size) ?: error("Invalid image")
        val square = try {
            val side = minOf(original.width, original.height)
            val crop = Bitmap.createBitmap(original, (original.width-side)/2, (original.height-side)/2, side, side)
            try { Bitmap.createScaledBitmap(crop, 256, 256, true) }
            finally { if (crop !== original && (crop.width != 256 || crop.height != 256)) crop.recycle() }
        } finally { if (original.width != 256 || original.height != 256) original.recycle() }
        val bytes = try {
            ByteArrayOutputStream().use { out -> check(square.compress(Bitmap.CompressFormat.JPEG, 83, out)); out.toByteArray() }
        } finally { square.recycle() }
        require(bytes.size in 1..262144)
        val request = okhttp3.Request.Builder()
            .url(PelakConfig.API_ROOT + "/storage/v1/object/pelak-social-avatars/" + Uri.encode(path, "/"))
            .header("apikey", PelakConfig.PUBLIC_KEY)
            .header("Authorization", "Bearer " + session.accessToken)
            .header("x-upsert", "true")
            .header("Cache-Control", "60")
            .post(bytes.toRequestBody("image/jpeg".toMediaType())).build()
        photoUploadClient.newCall(request).execute().use { check(it.isSuccessful) }
        Unit
    }

    suspend fun deleteSocialAvatar(session: PelakSession): Unit = withContext(Dispatchers.IO) {
        val profile = socialProfile("avatar", session = session) as JSONObject
        val path = profile.optString("avatar_path")
        if (path.isNotBlank() && path != "null") {
            perform("/storage/v1/object/pelak-social-avatars", "DELETE",
                JSONObject().put("prefixes", JSONArray().put(checkedAvatarPath(path))), session.accessToken)
        }
        Unit
    }

    private val carFields = "id,user_id,title,make,model,trim,year,mileage_km,price,price_negotiable,currency,country,city,description,vehicle_status,listing_status,image_paths,seller_phone,engine_cc,engine_power_hp,body_condition,technical_condition,comprehensive_insurance,third_party_insurance,published_at"
    private fun parseCars(response: String): List<Car> {
        val list = JSONArray(response)
        return (0 until list.length()).map { index ->
            val j = list.getJSONObject(index)
            val paths = j.optJSONArray("image_paths")
            Car(
                id = j.optString("id"),
                userId = j.optString("user_id"),
                title = j.optString("title"),
                make = j.optString("make"),
                model = j.optString("model"),
                trim = j.optString("trim"),
                year = j.optInt("year"),
                mileageKm = if (j.isNull("mileage_km")) null else j.optInt("mileage_km"),
                price = if (j.isNull("price")) null else j.opt("price")?.toString(),
                priceNegotiable = j.optBoolean("price_negotiable"),
                currency = j.optString("currency", "IRR"),
                country = j.optString("country"),
                city = j.optString("city"),
                description = j.optString("description"),
                vehicleStatus = j.optString("vehicle_status"),
                listingStatus = j.optString("listing_status"),
                imagePaths = if (paths == null) emptyList() else (0 until paths.length())
                    .mapNotNull { paths.optString(it).takeIf(String::isNotBlank) },
                sellerPhone = if (j.isNull("seller_phone")) "" else j.optString("seller_phone"),
                condition = VehicleCondition.fromJson(j),
                publishedAt = if (j.isNull("published_at")) null else j.optString("published_at").takeIf { it.isNotBlank() },
                createdAt = if (j.isNull("created_at")) null else j.optString("created_at").takeIf { it.isNotBlank() }
            )
        }
    }
    // Server-side search sees the entire published catalogue, not only the first page.
    suspend fun published(query: String = "", offset: Int = 0, pageSize: Int = 100,
        filters: ListingFilters = ListingFilters()): List<Car> =
        withContext(Dispatchers.IO) {
            val clean = query.replace(Regex("[^\\p{L}\\p{N} \\-]"), "").trim().take(60)
            val condition = if (clean.isEmpty()) "" else {
                val word = Uri.encode(clean)
                "&or=(title.ilike.*" + word + "*,make.ilike.*" + word +
                    "*,model.ilike.*" + word + "*,trim.ilike.*" + word +
                    "*,city.ilike.*" + word + "*)"
            }
            parseCars(perform("/rest/v1/listings?select=" + carFields +
                "&listing_status=eq.published" + condition +
                filters.parameters() + "&limit=" + pageSize.coerceIn(1,100) +
                "&offset=" + offset.coerceAtLeast(0)))
        }
    // Only the existing public projections are used. No new database policy,
    // service-role credential, user write, or API provider is introduced.
    suspend fun publicMarketPage(destination: MarketplaceDestination, text: String, city: String,
        cursor: NativeMarketCursor?): List<NativeMarketRow> = withContext(Dispatchers.IO) {
        kotlinx.coroutines.coroutineScope {
            val word = marketSearchTerm(text)
            val town = marketSearchTerm(city)
            val expires = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'",java.util.Locale.US)
                .apply {timeZone=java.util.TimeZone.getTimeZone("UTC")}.format(java.util.Date())
            val base = "&or=(expires_at.is.null,expires_at.gt." + Uri.encode(expires) + ")" +
                (if (town.isBlank()) "" else "&city=ilike.*" + Uri.encode(town) + "*") +
                (cursor?.parameters() ?: "") + "&order=published_at.desc.nullslast,id.desc&limit=18"
            val cars = async {
                if (destination != MarketplaceDestination.ALL) emptyList() else {
                    val search = if (word.isBlank()) "" else "&or=(" +
                        listOf("title","make","model","trim","city").joinToString(","){it+".ilike.*"+Uri.encode(word)+"*"} + ")"
                    parseCars(perform("/rest/v1/listings?select=" + carFields + "&listing_status=eq.published" + base + search))
                }
            }
            val ads = async {
                val categories = marketCategoryFilter(destination)
                if (categories.isEmpty()) emptyList() else {
                    val search = if (word.isBlank()) "" else "&or=(" +
                        listOf("title","city","details").joinToString(","){it+".ilike.*"+Uri.encode(word)+"*"} + ")"
                    parsePublicMarketAds(perform("/rest/v1/pelak_category_public_listings?select=id,category,title,city,details,intent,amount_toman,photo_paths,published_at" +
                        "&category=in.(" + categories.joinToString(",") + ")" + base + search))
                }
            }
            mergeMarketRows(cars.await(),ads.await())
        }
    }

    suspend fun publicMarketContact(ad: NativeMarketAd): String? = withContext(Dispatchers.IO) {
        require(marketUuid.matches(ad.id) && ad.category in publicMarketCategories)
        val expires = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'",java.util.Locale.US)
            .apply {timeZone=java.util.TimeZone.getTimeZone("UTC")}.format(java.util.Date())
        val rows=JSONArray(perform("/rest/v1/pelak_category_public_listings?select=contact_phone" +
            "&id=eq." + ad.id + "&category=eq." + ad.category +
            "&or=(expires_at.is.null,expires_at.gt." + Uri.encode(expires) + ")&limit=1"))
        rows.optJSONObject(0)?.optString("contact_phone")?.takeIf(::marketContactValid)
    }

    suspend fun publicCategoryPhoto(id: String, path: String): String? = withContext(Dispatchers.IO) {
        require(marketPhotoPath(id,path))
        val response = JSONObject(perform("/storage/v1/object/sign/pelak-category-photos/" + Uri.encode(path,"/"),
            "POST",JSONObject().put("expiresIn",300).put("transform",JSONObject().put("width",640).put("quality",68).put("resize","contain"))))
        val signed = response.optString("signedURL")
        val url = when {
            signed.startsWith("/storage/v1/") -> PelakConfig.API_ROOT + signed
            signed.startsWith("/object/sign/") || signed.startsWith("/render/image/sign/") -> PelakConfig.API_ROOT + "/storage/v1" + signed
            signed.startsWith(PelakConfig.API_ROOT + "/storage/v1/") -> signed
            else -> return@withContext null
        }
        val uri = Uri.parse(url)
        val trusted = uri.scheme == "https" && uri.host == Uri.parse(PelakConfig.API_ROOT).host &&
            (uri.path?.startsWith("/storage/v1/object/sign/pelak-category-photos/") == true ||
                uri.path?.startsWith("/storage/v1/render/image/sign/pelak-category-photos/") == true)
        url.takeIf {trusted}
    }

    suspend fun publicMarketStorefronts(destination: MarketplaceDestination): List<PublicShowroomCard> = withContext(Dispatchers.IO) {
        val scope = marketStorefrontScope(destination)
        if(scope.isEmpty()) return@withContext emptyList()
        val filter = when(destination) {
            MarketplaceDestination.PROPERTY -> "&or=(category.eq.property,and(category.eq.business,trade_key.eq.realestate))"
            MarketplaceDestination.MOTOR -> "&category=eq.motor"
            MarketplaceDestination.MARKET -> "&or=(category.eq.parts,and(category.eq.business,or(trade_key.is.null,trade_key.neq.realestate)))"
            else -> return@withContext emptyList()
        }
        parsePublicMarketStorefronts(perform("/rest/v1/pelak_public_category_storefronts?select=id,category,name,city,trade_key,avatar_path" +
            filter + "&order=city.asc,name.asc,id.asc&limit=100"),scope)
    }
    suspend fun publicMarketStorefrontAvatar(entry: PublicShowroomCard): String? = withContext(Dispatchers.IO) {
        val path=entry.avatarPath ?: return@withContext null
        if(!marketPhotoPath(entry.slug,path)) return@withContext null
        val response=JSONObject(perform("/storage/v1/object/sign/pelak-storefront-avatars/" + Uri.encode(path,"/"),
            "POST",JSONObject().put("expiresIn",120).put("transform",JSONObject().put("width",64).put("height",64).put("quality",68).put("resize","cover"))))
        val signed=response.optString("signedURL")
        val url=when {
            signed.startsWith("/storage/v1/") -> PelakConfig.API_ROOT + signed
            signed.startsWith("/object/sign/") || signed.startsWith("/render/image/sign/") -> PelakConfig.API_ROOT + "/storage/v1" + signed
            signed.startsWith(PelakConfig.API_ROOT + "/storage/v1/") -> signed
            else -> return@withContext null
        }
        val uri=Uri.parse(url)
        val trusted=uri.scheme=="https" && uri.host==Uri.parse(PelakConfig.API_ROOT).host &&
            (uri.path?.startsWith("/storage/v1/object/sign/pelak-storefront-avatars/")==true ||
                uri.path?.startsWith("/storage/v1/render/image/sign/pelak-storefront-avatars/")==true)
        url.takeIf {trusted}
    }

    private fun radarOwner(session: PelakSession) = "&user_id=eq." + Uri.encode(session.userId)
    suspend fun radarRules(session: PelakSession): List<RadarRule> = withContext(Dispatchers.IO) {
        val rows = JSONArray(perform("/rest/v1/pelak_radar_rules?select=id,slot,make,model,city,max_budget_toman,active,notify_new,notify_price_drop,notify_device&order=slot&limit=20" + radarOwner(session), jwt=session.accessToken))
        (0 until rows.length()).map { i ->
            val j=rows.getJSONObject(i)
            RadarRule(j.getString("id"), j.getInt("slot"), j.optString("make"),j.optString("model"),j.optString("city"),if(j.isNull("max_budget_toman")) null else j.getLong("max_budget_toman"),j.getBoolean("active"),j.getBoolean("notify_new"),j.getBoolean("notify_price_drop"),j.getBoolean("notify_device"))
        }
    }
    suspend fun radarAlerts(session: PelakSession): List<RadarAlert> = withContext(Dispatchers.IO) {
        val rows=JSONArray(perform("/rest/v1/pelak_radar_alerts?select=id,radar_id,listing_id,kind,old_price,new_price,currency,observed_at,read_at&order=observed_at.desc&limit=100" + radarOwner(session),jwt=session.accessToken))
        (0 until rows.length()).map { i ->
            val j=rows.getJSONObject(i)
            RadarAlert(j.getString("id"),j.getString("radar_id"),j.getString("listing_id"),j.getString("kind"),if(j.isNull("old_price")) null else j.getString("old_price"),if(j.isNull("new_price")) null else j.getString("new_price"),j.optString("currency"),j.getString("observed_at"),!j.isNull("read_at"))
        }
    }
    suspend fun saveRadar(session: PelakSession, slot: Int, make: String, model: String, city: String, budget: Long?, newAlert: Boolean, dropAlert: Boolean, deviceAlert: Boolean) = withContext(Dispatchers.IO) {
        require(slot in 1..20 && (newAlert || dropAlert) && (budget==null || budget in 1L..1000000000000L))
        val data=JSONObject().put("slot",slot).put("make",make.trim().take(80)).put("model",model.trim().take(80)).put("city",city.trim().take(80)).put("max_budget_toman",budget ?: JSONObject.NULL).put("notify_new",newAlert).put("notify_price_drop",dropAlert).put("notify_device",deviceAlert)
        check(JSONArray(perform("/rest/v1/pelak_radar_rules?select=id","POST",data,session.accessToken)).length()==1)
    }
    suspend fun changeRadar(session: PelakSession, id: String, active: Boolean?=null, device: Boolean?=null) = withContext(Dispatchers.IO) {
        val data=JSONObject()
        active?.let { data.put("active",it) }
        device?.let { data.put("notify_device",it) }
        require(data.length()>0)
        check(JSONArray(perform("/rest/v1/pelak_radar_rules?select=id&id=eq."+Uri.encode(id)+radarOwner(session),"PATCH",data,session.accessToken)).length()==1)
    }
    suspend fun deleteRadar(session: PelakSession,id: String) = withContext(Dispatchers.IO) {
        perform("/rest/v1/pelak_radar_rules?id=eq."+Uri.encode(id)+radarOwner(session),"DELETE",jwt=session.accessToken)
        check(radarRules(session).none { it.id==id })
    }
    suspend fun readRadarAlert(session: PelakSession,id: String) = withContext(Dispatchers.IO) {
        val stamp=java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone=java.util.TimeZone.getTimeZone("UTC") }.format(java.util.Date())
        check(JSONArray(perform("/rest/v1/pelak_radar_alerts?select=id&id=eq."+Uri.encode(id)+radarOwner(session),"PATCH",JSONObject().put("read_at",stamp),session.accessToken)).length()==1)
    }
    suspend fun radarListing(id: String): Car? = withContext(Dispatchers.IO) {
        val stamp=java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone=java.util.TimeZone.getTimeZone("UTC") }.format(java.util.Date())
        parseCars(perform("/rest/v1/listings?select="+carFields+"&id=eq."+Uri.encode(id)+"&listing_status=eq.published&or=(expires_at.is.null,expires_at.gt."+Uri.encode(stamp)+")&limit=1")).firstOrNull()
    }

    suspend fun mine(session: PelakSession, before: OwnerListingCursor? = null, pageSize: Int = 100,
        listingId: String? = null): List<Car> = withContext(Dispatchers.IO) {
        val cursor = before?.let {
            val at = Uri.encode(it.at)
            val id = Uri.encode(it.id)
            "&or=(created_at.lt.$at,and(created_at.eq.$at,id.lt.$id))"
        }.orEmpty()
        val listing = listingId?.let { "&id=eq." + Uri.encode(it) }.orEmpty()
        val cars = parseCars(perform("/rest/v1/listings?select=" + carFields + ",created_at" +
            "&user_id=eq." + Uri.encode(session.userId) + "&order=created_at.desc,id.desc" +
            "&limit=" + pageSize.coerceIn(1, 100) + cursor + listing, jwt = session.accessToken))
        enrichOwnerDrafts(session, cars)
    }

    suspend fun ownerListingPage(session: PelakSession, category: OwnerListingCategory,
        before: OwnerListingCursor?, pageSize: Int = 20): OwnerListingPage = withContext(Dispatchers.IO) {
        require(pageSize in 1..30)
        val payload = JSONObject().put("p_category", category.name.lowercase(Locale.ROOT))
            .put("p_before_at", before?.at ?: JSONObject.NULL)
            .put("p_before_id", before?.id ?: JSONObject.NULL).put("p_page_size", pageSize)
        val data = try {
            JSONArray(perform("/rest/v1/rpc/pelak_my_listing_management_page", "POST", payload, session.accessToken))
        } catch (missing: PelakHttpException) {
            if (missing.status != 404) throw missing
            // During server schema refresh, retain owner-only keyset paging instead of falling back to the public feed.
            val raw = mine(session, before, pageSize + 1)
            return@withContext ownerListingWindow(session.userId, raw, pageSize, category)
        }
        check(data.length() <= pageSize + 1)
        val listing = JSONArray()
        for (index in 0 until data.length()) listing.put(data.getJSONObject(index).getJSONObject("listing"))
        val page = ownerListingWindow(session.userId, parseCars(listing.toString()), pageSize)
        page.copy(rows = enrichOwnerDrafts(session, page.rows))
    }

    private suspend fun enrichOwnerDrafts(session: PelakSession, cars: List<Car>): List<Car> {
        val drafts = cars.filter { it.listingStatus == "draft" }
        if (drafts.isEmpty()) return cars
        val ids = drafts.joinToString(",") { it.id }
        val reviews = myRevisionReasons(session, ids)
        val rows = JSONArray(perform("/rest/v1/pelak_listing_submissions?select=listing_id&user_id=eq." +
            Uri.encode(session.userId) + "&listing_id=in.(" + ids + ")", jwt = session.accessToken))
        val submitted = (0 until rows.length()).map { rows.getJSONObject(it).getString("listing_id") }.toSet()
        return cars.map { it.copy(review = reviews[it.id], submitted = it.id in submitted) }
    }
    // The Storage API returns /object/sign/... on some versions and /storage/v1/object/sign/... on others.
    companion object {
        private data class SignedPhoto(val url: String, val expires: Long)
        private val photoUrls = java.util.concurrent.ConcurrentHashMap<String, SignedPhoto>()
        private val photoLocks = Array(16) { kotlinx.coroutines.sync.Mutex() }
    }

    // The ordinary published-photo Storage policy applies to this anonymous
    // route as well. Never put owner-token results in the public cache.
    suspend fun primePublicPhotoUrls(paths: List<String>) = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        val wanted = paths.asSequence().filter { it.isNotBlank() }.distinct().filter {
            photoUrls[photoCacheKey(it, null)]?.expires?.let { expiry -> expiry > now } != true
        }.take(8).toSet()
        if (wanted.isEmpty()) return@withContext
        try {
            val payload = JSONObject().put("expiresIn", 900).put("paths", JSONArray(wanted.toList()))
            val rows = JSONArray(perform("/storage/v1/object/sign/car-images", "POST", payload))
            if (rows.length() > wanted.size) return@withContext
            maintainSignedPhotoCache()
            repeat(rows.length()) { i ->
                val row = rows.optJSONObject(i) ?: return@repeat
                val path = row.optString("path")
                if (path !in wanted || !row.optString("error", "").let { it.isBlank() || it == "null" }) return@repeat
                val url = publicBatchPhotoUrl(PelakConfig.API_ROOT, path, row.optString("signedURL"))
                    ?: return@repeat
                val key = photoCacheKey(path, null)
                photoUrls.compute(key) { _, present ->
                    present?.takeIf { it.expires > System.currentTimeMillis() }
                        ?: SignedPhoto(url, System.currentTimeMillis() + 12 * 60 * 1000)
                }
            }
        } catch (cancel: kotlinx.coroutines.CancellationException) {
            throw cancel
        } catch (_: Exception) {
            // Foreground and ordered byte warming both fall back to individual requests.
        }
    }

    private fun maintainSignedPhotoCache() {
        if (photoUrls.size >= 500) {
            val now = System.currentTimeMillis()
            photoUrls.entries.removeAll { it.value.expires <= now }
            if (photoUrls.size >= 500) photoUrls.entries.sortedBy { it.value.expires }.take(50).forEach {
                photoUrls.remove(it.key, it.value)
            }
        }
    }

    suspend fun signedPhoto(path: String, jwt: String? = null, forceRefresh: Boolean = false): String? = withContext(Dispatchers.IO) {
        val key = photoCacheKey(path, jwt)
        val lock = photoLocks[(key.hashCode() and Int.MAX_VALUE) % photoLocks.size]
        lock.lock()
        try {
            if (!forceRefresh) photoUrls[key]?.takeIf { it.expires > System.currentTimeMillis() }?.let { return@withContext it.url }
            photoUrls.remove(key)
            val route = "/storage/v1/object/sign/car-images/" + Uri.encode(path, "/")
            val payload = JSONObject().put("expiresIn", 900)
            val response = try { perform(route, "POST", payload, jwt) }
            catch (e: PelakHttpException) {
                // Anonymous fallback still enforces the published-image storage policy.
                if (jwt == null || e.status !in listOf(400, 401, 403)) throw e
                perform(route, "POST", payload, null)
            }
            val signed = JSONObject(response).optString("signedURL")
            val url = when {
                signed.startsWith("/storage/v1/") -> PelakConfig.API_ROOT + signed
                signed.startsWith("/object/sign/") -> PelakConfig.API_ROOT + "/storage/v1" + signed
                signed.startsWith("https://" + Uri.parse(PelakConfig.API_ROOT).host + "/storage/v1/") -> signed
                else -> return@withContext null
            }
            maintainSignedPhotoCache()
            photoUrls[key] = SignedPhoto(url, System.currentTimeMillis() + 12 * 60 * 1000)
            url
        } catch (cancel: kotlinx.coroutines.CancellationException) {
            throw cancel
        } catch (_: Exception) {
            null
        } finally { lock.unlock() }
    }

    suspend fun publishedByIds(ids: List<String>): List<Car> = withContext(Dispatchers.IO) {
        if (ids.isEmpty()) return@withContext emptyList()
        val valid = ids.filter { it.matches(Regex("[0-9a-fA-F-]{36}")) }.distinct().take(50)
        if (valid.isEmpty()) return@withContext emptyList()
        val rows = parseCars(perform("/rest/v1/listings?select=" + carFields +
            "&listing_status=eq.published&id=in.(" + valid.joinToString(",") + ")"))
        val order = valid.withIndex().associate { it.value to it.index }
        rows.sortedBy { order[it.id] ?: Int.MAX_VALUE }
    }

    suspend fun trackListingDetail(session: PelakSession?, listingId: String, visitorId: String) = withContext(Dispatchers.IO) {
        perform("/rest/v1/rpc/pelak_record_listing_view", "POST",
            JSONObject().put("p_listing", listingId).put("p_visitor", visitorId).put("p_source", "android"), session?.accessToken)
        Unit
    }

    suspend fun myListingInsights(session: PelakSession, offset: Int = 0): List<ListingInsight> = withContext(Dispatchers.IO) {
        val rows = JSONArray(perform("/rest/v1/rpc/pelak_my_listing_insights_v2", "POST",
            JSONObject().put("p_offset", offset), session.accessToken))
        (0 until rows.length()).map { i ->
            val r = rows.getJSONObject(i)
            ListingInsight(r.getString("listing_id"), r.getString("title"), r.getString("listing_status"),
                r.getLong("views_total"), r.getLong("views_today"), r.getLong("views_week"),
                r.getLong("favorites_count"), r.getLong("buyers_count"), r.getLong("incoming_messages"),
                r.getLong("web_ir"), r.getLong("web_com"), r.getLong("ios_pwa"), r.getLong("android"),
                r.getLong("other_pwa"), r.getLong("legacy"), r.getLong("guest"))
        }
    }

    // Favorites are stored in the existing RLS-protected pelak_favorites table.
    suspend fun favoriteIds(session: PelakSession): Set<String> = withContext(Dispatchers.IO) {
        val rows = JSONArray(perform("/rest/v1/pelak_favorites?select=listing_id&user_id=eq." +
            Uri.encode(session.userId) + "&limit=1000", jwt = session.accessToken))
        (0 until rows.length()).map { rows.getJSONObject(it).getString("listing_id") }.toSet()
    }

    suspend fun setFavorite(session: PelakSession, listingId: String, saved: Boolean) =
        withContext(Dispatchers.IO) {
            if (saved) {
                perform("/rest/v1/pelak_favorites", "POST", JSONObject()
                    .put("user_id", session.userId).put("listing_id", listingId), session.accessToken)
            } else {
                perform("/rest/v1/pelak_favorites?user_id=eq." + Uri.encode(session.userId) +
                    "&listing_id=eq." + Uri.encode(listingId), "DELETE", jwt = session.accessToken)
            }
            Unit
        }

    suspend fun favoriteCars(session: PelakSession): List<Car> = withContext(Dispatchers.IO) {
        val ids = favoriteIds(session)
        if (ids.isEmpty()) return@withContext emptyList()
        val all = mutableListOf<Car>()
        ids.chunked(50).forEach { chunk ->
            val filter = chunk.joinToString(",")
            all += parseCars(perform("/rest/v1/listings?select=" + carFields +
                "&listing_status=eq.published&id=in.(" + filter + ")", jwt = session.accessToken))
        }
        all
    }

    suspend fun recordAccountSignIn(session: PelakSession): Unit = withContext(Dispatchers.IO) {
        perform("/rest/v1/rpc/pelak_record_account_sign_in", "POST",
            JSONObject().put("p_channel", "android"), session.accessToken)
        Unit
    }

    suspend fun requestSmsSignIn(phone: String, createUser: Boolean): Unit = withContext(Dispatchers.IO) {
        require(normalizeSmsSignInPhone(phone) == phone)
        perform("/auth/v1/otp", "POST", JSONObject().put("phone", phone).put("channel", "sms")
            .put("create_user", createUser))
    }

    suspend fun verifySmsSignIn(phone: String, code: String): PelakSession = withContext(Dispatchers.IO) {
        require(normalizeSmsSignInPhone(phone) == phone && code.matches(Regex("[0-9]{6}")))
        val raw = JSONObject(perform("/auth/v1/verify", "POST", JSONObject()
            .put("type", "sms").put("phone", phone).put("token", code)))
        val session = newSession(raw, "")
        val user = raw.getJSONObject("user")
        check(confirmedListingPhone(user, session.userId) == phone) { "Phone confirmation missing" }
        session
    }

    suspend fun signInWithPassword(email: String, password: String): PelakSession = withContext(Dispatchers.IO) {
        val raw = JSONObject(perform("/auth/v1/token?grant_type=password", "POST",
            JSONObject().put("email", email.trim()).put("password", password)))
        newSession(raw, email.trim())
    }
    suspend fun createAccount(email: String, password: String): PelakSession? = withContext(Dispatchers.IO) {
        val response = JSONObject(perform("/auth/v1/signup", "POST",
            JSONObject().put("email", email).put("password", password)))
        if (response.optString("access_token").isNotBlank()) newSession(response, email) else null
    }

    suspend fun requestPasswordReset(email: String): Unit = withContext(Dispatchers.IO) {
        perform("/auth/v1/recover", "POST", JSONObject().put("email", email))
    }

    suspend fun resendSignupCode(email: String): Unit = withContext(Dispatchers.IO) {
        perform("/auth/v1/resend", "POST", JSONObject().put("email", email).put("type", "signup"))
    }

    suspend fun verifyAccountCode(email: String, code: String, recovery: Boolean): PelakSession =
        withContext(Dispatchers.IO) {
            val type = if (recovery) "recovery" else "email"
            val response = JSONObject(perform("/auth/v1/verify", "POST",
                JSONObject().put("email", email).put("token", code).put("type", type)))
            newSession(response, email)
        }

    suspend fun updatePassword(session: PelakSession, password: String): Unit = withContext(Dispatchers.IO) {
        perform("/auth/v1/user", "PUT", JSONObject().put("password", password), session.accessToken)
    }

    suspend fun sendOtp(email: String) = withContext(Dispatchers.IO) {
        perform("/auth/v1/otp", "POST", JSONObject().put("email", email.trim()).put("create_user", true))
        Unit
    }
    private fun newSession(raw: JSONObject, fallbackEmail: String): PelakSession {
        val access = raw.optString("access_token")
        val refresh = raw.optString("refresh_token")
        if (access.isBlank() || refresh.isBlank()) throw IllegalStateException("نشست نامعتبر است")
        val user = raw.optJSONObject("user")
        val id = user?.optString("id").orEmpty()
        if (id.isBlank()) throw IllegalStateException("شناسه کاربر در پاسخ وجود ندارد")
        return PelakSession(access, id, user?.takeUnless { it.isNull("email") }?.optString("email").orEmpty().ifBlank { fallbackEmail },
            refresh, System.currentTimeMillis() + raw.optLong("expires_in", 3600L) * 1000L)
    }
    suspend fun verifyOtp(email: String, token: String): PelakSession = withContext(Dispatchers.IO) {
        val raw = JSONObject(perform("/auth/v1/verify", "POST", JSONObject()
            .put("type", "email").put("email", email.trim()).put("token", token.trim())))
        newSession(raw, email.trim())
    }
    suspend fun refreshSession(session: PelakSession): PelakSession = withContext(Dispatchers.IO) {
        val raw = JSONObject(perform("/auth/v1/token?grant_type=refresh_token", "POST",
            JSONObject().put("refresh_token", session.refreshToken)))
        newSession(raw, session.email)
    }

    private fun accountUser(session: PelakSession): JSONObject =
        JSONObject(perform("/auth/v1/user", jwt = session.accessToken))
            .also { check(it.optString("id") == session.userId) { "حساب فعال تغییر کرده است." } }

    suspend fun verifiedListingPhone(session: PelakSession): String? = withContext(Dispatchers.IO) {
        confirmedListingPhone(accountUser(session), session.userId)
    }

    suspend fun requestAccountPhoneCode(session: PelakSession, phone: String) = withContext(Dispatchers.IO) {
        require(canonicalAuthPhone(phone) == phone)
        val current = accountUser(session)
        check(confirmedListingPhone(current, session.userId) != phone)
        val pending = JSONObject(perform("/auth/v1/user", "PUT",
            JSONObject().put("phone", phone).put("channel", "sms"), session.accessToken))
        check(pendingAccountPhone(pending, session.userId) == phone)
    }

    suspend fun verifyAccountPhoneCode(session: PelakSession, phone: String, code: String): PelakSession =
        withContext(Dispatchers.IO) {
            require(canonicalAuthPhone(phone) == phone && code.matches(Regex("[0-9]{6}")))
            check(pendingAccountPhone(accountUser(session), session.userId) == phone)
            val payload = JSONObject().put("type", "phone_change").put("phone", phone).put("token", code)
            val verified = newSession(JSONObject(perform("/auth/v1/verify", "POST", payload, session.accessToken)), session.email)
            check(verified.userId == session.userId)
            check(confirmedListingPhone(accountUser(verified), session.userId) == phone)
            verified
        }

    internal fun sellerListingFields(
        title: String, make: String, model: String, year: Int, priceRials: String?,
        country: String, city: String, trim: String = "", mileageKm: Int? = null,
        description: String = "", vehicleStatus: String = "ready", condition: VehicleCondition = VehicleCondition(), currency: String = "IRR"
    ): JSONObject = condition.applyTo(JSONObject()
        .put("title", title.trim()).put("make", make.trim()).put("model", model.trim())
        .put("year", year).put("currency", currency)
        .put("trim", trim.trim()).put("mileage_km", mileageKm ?: JSONObject.NULL)
        .put("description", description.trim())
        .put("country", country.trim()).put("city", city.trim())
        .put("vehicle_status", vehicleStatus)
        .put("price_negotiable", priceRials == null)
        .put("price", if (priceRials == null) JSONObject.NULL else BigDecimal(priceRials)))
    suspend fun createDraft(
        session: PelakSession, title: String, make: String, model: String,
        year: Int, priceRials: String?, country: String, city: String, consentedPhone: String?,
        trim: String = "", mileageKm: Int? = null, description: String = "",
        vehicleStatus: String = "ready", condition: VehicleCondition = VehicleCondition(), currency: String = "IRR",
        attemptId: String, alreadyAttempted: Boolean
    ): DraftCreation = withContext(Dispatchers.IO) {
        require(marketUuid.matches(attemptId))
        val payload = sellerListingFields(title, make, model, year, priceRials, country, city,
            trim, mileageKm, description, vehicleStatus, condition, currency).listingContactAssertion(consentedPhone)
            .put("id",attemptId).put("user_id", session.userId).put("listing_status", "draft")
        suspend fun readOwned(): DraftCreation? {
            val result=JSONArray(perform("/rest/v1/listings?select=id,user_id,listing_status,image_paths&id=eq." +
                Uri.encode(attemptId) + "&user_id=eq." + Uri.encode(session.userId),jwt=session.accessToken))
            val row=result.optJSONObject(0) ?: return null
            return parseOwnedDraftCreation(row,session.userId,attemptId)
        }
        val record = recoverNativeDraft(alreadyAttempted,read={readOwned()},write={
            val row = JSONArray(perform("/rest/v1/listings", "POST", payload, session.accessToken))
            if (row.length() != 1) throw IllegalStateException("پیش‌نویس ذخیره نشد")
            parseOwnedDraftCreation(row.getJSONObject(0),session.userId,attemptId)
        })
        if(record.recovered) {
            // Fields may have changed since an interrupted attempt; update only the same owned draft.
            val attached = updateDraft(session,attemptId,title,make,model,year,priceRials,country,city,consentedPhone,
                trim,mileageKm,description,vehicleStatus,condition,currency)
            record.copy(photos=attached)
        } else record
    }
    suspend fun updateDraft(
        session: PelakSession, id: String, title: String, make: String,
        model: String, year: Int, priceRials: String?, country: String, city: String, consentedPhone: String?,
        trim: String = "", mileageKm: Int? = null, description: String = "",
        vehicleStatus: String = "ready", condition: VehicleCondition = VehicleCondition(), currency: String = "IRR"
    ) = withContext(Dispatchers.IO) {
        val payload = sellerListingFields(title, make, model, year, priceRials, country, city,
            trim, mileageKm, description, vehicleStatus, condition, currency).listingContactAssertion(consentedPhone)
        payload.put("updated_at", java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }.format(java.util.Date()))
        val result = JSONArray(perform("/rest/v1/listings?id=eq." + Uri.encode(id) +
            "&user_id=eq." + session.userId + "&listing_status=eq.draft",
            "PATCH", payload, session.accessToken))
        if (result.length() != 1) throw IllegalStateException("فقط پیش‌نویس خودت قابل ویرایش است")
        val images = result.getJSONObject(0).optJSONArray("image_paths") ?: JSONArray()
        (0 until images.length()).map { images.getString(it) }
    }
    suspend fun openPublishedRevision(session: PelakSession, listingId: String): PublishedListingRevision =
        withContext(Dispatchers.IO) {
            val value = JSONObject(perform("/rest/v1/rpc/pelak_open_published_listing_revision", "POST",
                JSONObject().put("p_listing_id", listingId), session.accessToken))
            check(value.getString("listing_id") == listingId)
            val snapshot = value.getJSONObject("fields").put("id", listingId).put("user_id", session.userId)
                .put("listing_status", "published").put("image_paths", value.getJSONArray("image_paths"))
            PublishedListingRevision(value.getString("revision_id"), value.getString("status"),
                parseCars(JSONArray().put(snapshot).toString()).single(),
                if (value.isNull("rejection_reason")) null else value.getString("rejection_reason"))
        }

    suspend fun submitPublishedRevision(session: PelakSession, revision: PublishedListingRevision,
        fields: JSONObject, imagePaths: List<String>) = withContext(Dispatchers.IO) {
        require(imagePaths.size in 1..8 && imagePaths.distinct().size == imagePaths.size)
        check(revision.snapshot.userId == session.userId)
        val payload = JSONObject().put("p_revision_id", revision.id)
            .put("p_fields", fields).put("p_image_paths", JSONArray(imagePaths))
        val value = JSONObject(perform("/rest/v1/rpc/pelak_submit_published_listing_revision", "POST",
            payload, session.accessToken))
        check(value.getString("status") == "pending" && value.getString("revision_id") == revision.id)
    }

    suspend fun uploadPublishedRevisionPhoto(session: PelakSession, revision: PublishedListingRevision,
        resolver: ContentResolver, image: Uri, photoId: String, rotation: Int, prepared: ByteArray? = null): String =
        withContext(Dispatchers.IO) {
            check(revision.snapshot.userId == session.userId)
            val path = nativeRevisionPhotoPath(session.userId, revision.id, photoId)
            val bytes = prepared?.also { require(jpegBytesValid(it)) } ?: preparePhotoBounded(resolver, image, rotation, 512 * 1024)
            val request = okhttp3.Request.Builder()
                .url(PelakConfig.API_ROOT + "/storage/v1/object/car-images/" + Uri.encode(path, "/"))
                .header("apikey", PelakConfig.PUBLIC_KEY)
                .header("Authorization", "Bearer " + session.accessToken)
                .header("x-upsert", "false")
                .post(bytes.toRequestBody("image/jpeg".toMediaType())).build()
            photoUploadClient.newCall(request).execute().use { response ->
                check(response.isSuccessful) { "ارسال عکس ناموفق بود." }
            }
            path
        }

    suspend fun attachPhotos(session: PelakSession, id: String, paths: List<String>) =
        withContext(Dispatchers.IO) {
            require(paths.size <= 8 && paths.distinct().size == paths.size) {
                "حداکثر ۸ عکس غیرتکراری برای هر آگهی مجاز است"
            }
            val arr = JSONArray()
            paths.forEach { arr.put(it) }
            try {
                val result = JSONArray(perform("/rest/v1/listings?id=eq." + Uri.encode(id) +
                    "&user_id=eq." + session.userId + "&listing_status=eq.draft",
                    "PATCH", JSONObject().put("image_paths", arr), session.accessToken))
                check(result.length() == 1) { "اتصال عکس‌ها به آگهی انجام نشد" }
            } catch (failure: Exception) {
                if (failure is kotlinx.coroutines.CancellationException) throw failure
                val actual = JSONArray(perform("/rest/v1/listings?select=image_paths&id=eq." + Uri.encode(id) +
                    "&user_id=eq." + session.userId, jwt = session.accessToken))
                val stored = actual.optJSONObject(0)?.optJSONArray("image_paths")
                val matches = stored != null && stored.length() == paths.size &&
                    paths.indices.all { stored.getString(it) == paths[it] }
                if (!matches) throw failure
            }
            Unit
        }
    suspend fun uploadPhoto(session: PelakSession, resolver: ContentResolver, image: Uri,
        photoId: String = UUID.randomUUID().toString(), rotation: Int = 0, prepared: ByteArray? = null): String =
        withContext(Dispatchers.IO) {
            require(photoId.matches(Regex("[a-fA-F0-9-]{36}")))
            val started = android.os.SystemClock.elapsedRealtime()
            val bytes = try { prepared?.also { require(jpegBytesValid(it)) } ?: preparePhotoBounded(resolver, image, rotation, 512 * 1024) }
                catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                catch (_: Exception) { throw java.io.IOException("آماده‌سازی عکس ناموفق") }
            val prepMs = android.os.SystemClock.elapsedRealtime() - started
            val path = session.userId + "/" + photoId + ".jpg"
            val firstRelay = preferredPhotoRelay.get()
            val diagnostics = mutableListOf<String>()
            var ambiguous = false
            for (relay in listOf(firstRelay, !firstRelay)) {
                val route = if (relay) "relay" else "direct"
                val begin = android.os.SystemClock.elapsedRealtime()
                val endpoint = if (relay) photoRelayUrl(session.userId, photoId)
                    else PelakConfig.API_ROOT + "/storage/v1/object/car-images/" + Uri.encode(path, "/")
                val builder = okhttp3.Request.Builder().url(endpoint)
                    .header("Authorization", "Bearer " + session.accessToken)
                    .header("x-upsert", "false")
                    .post(bytes.toRequestBody("image/jpeg".toMediaType()))
                if (!relay) builder.header("apikey", PelakConfig.PUBLIC_KEY)
                try {
                    var stop = false
                    photoUploadClient.newCall(builder.build()).execute().use { response ->
                        val status = response.code
                        val elapsed = android.os.SystemClock.elapsedRealtime() - begin
                        diagnostics += "$route HTTP $status ${elapsed}ms"
                        if (response.isSuccessful) {
                            preferredPhotoRelay.set(relay)
                            android.util.Log.i("PelakPhoto", "prep=${prepMs}ms bytes=${bytes.size} " + diagnostics.joinToString(";"))
                            return@withContext path
                        }
                        // Duplicate may mean the previous request actually succeeded.
                        val duplicate = status == 409 || (status == 400 &&
                            Regex("duplicate|already.?exists", RegexOption.IGNORE_CASE)
                                .containsMatchIn(response.peekBody(8192).string()))
                        if (duplicate || status >= 500) ambiguous = true
                        // Do not retry authorization or size failures at the same storage origin.
                        if (!relay && status in listOf(401, 403, 413)) {
                            if (!ambiguous) throw IllegalArgumentException("HTTP $status")
                            stop = true
                        }
                        if (duplicate) stop = true
                    }
                    if (stop) break
                } catch (cancel: kotlinx.coroutines.CancellationException) {
                    throw cancel
                } catch (failure: IllegalArgumentException) {
                    throw failure
                } catch (failure: Exception) {
                    ambiguous = true
                    diagnostics += "$route ${failure.javaClass.simpleName} ${android.os.SystemClock.elapsedRealtime() - begin}ms"
                }
            }
            // Reconcile once after the transport attempts, not twice after every failed attempt.
            if (ambiguous && photoExists(session, path, bytes.size, firstRelay)) {
                android.util.Log.i("PelakPhoto", "recovered; prep=${prepMs}ms bytes=${bytes.size}")
                return@withContext path
            }
            val detail = diagnostics.joinToString("; ")
            android.util.Log.w("PelakPhoto", "prep=${prepMs}ms bytes=${bytes.size} $detail")
            throw java.io.IOException("ارسال ناموفق: $detail")
        }

    private fun photoRelayUrl(owner: String, photo: String): String =
        "https://pelakauto.ir/api/native-photo-upload?owner=" + Uri.encode(owner) + "&photo=" + Uri.encode(photo)

    private fun photoExists(session: PelakSession, path: String, expectedBytes: Int, relayFirst: Boolean): Boolean {
        val filename = path.substringAfterLast('/')
        val photoId = filename.removeSuffix(".jpg")
        for (relay in listOf(relayFirst, !relayFirst)) {
            try {
                val builder = okhttp3.Request.Builder()
                    .header("Authorization", "Bearer " + session.accessToken)
                    .header("Cache-Control", "no-cache")
                if (relay) {
                    builder.url(photoRelayUrl(session.userId, photoId) + "&size=" + expectedBytes).get()
                } else {
                    val payload = JSONObject().put("prefix", session.userId)
                        .put("search", filename).put("limit", 20)
                    builder.url(PelakConfig.API_ROOT + "/storage/v1/object/list/car-images")
                        .header("apikey", PelakConfig.PUBLIC_KEY)
                        .post(payload.toString().toRequestBody("application/json".toMediaType()))
                }
                photoProbeClient.newCall(builder.build()).execute().use { response ->
                    if (response.isSuccessful) {
                        val body = response.body?.string().orEmpty()
                        val found = if (relay) JSONObject(body).optBoolean("exists", false)
                            else matchesUploadedPhoto(body, filename, expectedBytes)
                        if (found) return true
                    }
                }
            } catch (_: Exception) { /* The other trusted route may still respond. */ }
        }
        return false
    }

    suspend fun removeUnattachedPhoto(session: PelakSession, path: String) =
        withContext(Dispatchers.IO) {
            val conn = URL(PelakConfig.API_ROOT + "/storage/v1/object/car-images/" +
                Uri.encode(path, "/")).openConnection() as HttpURLConnection
            try {
                conn.requestMethod = "DELETE"
                conn.connectTimeout = 10000; conn.readTimeout = 10000
                conn.setRequestProperty("apikey", PelakConfig.PUBLIC_KEY)
                conn.setRequestProperty("Authorization", "Bearer " + session.accessToken)
                if (conn.responseCode !in 200..299) throw IllegalStateException("پاک‌سازی عکس ناتمام ماند")
            } finally { conn.disconnect() }
            Unit
        }

    suspend fun reportListing(session: PelakSession, listingId: String, category: String, details: String) =
        withContext(Dispatchers.IO) {
            require(category in setOf("fraud", "incorrect", "wrong_photos", "duplicate", "suspicious_contact", "other"))
            require(details.trim().length in 10..1200)
            perform("/rest/v1/rpc/pelak_report_listing", "POST",
                JSONObject().put("p_listing_id", listingId)
                    .put("p_category", category)
                    .put("p_details", details.trim()), session.accessToken)
            Unit
        }
    data class RevisionNotice(val reason: String, val deleteAfter: String?, val state: String = "needs_revision")

    private suspend fun myRevisionReasons(session: PelakSession, ids: String): Map<String, RevisionNotice> =
        withContext(Dispatchers.IO) {
            val rows = JSONArray(perform(
                "/rest/v1/pelak_listing_rejections?select=listing_id,reason,review_state,delete_after" +
                    "&owner_id=eq." + Uri.encode(session.userId) +
                    "&listing_id=in.(" + ids + ")",
                jwt = session.accessToken
            ))
            (0 until rows.length()).associate { index ->
                val item = rows.getJSONObject(index)
                item.getString("listing_id") to RevisionNotice(
                    item.optString("reason", "نیازمند اصلاح"),
                    item.optString("delete_after").takeUnless { it.isBlank() || it == "null" },
                    item.getString("review_state")
                )
            }
        }

    suspend fun cancelMyListing(session: PelakSession, listingId: String) =
        withContext(Dispatchers.IO) {
            val result = perform("/rest/v1/rpc/pelak_cancel_my_listing", "POST",
                JSONObject().put("p_listing_id", listingId), session.accessToken)
            if (result.trim() != "true") throw IllegalStateException("لغو آگهی تأیید نشد")
            Unit
        }

    suspend fun renewMyListing(session: PelakSession, listingId: String) =
        withContext(Dispatchers.IO) {
            val result = perform("/rest/v1/rpc/pelak_renew_my_listing", "POST",
                JSONObject().put("p_listing_id", listingId), session.accessToken)
            if (result.isBlank() || result.trim() == "null")
                throw IllegalStateException("تمدید آگهی تأیید نشد")
            Unit
        }

    suspend fun resubmitMyListing(session: PelakSession, listingId: String) =
        withContext(Dispatchers.IO) {
            val result = perform("/rest/v1/rpc/pelak_resubmit_rejected_listing", "POST",
                JSONObject().put("p_listing_id", listingId), session.accessToken)
            if (!JSONObject(result).optBoolean("success"))
                throw IllegalStateException("ارسال مجدد آگهی تأیید نشد")
            Unit
        }

    suspend fun showroomInvitations(session: PelakSession): List<ShowroomInvitation> = withContext(Dispatchers.IO) {
        parseShowroomInvitations(perform("/rest/v1/rpc/pelak_pro_my_invites", "POST", JSONObject(), session.accessToken))
    }

    suspend fun acceptShowroomInvitation(session: PelakSession, dealerId: String): Unit =
        withContext(Dispatchers.IO) {
            val result = perform("/rest/v1/rpc/pelak_pro_accept_team", "POST",
                JSONObject().put("p_dealer", dealerId), session.accessToken)
            check(result.trim() == "true") { "Invitation was not accepted" }
        }

    suspend fun supportThreadForMessage(session: PelakSession, id: String): SupportThread? = withContext(Dispatchers.IO) {
        if (!id.matches(Regex("[a-fA-F0-9-]{36}"))) return@withContext null
        val rows = JSONArray(perform("/rest/v1/pelak_support_messages?select=thread_id&id=eq.$id", jwt = session.accessToken))
        val threadId = rows.optJSONObject(0)?.optString("thread_id") ?: return@withContext null
        supportThreads(session).firstOrNull { it.id == threadId }
    }

    suspend fun supportThreads(session: PelakSession): List<SupportThread> = withContext(Dispatchers.IO) {
        val rows = JSONArray(perform("/rest/v1/pelak_support_threads" +
            "?select=id,subject,status&user_id=eq.${session.userId}&hidden_for_user=eq.false&order=last_message_at.desc",
            jwt = session.accessToken))
        List(rows.length()) { index ->
            val row = rows.getJSONObject(index)
            SupportThread(row.getString("id"), row.getString("subject"), row.getString("status"))
        }
    }

    suspend fun supportMessages(session: PelakSession, thread: SupportThread): List<SupportMessage> =
        withContext(Dispatchers.IO) {
            val rows = JSONArray(perform("/rest/v1/pelak_support_messages" +
                "?select=sender_id,body,attachment_paths&thread_id=eq.${thread.id}&order=created_at.asc,id.asc", jwt = session.accessToken))
            List(rows.length()) { index ->
                val row = rows.getJSONObject(index)
                val attachments = row.optJSONArray("attachment_paths") ?: JSONArray()
                SupportMessage(row.getString("sender_id") == session.userId, row.getString("body"),
                    List(attachments.length()) { attachments.optString(it) }.filter { it.isNotBlank() })
            }
        }

    suspend fun createSupportThread(session: PelakSession, thread: SupportThread): Unit =
        withContext(Dispatchers.IO) {
            perform("/rest/v1/pelak_support_threads", "POST", JSONObject()
                .put("id", thread.id).put("user_id", session.userId).put("subject", thread.subject),
                session.accessToken, "resolution=ignore-duplicates,return=minimal")
        }

    suspend fun uploadSupportScreenshot(session: PelakSession, thread: SupportThread, id: String,
        resolver: ContentResolver, image: Uri): String = withContext(Dispatchers.IO) {
        val bytes = preparePhotoBounded(resolver, image, 0)
        require(bytes.size in 1..(5 * 1024 * 1024)) { "حجم تصویر بیش از ۵ مگابایت است" }
        val path = "${session.userId}/${thread.id}/$id.jpg"
        val request = okhttp3.Request.Builder()
            .url(PelakConfig.API_ROOT + "/storage/v1/object/support-images/" + Uri.encode(path, "/"))
            .header("apikey", PelakConfig.PUBLIC_KEY)
            .header("Authorization", "Bearer " + session.accessToken)
            .header("x-upsert", "false")
            .post(bytes.toRequestBody("image/jpeg".toMediaType())).build()
        photoUploadClient.newCall(request).execute().use { response ->
            if (!response.isSuccessful) {
                val rows = perform("/storage/v1/object/list/support-images", "POST",
                    JSONObject().put("prefix", "${session.userId}/${thread.id}").put("search", "$id.jpg").put("limit", 20),
                    session.accessToken)
                check(matchesUploadedPhoto(rows, "$id.jpg", bytes.size)) { "ارسال تصویر تأیید نشد" }
            }
        }
        path
    }

    suspend fun signedSupportScreenshot(session: PelakSession, path: String): String? = withContext(Dispatchers.IO) {
        val signed = JSONObject(perform("/storage/v1/object/sign/support-images/" + Uri.encode(path, "/"),
            "POST", JSONObject().put("expiresIn", 300), session.accessToken)).optString("signedURL")
        when {
            signed.startsWith("/storage/v1/") -> PelakConfig.API_ROOT + signed
            signed.startsWith("/object/sign/") -> PelakConfig.API_ROOT + "/storage/v1" + signed
            else -> null
        }
    }

    suspend fun sendSupportMessage(session: PelakSession, thread: SupportThread, id: String, body: String,
        attachment: String? = null): Unit =
        withContext(Dispatchers.IO) {
            perform("/rest/v1/pelak_support_messages", "POST", JSONObject().put("id", id)
                .put("thread_id", thread.id).put("sender_id", session.userId).put("body", body)
                .apply { if (attachment != null) put("attachment_paths", JSONArray().put(attachment)) },
                session.accessToken, "resolution=ignore-duplicates,return=minimal")
        }

    suspend fun publicShowroomTicker(): List<PublicShowroomCard> = withContext(Dispatchers.IO) {
        parsePublicShowroomTicker(perform("/rest/v1/rpc/pelak_public_showroom_directory", "POST", JSONObject()))
    }

    suspend fun myShowroom(session: PelakSession): ShowroomProfile? = withContext(Dispatchers.IO) {
        val body = perform("/rest/v1/rpc/pelak_free_showroom_me", "POST", JSONObject(), session.accessToken)
        if (body.trim() == "null") return@withContext null
        val row = JSONObject(body)
        fun text(key: String) = if (row.isNull(key)) "" else row.optString(key)
        ShowroomProfile(text("business_name"), text("city"),
            text("public_phone"), text("bio"), text("status"),
            text("free_avatar_path"), text("free_cover_path"))
    }

    suspend fun saveShowroom(session: PelakSession, profile: ShowroomProfile): Unit =
        withContext(Dispatchers.IO) {
            perform("/rest/v1/rpc/pelak_free_showroom_save", "POST", JSONObject()
                .put("p_business_name", profile.name.trim()).put("p_city", profile.city.trim())
                .put("p_public_phone", profile.phone.trim().ifBlank { null } ?: JSONObject.NULL)
                .put("p_bio", profile.bio.trim().ifBlank { null } ?: JSONObject.NULL), session.accessToken)
        }

    fun showroomMediaUrl(session: PelakSession, kind: ShowroomImageKind, path: String): String? =
        checkedShowroomImagePath(session.userId, kind, path)?.let {
            PelakConfig.API_ROOT + "/storage/v1/object/public/pelak-showrooms/" + Uri.encode(it, "/")
        }

    suspend fun uploadShowroomImage(session: PelakSession, resolver: ContentResolver, image: Uri,
        kind: ShowroomImageKind): String = withContext(Dispatchers.IO) {
        val path = requireNotNull(checkedShowroomImagePath(session.userId, kind,
            session.userId + "/" + kind.prefix + "-" + java.util.UUID.randomUUID() + ".jpg"))
        val bytes = preparePhotoBounded(resolver, image, 0, 512 * 1024)
        require(bytes.size in 1..(5 * 1024 * 1024))
        val request = okhttp3.Request.Builder()
            .url(PelakConfig.API_ROOT + "/storage/v1/object/pelak-showrooms/" + Uri.encode(path, "/"))
            .header("apikey", PelakConfig.PUBLIC_KEY)
            .header("Authorization", "Bearer " + session.accessToken)
            .header("x-upsert", "false")
            .post(bytes.toRequestBody("image/jpeg".toMediaType())).build()
        photoUploadClient.newCall(request).execute().use { check(it.isSuccessful) }
        path
    }

    suspend fun attachShowroomImages(session: PelakSession, avatar: String?, cover: String?): Unit =
        withContext(Dispatchers.IO) {
            val a = avatar?.let { requireNotNull(checkedShowroomImagePath(session.userId, ShowroomImageKind.AVATAR, it)) }
            val c = cover?.let { requireNotNull(checkedShowroomImagePath(session.userId, ShowroomImageKind.COVER, it)) }
            val result = JSONObject(perform("/rest/v1/rpc/pelak_free_showroom_media_save", "POST", JSONObject()
                .put("p_avatar_path", a ?: JSONObject.NULL).put("p_cover_path", c ?: JSONObject.NULL), session.accessToken))
            check((a == null || result.optString("free_avatar_path") == a) &&
                (c == null || result.optString("free_cover_path") == c))
        }

    suspend fun submitDraft(session: PelakSession, id: String): Unit = withContext(Dispatchers.IO) {
        val result = perform("/rest/v1/rpc/pelak_submit_draft_for_review", "POST",
            JSONObject().put("p_listing_id", id), session.accessToken)
        check(result.trim() == "true") { "ارسال آگهی تأیید نشد" }
    }

    suspend fun registerPush(session: PelakSession, token: String) = withContext(Dispatchers.IO) {
        perform("/rest/v1/rpc/pelak_register_android_push", "POST",
            JSONObject().put("p_token", token), session.accessToken)
        Unit
    }
    suspend fun unregisterPush(session: PelakSession, token: String) = withContext(Dispatchers.IO) {
        perform("/rest/v1/rpc/pelak_unregister_android_push", "POST",
            JSONObject().put("p_token", token), session.accessToken)
        Unit
    }
}
