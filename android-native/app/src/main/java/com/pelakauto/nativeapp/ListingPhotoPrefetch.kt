package com.pelakauto.nativeapp

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import coil.imageLoader
import coil.memory.MemoryCache
import coil.request.ImageRequest
import coil.size.Scale
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit

internal enum class ListingPhotoSize(val pixels: Int, val suffix: String) {
    CARD(400, ":card400"), GALLERY(960, ":gallery960"), FULL(1600, ":full1600")
}

internal fun listingPhotoNeighbor(current: Int, count: Int): Int? =
    when {
        current !in 0 until count -> null
        current + 1 < count -> current + 1
        current > 0 -> current - 1
        else -> null
    }

internal fun ImageRequest.Builder.listingPhotoCache(path: String, jwt: String?, size: ListingPhotoSize?) {
    val key = photoCacheKey(path, jwt)
    if (size != null) {
        size(size.pixels)
        scale(if (size == ListingPhotoSize.CARD) Scale.FILL else Scale.FIT)
    }
    memoryCacheKey(key + size?.suffix.orEmpty())
    diskCacheKey(key)
}

// First render the selected photo; then warm one neighbor, with a global cap
// across visible cards. An off-screen card cancels its pending work.
private val photoPrefetchSlots = Semaphore(2)

@Composable
internal fun PrefetchAdjacentListingPhoto(
    paths: List<String>, current: Int, displayed: Set<String>, jwt: String?, size: ListingPhotoSize
) {
    val shown = paths.getOrNull(current) ?: return
    if (shown !in displayed) return
    val next = listingPhotoNeighbor(current, paths.size)?.let(paths::getOrNull) ?: return
    if (next == shown) return
    val context = LocalContext.current
    val api = remember { PelakApi() }
    LaunchedEffect(context, current, next, jwt, size) {
        delay(120)
        val loader = context.imageLoader
        val key = MemoryCache.Key(photoCacheKey(next, jwt) + size.suffix)
        photoPrefetchSlots.withPermit {
            if (loader.memoryCache?.get(key) != null) return@withPermit
            val url = api.signedPhoto(next, jwt) ?: return@withPermit
            loader.execute(ImageRequest.Builder(context).data(url).apply {
                listingPhotoCache(next, jwt, size)
            }.build())
        }
    }
}
