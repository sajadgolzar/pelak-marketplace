package com.pelakauto.nativeapp

import android.animation.ValueAnimator
import android.content.Context
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.collectIsDraggedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.IconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.LifecycleOwner
import coil.compose.AsyncImage
import coil.request.CachePolicy
import coil.request.ImageRequest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlin.math.abs
import org.json.JSONArray

private val publicShowroomSlug = Regex("[a-z0-9-]{4,100}")
private const val SHOWROOM_UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
private val showroomAvatarObject = Regex("$SHOWROOM_UUID/avatar-(?:[0-9]{13}-[a-z0-9]{1,6}|$SHOWROOM_UUID)[.]jpg")
private const val SHOWROOM_THUMBNAIL_PIXELS = 64

internal data class PublicShowroomCard(
    val slug: String, val name: String, val city: String? = null, val thumbnailUrl: String? = null,
    val category: String? = null, val avatarPath: String? = null
)

internal fun publicShowroomThumbnailUrl(avatarPath: String?): String? =
    avatarPath?.takeIf(showroomAvatarObject::matches)?.let {
        // Server-resized transport on the existing public bucket, identical to web's cache key.
        // Do not fall back to /object/public, an external logo, or the cover.
        PelakConfig.API_ROOT + "/storage/v1/render/image/public/pelak-showrooms/" + it +
            "?width=64&height=64&resize=cover&quality=55"
    }

internal fun publicShowroomPage(slug: String): String? =
    slug.takeIf(publicShowroomSlug::matches)?.let { "https://pelakauto.ir/?showroom=$it" }

internal fun parsePublicShowroomTicker(raw: String): List<PublicShowroomCard> {
    val directory = JSONArray(raw)
    val entries = linkedMapOf<String, PublicShowroomCard>()
    for (index in 0 until directory.length()) {
        val row = directory.optJSONObject(index) ?: continue
        // The public directory can include pending profiles; only explicitly approved entries rotate.
        if (row.opt("verified") != true) continue
        val slug = row.opt("slug") as? String ?: continue
        if (!publicShowroomSlug.matches(slug) || slug in entries) continue
        val name = (row.opt("name") as? String)?.trim()?.take(100)?.takeIf(String::isNotBlank) ?: continue
        val city = (row.opt("city") as? String)?.trim()?.take(50)?.takeIf(String::isNotBlank)
        entries[slug] = PublicShowroomCard(slug, name, city,
            publicShowroomThumbnailUrl(row.opt("avatar_path") as? String))
    }
    return entries.values.toList()
}

private fun systemAllowsTickerMotion(context: Context): Boolean =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ValueAnimator.areAnimatorsEnabled()
    else Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f

private const val SHOWROOM_RELOAD_MINIMUM_MS = 60_000L

@Composable
internal fun rememberPublicShowrooms(api: PelakApi, active: Boolean): List<PublicShowroomCard> {
    val lifecycle = (LocalContext.current as? LifecycleOwner)?.lifecycle
    var entries by remember(api) { mutableStateOf(emptyList<PublicShowroomCard>()) }
    var lastAttempt by remember(api) { mutableLongStateOf(-1L) }
    var resumed by remember { mutableIntStateOf(0) }
    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) resumed++
        }
        lifecycle?.addObserver(observer)
        onDispose { lifecycle?.removeObserver(observer) }
    }
    LaunchedEffect(api, active, resumed) {
        if (!active) return@LaunchedEffect
        // Do not extend launch or repeat network requests when swiping or returning quickly.
        delay(700)
        val now = SystemClock.elapsedRealtime()
        if (lastAttempt >= 0 && now - lastAttempt < SHOWROOM_RELOAD_MINIMUM_MS) return@LaunchedEffect
        lastAttempt = now
        entries = try { api.publicShowroomTicker() }
        catch (cancel: CancellationException) {
            lastAttempt = -1L
            throw cancel
        }
        catch (_: Exception) { emptyList() }
    }
    return entries
}

internal enum class ShowroomTickerMotion { SLIDE, FADE, FLIP;
    fun next() = entries[(ordinal + 1) % entries.size]
}

@Composable
internal fun PublicShowroomTicker(
    entries: List<PublicShowroomCard>,
    avatarLoader: (suspend (PublicShowroomCard) -> String?)? = null,
    motionAllowedForTest: Boolean? = null,
    intervalMs: Long = 5500L,
    onOpen: (PublicShowroomCard) -> Unit
) {
    if (entries.isEmpty()) return
    val context = LocalContext.current
    val view = LocalView.current
    val accessibility = remember(context) { context.getSystemService(AccessibilityManager::class.java) }
    var assistiveAccess by remember(accessibility) { mutableStateOf(accessibility?.isEnabled == true) }
    DisposableEffect(accessibility) {
        val listener = AccessibilityManager.AccessibilityStateChangeListener { enabled -> assistiveAccess = enabled }
        accessibility?.addAccessibilityStateChangeListener(listener)
        onDispose { accessibility?.removeAccessibilityStateChangeListener(listener) }
    }

    val lifecycle = (context as? LifecycleOwner)?.lifecycle
    var foreground by remember(lifecycle) {
        mutableStateOf(lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) != false)
    }
    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, _ ->
            foreground = lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) != false
        }
        lifecycle?.addObserver(observer)
        onDispose { lifecycle?.removeObserver(observer) }
    }
    var paused by rememberSaveable { mutableStateOf(false) }
    var tickerFocused by remember { mutableStateOf(false) }
    val pager = rememberPagerState(pageCount = { entries.size })
    val signedAvatars = remember(entries) { mutableMapOf<String,Pair<Long,String>>() }
    val cachedLoader: (suspend (PublicShowroomCard) -> String?)? = if (avatarLoader == null) null else { entry ->
        val path = entry.avatarPath
        val now = SystemClock.elapsedRealtime()
        val previous = path?.let {signedAvatars[it]}
        if (previous != null && previous.first > now) previous.second
        else avatarLoader(entry)?.also { url -> if(path != null) signedAvatars[path]=(now+90_000L) to url }
    }
    val dragged by pager.interactionSource.collectIsDraggedAsState()
    val automatic = !assistiveAccess && (motionAllowedForTest ?: systemAllowsTickerMotion(context))
    val visualStep = remember { Animatable(0f) }
    var nextStyle by remember { mutableStateOf(ShowroomTickerMotion.SLIDE) }
    var currentStyle by remember { mutableStateOf(ShowroomTickerMotion.SLIDE) }
    LaunchedEffect(pager, entries.size, automatic, foreground, paused, tickerFocused, dragged) {
        if (!automatic || !foreground || paused || tickerFocused || dragged) return@LaunchedEffect
        try {
            while (true) {
                delay(intervalMs.coerceAtLeast(800L))
                if (!view.isShown || !view.hasWindowFocus() || pager.isScrollInProgress || !(motionAllowedForTest ?: systemAllowsTickerMotion(context))) continue
                val next = (pager.currentPage + 1) % entries.size
                currentStyle = if (entries.size == 1) ShowroomTickerMotion.FLIP else nextStyle
                if (currentStyle == ShowroomTickerMotion.SLIDE) {
                    pager.animateScrollToPage(next, animationSpec = tween(340))
                } else {
                    // Only the showroom card fades/flips; the rest of the app stays stationary.
                    visualStep.animateTo(1f, tween(150))
                    pager.scrollToPage(next)
                    visualStep.snapTo(-1f)
                    visualStep.animateTo(0f, tween(180))
                }
                nextStyle = nextStyle.next()
            }
        } finally {
            withContext(NonCancellable) { visualStep.snapTo(0f) }
        }
    }

    Surface(color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth()) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            HorizontalPager(
                state = pager,
                modifier = Modifier.weight(1f).graphicsLayer {
                    val progress = visualStep.value
                    when (currentStyle) {
                        ShowroomTickerMotion.SLIDE -> { alpha = 1f; rotationY = 0f }
                        ShowroomTickerMotion.FADE -> { alpha = 1f - abs(progress); rotationY = 0f }
                        ShowroomTickerMotion.FLIP -> { alpha = 1f - abs(progress) * 0.75f; rotationY = -progress * 52f }
                    }
                }
            ) { page ->
                val showroom = entries.getOrNull(page) ?: return@HorizontalPager
                TextButton(
                    onClick = { onOpen(showroom) },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        .onFocusChanged { tickerFocused = it.isFocused }
                ) {
                    PublicShowroomTickerAvatar(
                        showroom = showroom,
                        settled = pager.settledPage == page, avatarLoader = cachedLoader
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(listOfNotNull(showroom.name, showroom.city).joinToString(" · "),
                        maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            if (automatic) {
                IconButton(onClick = { paused = !paused }) {
                    Icon(
                        imageVector = if (paused) Icons.Filled.PlayArrow else Icons.Filled.Pause,
                        contentDescription = if (paused) "ادامه حرکت" else "توقف حرکت",
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun PublicShowroomTickerAvatar(showroom: PublicShowroomCard, settled: Boolean,
    avatarLoader: (suspend (PublicShowroomCard) -> String?)?) {
    val context = LocalContext.current
    var ready by remember(showroom, settled) { mutableStateOf(false) }
    var thumbnailUrl by remember(showroom) { mutableStateOf(showroom.thumbnailUrl) }
    LaunchedEffect(showroom, settled) {
        if (!settled) return@LaunchedEffect
        // Only a settled, visible avatar is resolved; no private paths or eager bulk signing.
        delay(450)
        if (showroom.avatarPath != null && avatarLoader != null) {
            thumbnailUrl = try { avatarLoader(showroom) } catch (cancel: CancellationException) { throw cancel } catch (_: Exception) { null }
        }
        ready = true
    }
    Box(
        Modifier.size(28.dp).testTag("showroom-avatar-slot").clip(CircleShape)
            .background(MaterialTheme.colorScheme.surface),
        contentAlignment = Alignment.Center
    ) {
        Icon(Icons.Outlined.Storefront, contentDescription = null, modifier = Modifier.size(15.dp))
        val loadedUrl = thumbnailUrl
        if (ready && loadedUrl != null) {
            val request = remember(context, loadedUrl) {
                ImageRequest.Builder(context)
                    .data(loadedUrl)
                    .size(SHOWROOM_THUMBNAIL_PIXELS, SHOWROOM_THUMBNAIL_PIXELS)
                    .apply { showroom.avatarPath?.let { memoryCacheKey("market-avatar:" + it) } }
                    .memoryCachePolicy(CachePolicy.ENABLED)
                    .diskCachePolicy(if (showroom.avatarPath != null) CachePolicy.DISABLED else CachePolicy.ENABLED)
                    .crossfade(false)
                    .build()
            }
            AsyncImage(request, contentDescription = null, modifier = Modifier.fillMaxSize(),
                contentScale = ContentScale.Crop)
        }
    }
}
