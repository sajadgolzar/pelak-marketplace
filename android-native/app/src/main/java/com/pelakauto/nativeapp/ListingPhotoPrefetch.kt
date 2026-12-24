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

// Opening at the beginning queues 2, 3, 4...; when opening full screen in
// the middle, prioritize the forward direction before returning to earlier frames.
internal fun galleryWarmupOrder(paths: List<String>, current: Int): List<String> {
    val shown = paths.getOrNull(current) ?: return emptyList()
    return (paths.drop(current + 1) + paths.take(current)).distinct().filterNot { it == shown }
}

// A gallery owns at most one speculative byte transfer. It is not tied to
// settledPage (which changes on a swipe): the now-visible page can join it.
internal class ListingPhotoWarmup<T>(
    private val scope: CoroutineScope,
    private val slots: Semaphore,
    private val load: suspend (String) -> T?
) {
    private var running: Pair<String, Deferred<T?>>? = null
    private val attempted = mutableSetOf<String>()

    fun pending(path: String): Deferred<T?>? = running?.takeIf { it.first == path }?.second

    fun begin(path: String): Deferred<T?>? {
        val active = running
        if (active?.first == path) return active.second
        if (active?.second?.isCompleted == false || !slots.tryAcquire()) return null
        val task = scope.async(start = CoroutineStart.LAZY) {
            val result = try { load(path) }
            catch (c: kotlinx.coroutines.CancellationException) { throw c }
            catch (_: Exception) { null }
            attempted.add(path)
            result
        }
        running = path to task
        task.invokeOnCompletion { slots.release() }
        task.start()
        return task
    }

    suspend fun loadInOrder(paths: List<String>, isDisplayed: (String) -> Boolean) {
        for (path in paths) {
            while (path !in attempted && !isDisplayed(path)) {
                if (scope.coroutineContext[kotlinx.coroutines.Job]?.isActive == false) return
                val active = running?.second
                if (active != null && !active.isCompleted) {
                    active.join()
                    continue
                }
                val next = begin(path)
                if (next == null) {
                    kotlinx.coroutines.delay(100L)
                    continue
                }
                next.join()
            }
        }
    }

    fun pause() {
        val active = running ?: return
        if (!active.second.isCompleted) {
            running = null
            active.second.cancel()
        }
    }
}

private val photoPrefetchSlots = Semaphore(2)
private val photoSigningSlots = Semaphore(2)

@Composable
internal fun rememberListingPhotoWarmup(
    paths: List<String>, jwt: String?, size: ListingPhotoSize, slots: Semaphore = photoPrefetchSlots
): ListingPhotoWarmup<ImageBitmap> {
    val context = LocalContext.current
    val api = remember { PelakApi() }
    val scope = rememberCoroutineScope()
    return remember(context, scope, paths, jwt, size, slots) {
        ListingPhotoWarmup<ImageBitmap>(scope, slots) { next ->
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
}

private val feedCoverSlots = Semaphore(1)

@Composable
internal fun rememberFeedCoverWarmup(paths: List<String>): ListingPhotoWarmup<ImageBitmap> =
    rememberListingPhotoWarmup(paths, null, ListingPhotoSize.CARD, feedCoverSlots)

@Composable
internal fun PrefetchAdjacentListingPhoto(
    paths: List<String>, current: Int, displayed: Set<String>, jwt: String?, size: ListingPhotoSize,
    enabled: Boolean = true, cyclic: Boolean = false
): ListingPhotoWarmup<ImageBitmap> {
    val context = LocalContext.current
    val api = remember { PelakApi() }
    val warm = rememberListingPhotoWarmup(paths, jwt, size)
    val shown = paths.getOrNull(current)
    val nextIndex = if (cyclic && paths.size > 1 && current in paths.indices) galleryAdvance(current,paths.size,1) else listingPhotoNeighbor(current,paths.size)
    val next = nextIndex?.let(paths::getOrNull)?.takeUnless { it == shown }
    val ready = shown != null && shown in displayed
    val useBatch = jwt == null && size != ListingPhotoSize.CARD
    // Resolve public gallery URLs in one request, without delaying the visible
    // photo or starting parallel downloads. A missed batch uses normal signing.
    LaunchedEffect(warm, enabled, useBatch) {
        if (enabled && useBatch) {
            val todo = galleryWarmupOrder(paths, current).filter { path ->
                val key = MemoryCache.Key(listingPhotoMemoryKey(path, jwt, size))
                context.imageLoader.memoryCache?.get(key) == null
            }
            if (todo.isNotEmpty() && photoSigningSlots.tryAcquire()) {
                try { api.primePublicPhotoUrls(todo) } finally { photoSigningSlots.release() }
            }
        }
    }
    LaunchedEffect(warm, next, enabled, useBatch, if (size == ListingPhotoSize.CARD) ready else true) {
        if (!useBatch && enabled && next != null && (size != ListingPhotoSize.CARD || ready)) {
            val key = MemoryCache.Key(listingPhotoMemoryKey(next, jwt, size))
            if (context.imageLoader.memoryCache?.get(key) == null && photoSigningSlots.tryAcquire()) {
                try { api.signedPhoto(next, jwt) } finally { photoSigningSlots.release() }
            }
        }
    }
    LaunchedEffect(warm, next, current, ready, enabled) {
        if (!enabled) warm.pause()
        else if (ready && size != ListingPhotoSize.CARD)
            warm.loadInOrder(galleryWarmupOrder(paths, current)) { it in displayed }
        else if (next != null && ready) warm.begin(next)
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
