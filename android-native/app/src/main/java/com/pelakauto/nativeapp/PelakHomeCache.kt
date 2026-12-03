package com.pelakauto.nativeapp

import android.content.Context
import android.util.AtomicFile
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal const val HOME_CACHE_TTL_MS = 30 * 60 * 1000L
internal const val HOME_CACHE_LIMIT = 100
internal fun homeCacheFresh(savedAt: Long, now: Long): Boolean =
    savedAt > 0 && now >= savedAt && now - savedAt <= HOME_CACHE_TTL_MS

/** Anonymous public home-card snapshot only. No account IDs, contact details, tokens or drafts. */
internal class PelakHomeCache(context: Context) {
    private val file = AtomicFile(File(context.cacheDir, "public_home_cards_v1.json"))

    suspend fun read(): List<Car>? = withContext(Dispatchers.IO) {
        synchronized(lock) {
            runCatching {
                if (file.baseFile.length() > 1024 * 1024) return@synchronized null
                val root = JSONObject(String(file.readFully(), Charsets.UTF_8))
                if (!homeCacheFresh(root.optLong("savedAt"), System.currentTimeMillis())) return@synchronized null
                val rows = root.getJSONArray("cards")
                (0 until minOf(rows.length(), HOME_CACHE_LIMIT)).mapNotNull { i ->
                    val j = rows.getJSONObject(i)
                    if (j.optString("id").isBlank() || j.optString("listingStatus") != "published") null
                    else Car(
                        id = j.getString("id"), userId = "", title = j.optString("title"),
                        make = j.optString("make"), model = j.optString("model"), trim = j.optString("trim"),
                        year = j.optInt("year"), mileageKm = if (j.isNull("mileageKm")) null else j.optInt("mileageKm"),
                        price = if (j.isNull("price")) null else j.optString("price"),
                        priceNegotiable = j.optBoolean("priceNegotiable"), currency = j.optString("currency", "IRR"),
                        country = j.optString("country"), city = j.optString("city"), description = "",
                        vehicleStatus = j.optString("vehicleStatus"), listingStatus = "published",
                        imagePaths = listOfNotNull(j.optString("imagePath").takeIf { it.isNotBlank() }),
                        sellerPhone = "", publishedAt = j.optString("publishedAt").takeIf { it.isNotBlank() }
                    )
                }.distinctBy { it.id }
            }.getOrNull()
        }
    }

    suspend fun write(cars: List<Car>) = withContext(Dispatchers.IO) {
        synchronized(lock) {
            val rows = JSONArray()
            cars.asSequence().filter { it.listingStatus == "published" && it.id.isNotBlank() }
                .distinctBy { it.id }.take(HOME_CACHE_LIMIT).forEach { car ->
                    rows.put(JSONObject().put("id",car.id).put("title",car.title.take(240))
                        .put("make",car.make.take(100)).put("model",car.model.take(100)).put("trim",car.trim.take(100))
                        .put("year",car.year).put("mileageKm",car.mileageKm ?: JSONObject.NULL)
                        .put("price",car.price ?: JSONObject.NULL).put("priceNegotiable",car.priceNegotiable)
                        .put("currency",car.currency).put("country",car.country.take(100)).put("city",car.city.take(100))
                        .put("vehicleStatus",car.vehicleStatus).put("listingStatus","published")
                        .put("imagePath",car.imagePath.orEmpty().take(500)).put("publishedAt",car.publishedAt.orEmpty()))
                }
            val bytes = JSONObject().put("savedAt",System.currentTimeMillis()).put("cards",rows)
                .toString().toByteArray(Charsets.UTF_8)
            if (bytes.size > 1024 * 1024) return@synchronized
            runCatching {
                val out = file.startWrite()
                try { out.write(bytes); file.finishWrite(out) }
                catch (e: Exception) { file.failWrite(out); throw e }
            }
        }
        Unit
    }

    private companion object { val lock = Any() }
}
