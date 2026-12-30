package com.pelakauto.nativeapp

import android.net.Uri
import androidx.compose.runtime.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import org.json.JSONArray

internal fun marketStorefrontScope(destination: MarketplaceDestination): Set<String> = when(destination) {
    MarketplaceDestination.PROPERTY -> setOf("property")
    MarketplaceDestination.MOTOR,MarketplaceDestination.VEHICLES -> setOf("motor")
    MarketplaceDestination.MARKET -> setOf("business","parts")
    else -> emptySet()
}
internal fun publicMarketStorefrontCategory(category: String, trade: String?) =
    if (category == "business" && trade == "realestate") "property" else category

// Input is the approved PUBLIC storefront projection, never the owner's draft table.
internal fun parsePublicMarketStorefronts(raw:String, scope:Set<String>):List<PublicShowroomCard> {
    val rows=JSONArray(raw)
    return (0 until rows.length()).mapNotNull { i ->
        val row=rows.optJSONObject(i) ?: return@mapNotNull null
        val id=row.optString("id")
        if (!marketPhotoPath(id,"$id/$id.jpg")) return@mapNotNull null
        val category=publicMarketStorefrontCategory(row.optString("category"),row.optString("trade_key"))
        if (category !in scope) return@mapNotNull null
        val name=row.optString("name").trim().take(100)
        if (name.isBlank() || name=="null") return@mapNotNull null
        val city=row.optString("city").trim().take(50).takeUnless {it.isBlank() || it=="null"}
        val path=row.optString("avatar_path").takeIf {marketPhotoPath(id,it)}
        PublicShowroomCard(id,name,city,category=category,avatarPath=path)
    }.distinctBy {it.slug}
}
internal fun marketStorefrontUrl(entry: PublicShowroomCard): String? {
    if (!marketPhotoPath(entry.slug,"${entry.slug}/${entry.slug}.jpg")) return null
    val path=when(entry.category) {
        "property" -> "/property/"; "motor" -> "/motorcycles/"; "business" -> "/businesses/"
        "parts" -> "/parts/"; else -> return null
    }
    return "https://pelakauto.ir" + path + "?store=" + Uri.encode(entry.slug)
}
@Composable
internal fun rememberMarketStorefronts(api: PelakApi, destination: MarketplaceDestination, active: Boolean):List<PublicShowroomCard> {
    var rows by remember(destination,active) {mutableStateOf<List<PublicShowroomCard>>(emptyList())}
    LaunchedEffect(api,destination,active) {
        if (!active || marketStorefrontScope(destination).isEmpty()) return@LaunchedEffect
        delay(750)
        rows=try {api.publicMarketStorefronts(destination)} catch(c:CancellationException){throw c} catch(_:Exception){emptyList()}
    }
    return rows
}
