package com.pelakauto.nativeapp

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import android.graphics.drawable.BitmapDrawable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.async
import androidx.compose.ui.platform.LocalContext
import coil.imageLoader
import coil.memory.MemoryCache
import coil.request.ImageRequest
import coil.size.Scale
import kotlinx.coroutines.sync.Semaphore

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

// A lower tier can be painted immediately while the higher tier is requested.
internal fun listingPhotoFallbacks(size: ListingPhotoSize?): List<ListingPhotoSize> = when (size) {
    ListingPhotoSize.GALLERY -> listOf(ListingPhotoSize.CARD)
    ListingPhotoSize.FULL -> listOf(ListingPhotoSize.GALLERY, ListingPhotoSize.CARD)
    else -> emptyList()
}

internal fun listingPhotoMemoryKey(path: String, jwt: String?, size: ListingPhotoSize?): String =
    photoCacheKey(path, jwt) + size?.suffix.orEmpty()

internal fun ImageRequest.Builder.listingPhotoCache(path: String, jwt: String?, size: ListingPhotoSize?) {
    val key = photoCacheKey(path, jwt)
    if (size != null) {
        size(size.pixels)
        scale(if (size == ListingPhotoSize.CARD) Scale.FILL else Scale.FIT)
    }
    memoryCacheKey(listingPhotoMemoryKey(path, jwt, size))
    diskCacheKey(key)
}

// A gallery owns at most one speculative byte transfer. It is not tied to
// settledPage (which changes on a swipe): the now-visible page can join it.
internal class ListingPhotoWarmup<T>(
    private val scope: CoroutineScope,
    private val slots: Semaphore,
    private val load: suspend (String) -> T?
) {
    private var running: Pair<String, Deferred<T?>>? = null

    fun pending(path: String): Deferred<T?>? = running?.takeIf { it.first == path }?.second

    fun begin(path: String) {
        val active = running
        if (active?.first == path || active?.second?.isCompleted == false || !slots.tryAcquire()) return
        val task = scope.async(start = CoroutineStart.LAZY) {
            try { load(path) }
            catch (c: kotlinx.coroutines.CancellationException) { throw c }
            catch (_: Exception) { null }
        }
        running = path to task
        task.invokeOnCompletion { slots.release() }
        task.start()
    }
}

private val photoPrefetchSlots = Semaphore(2)
private val photoSigningSlots = Semaphore(2)

@Composable
internal fun PrefetchAdjacentListingPhoto(
    paths: List<String>, current: Int, displayed: Set<String>, jwt: String?, size: ListingPhotoSize
): ListingPhotoWarmup<ImageBitmap> {
    val context = LocalContext.current
    val api = remember { PelakApi() }
    val scope = rememberCoroutineScope()
    val warm = remember(context, scope, paths, jwt, size) {
        ListingPhotoWarmup<ImageBitmap>(scope, photoPrefetchSlots) { next ->
            val loader = context.imageLoader
            val key = MemoryCache.Key(listingPhotoMemoryKey(next, jwt, size))
            loader.memoryCache?.get(key)?.bitmap?.asImageBitmap() ?: run {
                val url = api.signedPhoto(next, jwt) ?: return@ListingPhotoWarmup null
                val result = loader.execute(ImageRequest.Builder(context).data(url).apply {
                    listingPhotoCache(next, jwt, size)
                }.build())
                ((result as? coil.request.SuccessResult)?.drawable as? BitmapDrawable)?.bitmap?.asImageBitmap()
            }
        }
    }
    val shown = paths.getOrNull(current)
    val next = listingPhotoNeighbor(current, paths.size)?.let(paths::getOrNull)?.takeUnless { it == shown }
    val ready = shown != null && shown in displayed
    // Hide the signing round trip behind the visible image. Feed cards wait
    // until their image paints so scrolling a list does not flood the network.
    LaunchedEffect(warm, next, if (size == ListingPhotoSize.CARD) ready else true) {
        if (next != null && (size != ListingPhotoSize.CARD || ready)) {
            val key = MemoryCache.Key(listingPhotoMemoryKey(next, jwt, size))
            if (context.imageLoader.memoryCache?.get(key) == null && photoSigningSlots.tryAcquire()) {
                try { api.signedPhoto(next, jwt) } finally { photoSigningSlots.release() }
            }
        }
    }
    LaunchedEffect(warm, next, ready) {
        if (next != null && ready) warm.begin(next)
    }
    return warm
}

internal suspend fun primePublicListingCover(context: android.content.Context, api: PelakApi, cover: String) {
    val loader = context.imageLoader
    val hasMemory = loader.memoryCache?.get(MemoryCache.Key(
        listingPhotoMemoryKey(cover, null, ListingPhotoSize.CARD)
    )) != null
    if (hasMemory) return
    val hasDisk = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        try { loader.diskCache?.openSnapshot(photoCacheKey(cover, null))?.use { true } ?: false }
        catch (_: java.io.IOException) { false }
    }
    if (!hasDisk) api.signedPhoto(cover)
}
