package com.pelakauto.nativeapp

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.DisposableEffect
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

internal fun listingPhotoMemoryKey(path: String, jwt: String?, size: ListingPhotoSize?, namespace: String = "vehicle"): String =
    photoCacheKey(path, jwt) + (if(namespace == "vehicle") "" else ":$namespace") + size?.suffix.orEmpty()

// Gallery derivative and full original must never share a disk key.
internal fun listingPhotoDiskKey(path: String, jwt: String?, size: ListingPhotoSize?, namespace: String = "vehicle"): String =
    listingPhotoMemoryKey(path,jwt,size,namespace)

internal fun ImageRequest.Builder.listingPhotoCache(path: String, jwt: String?, size: ListingPhotoSize?, namespace: String = "vehicle") {
    if (size != null) {
        size(size.pixels)
        scale(if (size == ListingPhotoSize.CARD) Scale.FILL else Scale.FIT)
    }
    memoryCacheKey(listingPhotoMemoryKey(path, jwt, size, namespace))
    diskCacheKey(listingPhotoDiskKey(path, jwt, size, namespace))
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
            val result = try { kotlinx.coroutines.withTimeoutOrNull(10_000L) { load(path) } }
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

    fun retain(current:String?, next:String?) {
        val active=running ?: return
        if(active.first!=current && active.first!=next)pause()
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
    paths: List<String>, jwt: String?, size: ListingPhotoSize, slots: Semaphore = photoPrefetchSlots,listingId:String?=null,relayIndices:List<Int>?=null, namespace:String="vehicle", resolver:(suspend (String,Boolean)->String?)?=null
): ListingPhotoWarmup<ImageBitmap> {
    val context = LocalContext.current
    val api = remember { PelakApi() }
    val scope = rememberCoroutineScope()
    val currentResolver = androidx.compose.runtime.rememberUpdatedState(resolver)
    return remember(context, scope, paths, jwt, size, slots,listingId,relayIndices,namespace) {
        ListingPhotoWarmup<ImageBitmap>(scope, slots) { next ->
            val loader = context.imageLoader
            val key = MemoryCache.Key(listingPhotoMemoryKey(next, jwt, size, namespace))
            loader.memoryCache?.get(key)?.bitmap?.asImageBitmap() ?: run {
                val relay=listingId?.takeIf{jwt==null}?.let{id->relayIndices?.getOrNull(paths.indexOf(next))?.let{idx->publicListingPhotoRelay(id,false,idx,size==ListingPhotoSize.CARD,if(size==ListingPhotoSize.GALLERY)640 else null)}}
                val resolve=currentResolver.value
                val url=(if(resolve!=null)resolve(next,false) else relay?:api.signedPhoto(next,jwt))?:return@ListingPhotoWarmup null
                val result = loader.execute(ImageRequest.Builder(context).data(url).apply {
                    listingPhotoCache(next, jwt, size, namespace)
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
    enabled: Boolean = true, cyclic: Boolean = false,listingId:String?=null,relayIndices:List<Int>?=null,namespace:String="vehicle",resolver:(suspend (String,Boolean)->String?)?=null
): ListingPhotoWarmup<ImageBitmap> {
    val warm=rememberListingPhotoWarmup(paths,jwt,size,listingId=listingId,relayIndices=relayIndices,namespace=namespace,resolver=resolver)
    val shown=paths.getOrNull(current)
    val nextIndex=if(cyclic&&paths.size>1&&current in paths.indices)galleryAdvance(current,paths.size,1) else listingPhotoNeighbor(current,paths.size)
    val next=nextIndex?.let(paths::getOrNull)?.takeUnless{it==shown}
    val ready=shown!=null && shown in displayed
    DisposableEffect(warm){onDispose{warm.pause()}}
    LaunchedEffect(warm,shown,next,ready,enabled){
        if(!enabled) warm.pause()
        else {
            warm.retain(shown,next)
            if(ready && next!=null)warm.begin(next)
        }
    }
    return warm
}
