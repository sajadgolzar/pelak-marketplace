package com.pelakauto.nativeapp

import android.content.ActivityNotFoundException
import android.widget.Toast
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.Manifest
import android.os.Build
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.activity.compose.BackHandler
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.Image
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.res.painterResource
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Chat
import androidx.compose.material.icons.filled.Flag
import androidx.compose.foundation.BorderStroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.window.Dialog
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import kotlinx.coroutines.launch
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import java.math.BigDecimal

private val Navy = Color(0xFF10233F)
private val Gold = Color(0xFFC9A158)
private val Pale = Color(0xFFF6F8FB)
private val Ink = Color(0xFF172940)
private val ListingMuted = Color(0xFF52647A)
private val ListingLine = Color(0xFFE0E7EF)
private val ListingTint = Color(0xFFE8EEF5)

internal fun listingDisplayNumber(value: String): String = value.map { c ->
    when (c) {
        in '۰'..'۹' -> '0' + (c - '۰')
        in '٠'..'٩' -> '0' + (c - '٠')
        '٬' -> ','
        '٫' -> '.'
        else -> c
    }
}.joinToString("")

internal fun listingHasValue(value: String?): Boolean =
    value != null && value.trim().lowercase(java.util.Locale.ROOT) !in setOf("", "—", "–", "-", "نامشخص", "ثبت نشده", "قیمت نامشخص", "unknown", "null", "undefined")

internal fun visibleListingSpecs(car: Car): List<Pair<String, String>> =
    (listOf("سال ساخت" to car.year.takeIf { it in 1950..2100 }?.let { listingModelYearLabel(it, car.make) },
        "کارکرد" to car.mileageKm?.let { listingMileageLabel(it) }) +
        car.condition.rows()).mapNotNull { (label, value) ->
        value?.takeIf(::listingHasValue)?.let { label to it }
    }

@Composable
private fun ListingSpecGrid(rows: List<Pair<String, String>>) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        rows.chunked(2).forEach { pair ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                pair.forEach { (label, value) ->
                    Surface(modifier = Modifier.weight(1f), color = Pale, shape = RoundedCornerShape(12.dp)) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                            Text(label, color = ListingMuted, fontSize = 12.sp)
                            Text(listingDisplayNumber(value), color = Ink, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
                if (pair.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun ListingAction(modifier: Modifier, label: String, icon: ImageVector, primary: Boolean = false, onClick: () -> Unit) {
    val content: @Composable RowScope.() -> Unit = {
        Icon(icon, contentDescription = null, modifier = Modifier.size(19.dp))
        Spacer(Modifier.width(6.dp))
        Text(label, maxLines = 1, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    }
    val size = modifier.heightIn(min = 48.dp)
    val shape = RoundedCornerShape(12.dp)
    if (primary) Button(onClick = onClick, modifier = size, shape = shape,
        colors = ButtonDefaults.buttonColors(containerColor = Navy, contentColor = Color.White),
        contentPadding = PaddingValues(horizontal = 8.dp), content = content)
    else OutlinedButton(onClick = onClick, modifier = size, shape = shape, border = BorderStroke(1.dp, ListingLine),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = Navy),
        contentPadding = PaddingValues(horizontal = 8.dp), content = content)
}

internal fun listingStatusLabel(status: String, needsRevision: Boolean = false): String =
    if (needsRevision) "نیازمند اصلاح" else when (status) {
        "draft" -> "پیش‌نویس"
        "published" -> "منتشرشده"
        "archived" -> "بایگانی‌شده"
        "sold" -> "فروخته‌شده"
        "needs_revision" -> "نیازمند اصلاح"
        "pending", "pending_review", "submitted" -> "در انتظار بررسی"
        "cancelled", "canceled" -> "لغوشده"
        "expired" -> "منقضی‌شده"
        else -> "وضعیت نامشخص"
    }

internal fun ownerListingStatusLabel(status: String, review: String?, submitted: Boolean): String =
    if (status != "draft") listingStatusLabel(status)
    else when (review) {
        "needs_revision" -> "نیازمند اصلاح"
        "resubmitted" -> "در انتظار بررسی مجدد"
        null -> if (submitted) "در انتظار بررسی" else "پیش‌نویس"
        else -> "وضعیت بررسی نامشخص"
    }

internal fun listingMileageLabel(km: Int): String =
    java.text.NumberFormat.getIntegerInstance(java.util.Locale.US).format(km) + " کیلومتر"

@Composable
private fun ListingClose(onClose: () -> Unit, light: Boolean = false) {
    IconButton(onClick = onClose, modifier = Modifier.semantics { contentDescription = "بستن" }) {
        Text("×", fontSize = 30.sp, color = if (light) Color.White else Navy)
    }
}

@Composable
internal fun ListingPhotoCount(index: Int, count: Int, modifier: Modifier = Modifier) {
    if (count > 0) Box(modifier.background(Color(0xD910233F), RoundedCornerShape(20.dp)).padding(horizontal = 10.dp, vertical = 4.dp)) {
        Text("\u2066${index + 1}/$count\u2069", color = Color.White, fontSize = 12.sp)
    }
}

@Composable
private fun ListingGallery(paths: List<String>, title: String, jwt: String?, onOpen: (Int) -> Unit) {
    if (paths.isEmpty()) return
    val pager = rememberPagerState(pageCount = { paths.size })
    Box(Modifier.fillMaxWidth().aspectRatio(1.12f).clip(RoundedCornerShape(16.dp)).background(ListingTint)) {
        HorizontalPager(state = pager, modifier = Modifier.fillMaxSize()) { page ->
            CarPhoto(paths.getOrNull(page), title, jwt, Modifier.fillMaxSize().clickable { onOpen(page) },
                contentScale = androidx.compose.ui.layout.ContentScale.Fit)
        }
        Surface(modifier = Modifier.align(Alignment.TopEnd).padding(10.dp), color = Navy.copy(alpha = 0.9f), shape = RoundedCornerShape(10.dp)) {
            Text("نمایش کامل عکس", color = Color.White, fontSize = 11.sp, modifier = Modifier.clickable { onOpen(pager.currentPage) }.padding(9.dp))
        }
        ListingPhotoCount(pager.currentPage, paths.size, Modifier.align(Alignment.BottomEnd).padding(10.dp))
    }
}

internal fun swipePhotoPage(page: Int, count: Int, dx: Float, dy: Float, threshold: Float): Int {
    if (count < 1 || kotlin.math.abs(dx) < threshold || kotlin.math.abs(dx) < kotlin.math.abs(dy) * 1.4f) return page
    return (page + if (dx < 0) 1 else -1).coerceIn(0, count - 1)
}

@Composable
private fun ListingPhotoViewer(car: Car, initial: Int, jwt: String?, onClose: () -> Unit) {
    var page by remember(car.id, initial) { mutableIntStateOf(initial.coerceIn(0, (car.imagePaths.size - 1).coerceAtLeast(0))) }
    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Column(Modifier.fillMaxSize().background(Color(0xFF101722)).systemBarsPadding().padding(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(car.title, color = Color.White, fontWeight = FontWeight.Bold, maxLines = 1, modifier = Modifier.weight(1f))
                ListingClose(onClose, light = true)
            }
            BoxWithConstraints(Modifier.weight(1f).fillMaxWidth().clip(RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) {
                val widthPx = constraints.maxWidth.toFloat()
                val heightPx = constraints.maxHeight.toFloat()
                var scale by remember(page) { mutableStateOf(1f) }
                var offset by remember(page) { mutableStateOf(Offset.Zero) }
                Box(Modifier.fillMaxSize().pointerInput(page, widthPx, heightPx) {
                        awaitEachGesture {
                            val down = awaitFirstDown(requireUnconsumed = false)
                            var dx = 0f
                            var dy = 0f
                            var transformed = scale > 1.01f
                            var cancelled = false
                            do {
                                val event = awaitPointerEvent()
                                if (event.changes.any { it.isConsumed }) { cancelled = true; break }
                                val fingers = event.changes.count { it.pressed }
                                val pan = event.calculatePan()
                                if (fingers > 1 || scale > 1.01f) {
                                    transformed = true
                                    val next = (scale * event.calculateZoom()).coerceIn(1f, 4f)
                                    val maxX = widthPx * (next - 1f) / 2f
                                    val maxY = heightPx * (next - 1f) / 2f
                                    offset = if (next <= 1.01f) Offset.Zero else Offset(
                                        (offset.x + pan.x).coerceIn(-maxX, maxX),
                                        (offset.y + pan.y).coerceIn(-maxY, maxY))
                                    scale = if (next <= 1.01f) 1f else next
                                    event.changes.forEach { if (it.position != it.previousPosition) it.consume() }
                                } else if (!transformed) {
                                    val change = event.changes.firstOrNull { it.id == down.id }
                                    if (change != null) {
                                        dx += change.position.x - change.previousPosition.x
                                        dy += change.position.y - change.previousPosition.y
                                        if (kotlin.math.abs(dx) > viewConfiguration.touchSlop &&
                                            kotlin.math.abs(dx) > kotlin.math.abs(dy)) change.consume()
                                    }
                                }
                            } while (event.changes.any { it.pressed })
                            if (!cancelled && !transformed) {
                                val threshold = maxOf(viewConfiguration.touchSlop * 3, widthPx * 0.14f)
                                page = swipePhotoPage(page, car.imagePaths.size, dx, dy, threshold)
                            }
                        }
                    }) {
                    CarPhoto(car.imagePaths.getOrNull(page), car.title, jwt,
                        Modifier.fillMaxSize().graphicsLayer {
                            scaleX = scale; scaleY = scale; translationX = offset.x; translationY = offset.y
                        }, contentScale = androidx.compose.ui.layout.ContentScale.Fit, highResolution = true)
                }
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween) {
                TextButton(enabled = page > 0, onClick = { page-- }) { Text("قبلی", color = if (page > 0) Color.White else Color.Gray) }
                ListingPhotoCount(page, car.imagePaths.size)
                TextButton(enabled = page < car.imagePaths.lastIndex, onClick = { page++ }) {
                    Text("بعدی", color = if (page < car.imagePaths.lastIndex) Color.White else Color.Gray)
                }
            }
            Text("برای ورق‌زدن بکشید؛ برای بزرگ‌نمایی از دو انگشت استفاده کنید.", color = Color(0xFFD8E1ED), fontSize = 12.sp)
        }
    }
}

internal data class NotificationRoute(val kind: String, val sourceId: String, val event: Long)

class MainActivity : ComponentActivity() {
    private companion object { val coldStartGate = PelakColdStartGate() }
    private var notification by mutableStateOf<NotificationRoute?>(null)
    private fun readNotification(intent: Intent?) {
        val kind = intent?.getStringExtra("pelak_kind")
            ?: intent?.getStringExtra("kind")?.takeIf { it in listOf("radar_new_listing", "radar_price_drop") }
            ?: return
        val source = intent?.getStringExtra("pelak_source") ?: intent?.getStringExtra("source_id").orEmpty()
        notification = NotificationRoute(kind, source, System.nanoTime())
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        readNotification(intent)
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        readNotification(intent)
        val showStartupIntro = coldStartGate.claim(
            restored = savedInstanceState != null,
            notification = notification != null || intent?.action != Intent.ACTION_MAIN,
            animationEnabled = runCatching { pelakIntroMotionAllowed(this) }.getOrDefault(false)
        )
        enableEdgeToEdge(statusBarStyle = SystemBarStyle.light(
            android.graphics.Color.WHITE, android.graphics.Color.WHITE))
        runCatching { PelakPush.initialize(applicationContext) }
        setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme(
                    colorScheme = lightColorScheme(
                        primary = Navy,
                        secondary = Gold,
                        secondaryContainer = ListingTint,
                        onSecondaryContainer = Navy,
                        primaryContainer = ListingTint,
                        onPrimaryContainer = Navy,
                        background = Pale,
                        surface = Color.White,
                        onPrimary = Color.White,
                        onSurface = Ink
                    )
                ) { PelakNativeApp(notification, showStartupIntro) }
            }
        }
    }
}

private fun revisionDeadlineMillis(raw: String?): Long? {
    if (raw.isNullOrBlank()) return null
    return runCatching { java.time.OffsetDateTime.parse(raw).toInstant().toEpochMilli() }
        .recoverCatching { java.time.Instant.parse(raw).toEpochMilli() }
        .getOrNull()
}

private data class ChatTarget(val listingId: String, val peerId: String, val title: String)

// Visible navigation is five tabs; internal routes 1, 3 and 7 remain accessible.
private val nav = listOf(
    Triple("آگهی‌ها", "listings", 0),
    Triple("کشف", "discover", 9),
    Triple("ثبت آگهی", "post", 2),
    Triple("نشان‌ها", "bookmark", 6),
    Triple("پلاک من", "account", 4)
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PelakNativeApp(notification: NotificationRoute?, showStartupIntro: Boolean) {
    val keyboardVisible = WindowInsets.isImeVisible
    val api = remember { PelakApi() }
    val context = LocalContext.current
    val store = remember { PelakSessionStore(context) }
    val recentStore = remember { PelakRecentViews(context) }
    val analyticsVisitor = remember {
        val prefs = context.getSharedPreferences("pelak_listing_metrics", android.content.Context.MODE_PRIVATE)
        val saved = prefs.getString("visitor_v2", null)
        val valid = saved?.let { runCatching { java.util.UUID.fromString(it) }.getOrNull()?.toString() }
        valid ?: java.util.UUID.randomUUID().toString().also { prefs.edit().putString("visitor_v2", it).apply() }
    }
    val scope = rememberCoroutineScope()
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var cars by remember { mutableStateOf<List<Car>>(emptyList()) }
    var mine by remember { mutableStateOf<List<Car>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var introPending by remember { mutableStateOf(showStartupIntro) }
    var introMinimumElapsed by remember { mutableStateOf(false) }
    val homeCache = remember { PelakHomeCache(context.applicationContext) }
    var homeFromCache by remember { mutableStateOf(false) }
    var homeLiveReady by remember { mutableStateOf(false) }
    var homeRequestGeneration by remember { mutableIntStateOf(0) }
    var homeDisplayedFilters by remember { mutableStateOf(ListingFilters()) }
    var homeRefreshJob by remember { mutableStateOf<kotlinx.coroutines.Job?>(null) }
    var mineLoading by remember { mutableStateOf(false) }
    var mineHasMore by remember { mutableStateOf(false) }
    var mineMoreLoading by remember { mutableStateOf(false) }
    var mineMoreError by remember { mutableStateOf<String?>(null) }
    var mineError by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var search by rememberSaveable { mutableStateOf("") }
    var publicFilters by remember { mutableStateOf(ListingFilters()) }
    val searchPrefs = remember { context.getSharedPreferences("pelak_native_search_history", android.content.Context.MODE_PRIVATE) }
    var searchHistory by remember {
        mutableStateOf(searchPrefs.getString("recent_queries", "").orEmpty().split("\n")
            .filter { it.isNotBlank() }.take(8))
    }
    fun saveSearchQuery(query: String) {
        val clean = query.trim().replace("\n", " ").take(80)
        if (clean.length < 2) return
        val updated = (listOf(clean) + searchHistory.filterNot { it.equals(clean, ignoreCase = true) }).take(8)
        searchHistory = updated
        searchPrefs.edit().putString("recent_queries", updated.joinToString("\n")).apply()
    }
    var selected by remember { mutableStateOf<Car?>(null) }
    var expandedPhoto by remember { mutableStateOf<Pair<Car, Int>?>(null) }
    var reporting by remember { mutableStateOf<Car?>(null) }
    var session by remember { mutableStateOf<PelakSession?>(store.load()) }
    val social = remember(session?.userId) { NativeSocialState(api) }
    var commentsCar by remember(session?.userId) { mutableStateOf<Car?>(null) }
    LaunchedEffect(social) { try { social.activate() } catch (c: kotlinx.coroutines.CancellationException) { throw c } catch (_: Exception) {} }
    var editing by remember { mutableStateOf<Car?>(null) }
    var chatTarget by remember { mutableStateOf<ChatTarget?>(null) }
    var searched by remember { mutableStateOf<List<Car>>(emptyList()) }
    var searchLoading by remember { mutableStateOf(false) }
    var searchError by remember { mutableStateOf<String?>(null) }
    var moreLoading by remember { mutableStateOf(false) }
    var searchHasMore by remember { mutableStateOf(true) }
    var homeHasMore by remember { mutableStateOf(true) }
    var favorites by remember { mutableStateOf<List<Car>>(emptyList()) }
    var favoriteIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var recentCars by remember { mutableStateOf<List<Car>>(emptyList()) }
    var recentLoading by remember { mutableStateOf(false) }
    var recentError by remember { mutableStateOf<String?>(null) }
    var recentRevision by remember { mutableIntStateOf(0) }
    var favoritesLoading by remember { mutableStateOf(false) }
    var favoritesError by remember { mutableStateOf<String?>(null) }
    var favoriteBusy by remember { mutableStateOf(false) }
    var ownerActionBusy by remember { mutableStateOf(false) }
    var ownerActionConfirm by remember { mutableStateOf<Pair<Car, String>?>(null) }

    fun refreshRecent() {
        scope.launch {
            recentLoading = true
            recentError = null
            try {
                val rows = api.publishedByIds(recentStore.ids(session?.userId))
                recentCars = rows
            } catch (_: Exception) {
                recentError = "دریافت بازدیدهای اخیر ناموفق بود؛ دوباره تلاش کن."
            } finally { recentLoading = false }
        }
    }
    fun saveSession(value: PelakSession) {
        store.save(value)
        session = value
    }
    var reauthUser by remember { mutableStateOf<String?>(null) }
    var showReauth by remember { mutableStateOf(false) }
    val sessionRecovery = remember {
        PelakSessionRecovery(current = { session }, refresh = { api.refreshSession(it) }, save = { saveSession(it) },
            onReauth = { rejected -> if (session?.refreshToken == rejected.refreshToken) { reauthUser = rejected.userId; showReauth = true } })
    }
    fun refreshFavorites(current: PelakSession) {
        scope.launch {
            favoritesLoading = true
            favoritesError = null
            try {
                val fresh = sessionRecovery.fresh(current.userId)
                val ids = api.favoriteIds(fresh)
                val rows = api.favoriteCars(fresh)
                if (session?.userId == current.userId) {
                    favoriteIds = ids
                    favorites = rows
                }
            } catch (_: Exception) {
                favoritesError = "دریافت نشان‌ها ناموفق بود؛ دوباره تلاش کن."
            } finally { favoritesLoading = false }
        }
    }

    fun toggleListingFavorite(car: Car) {
        if (favoriteBusy || car.listingStatus != "published") return
        val current = session ?: run { selected = null; tab = 4; return }
        val saved = car.id in favoriteIds
        favoriteBusy = true
        scope.launch {
            try {
                val fresh = sessionRecovery.fresh(current.userId)
                api.setFavorite(fresh, car.id, !saved)
                if (session?.userId == current.userId) {
                    favoriteIds = if (saved) favoriteIds - car.id else favoriteIds + car.id
                    if (tab == 6) refreshFavorites(fresh)
                }
            } catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
            catch (_: Exception) {
                Toast.makeText(context, "ذخیره نشان ناموفق بود؛ دوباره تلاش کن.", Toast.LENGTH_SHORT).show()
            } finally { favoriteBusy = false }
        }
    }

    // Refresh immediately when returning to the app after sleep, network changes or an update.
    // The shared recovery mutex prevents a simultaneous timer refresh from rotating the token twice.
    val sessionLifecycle = (context as? androidx.lifecycle.LifecycleOwner)?.lifecycle
    DisposableEffect(sessionLifecycle, sessionRecovery) {
        val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
            if (event == androidx.lifecycle.Lifecycle.Event.ON_RESUME) {
                val current = session
                if (current != null && reauthUser == null) {
                    scope.launch {
                        try { sessionRecovery.fresh(current.userId) }
                        catch (_: PelakReauthRequired) { /* The same-account recovery dialog is shown. */ }
                        catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                        catch (_: Exception) { /* Temporary failures retain the encrypted session. */ }
                    }
                }
            }
        }
        sessionLifecycle?.addObserver(observer)
        onDispose { sessionLifecycle?.removeObserver(observer) }
    }
    LaunchedEffect(session?.userId, reauthUser) {
        if (reauthUser != null) return@LaunchedEffect
        while (true) {
            val current = session ?: break
            delay((current.expiresAtMs - System.currentTimeMillis() - 180000L)
                .coerceIn(1000L, 45L * 60L * 1000L))
            try { sessionRecovery.fresh(current.userId) }
            catch (_: PelakReauthRequired) { break }
            catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
            catch (_: Exception) { delay(30000L) }
        }
    }
    LaunchedEffect(session?.accessToken) {
        val active = session ?: return@LaunchedEffect
        if (reauthUser != null) return@LaunchedEffect
        repeat(3) { attempt ->
            val token = kotlinx.coroutines.withTimeoutOrNull(15000L) {
                kotlinx.coroutines.suspendCancellableCoroutine<String?> { cont ->
                    PelakPush.token(context) { value -> if (cont.isActive) cont.resumeWith(Result.success(value)) }
                }
            }
            if (!token.isNullOrBlank() && session?.userId == active.userId) {
                try { val fresh = sessionRecovery.fresh(active.userId); api.registerPush(fresh, token); return@LaunchedEffect }
                catch (_: PelakReauthRequired) { return@LaunchedEffect }
                catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                catch (_: Exception) { android.util.Log.w("PelakPush", "Device registration failed") }
            }
            if (attempt < 2) delay(5000L * (attempt + 1))
        }
    }
    // Save only settled searches, not every intermediate character while typing.
    LaunchedEffect(tab, search) {
        if (tab == 1 && search.trim().length >= 2) {
            delay(1500)
            if (tab == 1) saveSearchQuery(search)
        }
    }
    LaunchedEffect(tab, search, publicFilters) {
        if (tab == 1) {
            searchLoading = true
            val requestedSearch = search
            delay(320)
            searchError = null
            try {
                val results = api.published(requestedSearch, filters = publicFilters)
                if (tab == 1 && search == requestedSearch) {
                    searched = results
                    searchHasMore = results.size == 100
                }
            } catch (_: Exception) {
                if (tab == 1 && search == requestedSearch)
                    searchError = "خطای جست‌وجوی سرور؛ دوباره تلاش کن."
            } finally {
                if (tab == 1 && search == requestedSearch) searchLoading = false
            }
        }
    }

    fun refresh() {
        val requested = publicFilters
        val generation = ++homeRequestGeneration
        homeRefreshJob?.cancel()
        if (homeDisplayedFilters != requested) {
            cars = emptyList()
            homeFromCache = false
            homeDisplayedFilters = requested
        }
        loading = true
        error = null
        homeHasMore = false
        homeRefreshJob = scope.launch {
            try {
                val rows = api.published(filters = requested)
                if (generation == homeRequestGeneration && requested == publicFilters) {
                    cars = rows
                    homeDisplayedFilters = requested
                    homeFromCache = false
                    homeLiveReady = true
                    homeHasMore = rows.size == 100
                    loading = false
                    if (requested == ListingFilters()) {
                        try { homeCache.write(rows) }
                        catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                        catch (_: Exception) { /* Cache failure must never mark a successful response as failed. */ }
                    }
                }
            } catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
            catch (_: Exception) {
                if (generation == homeRequestGeneration && requested == publicFilters) {
                    error = "دریافت آگهی‌ها ممکن نشد. اینترنت را بررسی کن."
                    homeFromCache = cars.isNotEmpty()
                    homeHasMore = false
                }
            } finally {
                if (generation == homeRequestGeneration && requested == publicFilters) {
                    loading = false
                }
            }
        }
    }
    fun refreshMine(current: PelakSession) {
        scope.launch {
            mineLoading = true
            try {
                val result = sessionRecovery.read(current.userId) { api.mine(it) }
                if (session?.userId == current.userId) {
                    mine = result; mineHasMore = result.size == 100
                    mineError = null; mineMoreError = null
                }
            }
            catch (_: Exception) {
                if (session?.userId == current.userId) mineError = "دریافت آگهی‌های من ناموفق بود. دوباره تلاش کن."
            }
            finally { mineLoading = false }
        }
    }

    LaunchedEffect(selected?.id, session?.userId) {
        selected?.let {
            if (it.listingStatus == "published") {
                recentStore.record(session?.userId, it.id)
                recentRevision++
                val active = session
                run {
                    try { api.trackListingDetail(active?.let { sessionRecovery.fresh(it.userId) }, it.id, analyticsVisitor) }
                    catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                    catch (_: Exception) { /* Viewing an ad must remain available when analytics is offline. */ }
                }
            }
        }
    }
    LaunchedEffect(tab, session?.userId, recentRevision) {
        if (tab == 7) refreshRecent()
    }
    LaunchedEffect(session?.userId) {
        favoriteIds = emptySet()
        favorites = emptyList()
        session?.let { current ->
            try { favoriteIds = sessionRecovery.read(current.userId) { api.favoriteIds(it) } } catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel } catch (_: Exception) {}
        }
    }
    LaunchedEffect(Unit) {
        val cached = homeCache.read()
        if (!homeLiveReady && publicFilters == ListingFilters() && homeDisplayedFilters == ListingFilters()
            && cars.isEmpty() && !cached.isNullOrEmpty()) {
            cars = cached
            homeFromCache = true
            homeHasMore = false
        }
    }
    LaunchedEffect(publicFilters) { refresh() }
    LaunchedEffect(tab, session?.userId) {
        if (tab == 6) session?.let { refreshFavorites(it) }
    }
    LaunchedEffect(tab, session) {
        val current = session
        if (tab == 3 && current != null) refreshMine(current)
    }

    var supportMessage by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(notification?.event, session?.userId) {
        val route = notification ?: return@LaunchedEffect
        val active = session ?: return@LaunchedEffect
        when (route.kind) {
            "listing_message" -> {
                tab = 5
                runCatching { api.messageById(active, route.sourceId) }.getOrNull()?.let { message ->
                    val peer = if (message.senderId == active.userId) message.recipientId else message.senderId
                    chatTarget = ChatTarget(message.listingId, peer, "گفتگوی آگهی")
                }
            }
            "support_message" -> { supportMessage = route.sourceId; tab = 4 }
            "listing_needs_revision", "listing_published" -> tab = 3
            "radar_new_listing", "radar_price_drop" -> { selected = null; expandedPhoto = null; chatTarget = null; tab = 8 }
        }
    }

    BackHandler(enabled = tab != 0 && selected == null && expandedPhoto == null && chatTarget == null) {
        tab = if (tab in listOf(3, 5, 6, 7, 8)) 4 else 0
    }

    // Keep the actual home screen composed and its original loading effects active.
    // Never re-arm the intro on refresh, notification navigation, or return to the app.
    LaunchedEffect(notification?.event, tab, showReauth) {
        if (notification != null || tab != 0 || showReauth) introPending = false
    }
    LaunchedEffect(introMinimumElapsed, loading) {
        if (introMinimumElapsed && !loading) introPending = false
    }
    Box(Modifier.fillMaxSize()) {
    Scaffold(
        modifier = Modifier.imePadding(),
        containerColor = Pale,
        topBar = {
            BoxWithConstraints(
                modifier = Modifier.fillMaxWidth().background(Navy).statusBarsPadding()
                    .height(60.dp).padding(horizontal = 10.dp),
                contentAlignment = Alignment.Center
            ) {
                val logoWidth = minOf(136.dp, maxWidth * 0.40f)
                PelakWordmark(Modifier.width(logoWidth).height(34.dp))
                if (reauthUser != null) TextButton(onClick = { showReauth = true }, modifier = Modifier.align(Alignment.CenterStart).width((maxWidth - logoWidth) / 2f)) { Text("ورود مجدد", color = Color.White, fontSize = 11.sp) }
                NativeUpdateChecker(
                    modifier = Modifier.align(Alignment.CenterEnd).width((maxWidth - logoWidth) / 2f),
                    compactHeader = true
                )
            }
        },
        bottomBar = {
            if (!keyboardVisible) NavigationBar(containerColor = Color.White) {
                nav.forEach { item ->
                    NavigationBarItem(
                        selected = tab == item.third ||
                            (tab == 1 && item.third == 0) ||
                            (tab == 3 && item.third == 4) ||
                            (tab in listOf(5, 7, 8) && item.third == 4),
                        onClick = {
                            if (item.third == 2 && tab != 2) editing = null
                            tab = item.third
                        },
                        icon = { PelakGlyph(item.second, Navy, Modifier.size(24.dp)) },
                        label = { Text(item.first, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                        colors = NavigationBarItemDefaults.colors(indicatorColor = ListingTint, selectedTextColor = Navy, unselectedTextColor = ListingMuted)
                    )
                }
            }
        }
    ) { padding ->
        Box(Modifier.padding(padding).consumeWindowInsets(padding).fillMaxSize()) {
            when (tab) {
                0, 1 -> {
                    val filtered = if (tab == 0) cars.takeIf { homeDisplayedFilters == publicFilters }.orEmpty() else searched
                    ListingsPanel(
                        cars = filtered,
                        social = social,
                        onSocialLogin = { selected = null; tab = 4 },
                        onComments = { commentsCar = it },
                        fullWidth = true,
                        favoriteIds = favoriteIds,
                        favoriteBusy = favoriteBusy,
                        onFavorite = ::toggleListingFavorite,
                        loading = if (tab == 0) loading || homeDisplayedFilters != publicFilters else searchLoading,
                        error = if (tab == 0) error else searchError,
                        cachedPreview = tab == 0 && homeFromCache && homeDisplayedFilters == publicFilters,
                        search = search,
                        searching = tab == 1,
                        onResumeSearch = searchHistory.firstOrNull()?.takeIf { tab == 0 }?.let { query ->
                            { search = query; tab = 1 }
                        },
                        serverFiltered = true,
                        onFiltersChanged = { publicFilters = it },
                        searchHistory = if (tab == 1) searchHistory else emptyList(),
                        onHistorySelect = { search = it },
                        onHistoryClear = {
                            searchHistory = emptyList()
                            searchPrefs.edit().remove("recent_queries").apply()
                        },
                        session = session,
                        hasMore = if (tab == 0) homeHasMore && !homeFromCache && !loading else searchHasMore && !searchLoading,
                        moreLoading = moreLoading,
                        onLoadMore = {
                            if (!moreLoading && (tab != 0 || (!loading && !homeFromCache && homeDisplayedFilters == publicFilters))) {
                                val requestedTab = tab
                                val requestedHomeGeneration = homeRequestGeneration
                                val requestedFilters = publicFilters
                                val requestedSearch = if (requestedTab == 0) "" else search
                                val start = if (requestedTab == 0) cars.size else searched.size
                                scope.launch {
                                    moreLoading = true
                                    try {
                                        val next = api.published(requestedSearch, start, filters = requestedFilters)
                                        // Ignore a stale response if the user switched tabs or changed the query.
                                        if (tab == requestedTab && publicFilters == requestedFilters &&
                                            (if (requestedTab == 0) requestedHomeGeneration == homeRequestGeneration && !homeFromCache && !loading else search == requestedSearch)) {
                                            if (requestedTab == 0) {
                                                cars = (cars + next).distinctBy { it.id }
                                                homeHasMore = next.size == 100
                                            } else {
                                                searched = (searched + next).distinctBy { it.id }
                                                searchHasMore = next.size == 100
                                            }
                                        }
                                    } catch (_: Exception) {
                                        if (tab == requestedTab && publicFilters == requestedFilters && (requestedTab == 0 || search == requestedSearch))
                                            android.widget.Toast.makeText(context, "دریافت آگهی‌های بیشتر ناموفق بود؛ دوباره تلاش کن.", android.widget.Toast.LENGTH_SHORT).show()
                                    } finally { moreLoading = false }
                                }
                            }
                        },
                        onSearchChange = { search = it },
                        onOpenSearch = { tab = 1 },
                        onRefresh = {
                            if (tab == 0) refresh()
                            else scope.launch {
                                searchLoading = true
                                try { searched = api.published(search, filters = publicFilters); searchHasMore = searched.size == 100; searchError = null }
                                catch (_: Exception) { searchError = "جست‌وجو ناموفق بود." }
                                finally { searchLoading = false }
                            }
                        },
                        onSelect = { selected = it },
                        onPost = { editing = null; tab = 2 }
                    )
                }
                2 -> {
                    val current = session
                    if (current == null) LoginRequired(onGoToLogin = { tab = 4 })
                    else DraftPanel(api = api, session = current, editing = editing, onSaved = {
                        editing = null
                        tab = 3
                        refreshMine(current)
                    })
                }
                3 -> {
                    if (session == null) LoginRequired(onGoToLogin = { tab = 4 })
                    else ListingsPanel(
                        cars = mine, loading = mineLoading, error = mineError,
                        search = "", searching = false, onSearchChange = {}, session = session,
                        onRefresh = { session?.let(::refreshMine) },
                        hasMore = mineHasMore,
                        moreLoading = mineMoreLoading,
                        moreError = mineMoreError,
                        onLoadMore = {
                            val active = session
                            if (active != null && !mineMoreLoading) scope.launch {
                                mineMoreLoading = true
                                try {
                                    val next = sessionRecovery.read(active.userId) { api.mine(it, mine.size) }
                                    if (session?.userId == active.userId) {
                                        mine = (mine + next).distinctBy { it.id }
                                        mineHasMore = next.size == 100
                                        mineMoreError = null
                                    }
                                } catch (_: Exception) {
                                    mineMoreError = "دریافت آگهی‌های بیشتر ناموفق بود؛ دوباره تلاش کن."
                                } finally { mineMoreLoading = false }
                            }
                        },
                        onSelect = { selected = it }, onPost = { editing = null; tab = 2 },
                        title = "آگهی‌های من"
                    )
                }
                7 -> {
                    ListingsPanel(
                        cars = recentCars,
                        loading = recentLoading,
                        error = recentError,
                        search = "",
                        searching = false,
                        session = session,
                        onSearchChange = {},
                        onRefresh = { refreshRecent() },
                        onSelect = { selected = it },
                        onPost = { tab = 0 },
                        title = "بازدیدهای اخیر"
                    )
                }
                6 -> {
                    val current = session
                    if (current == null) LoginRequired(onGoToLogin = { tab = 4 })
                    else ListingsPanel(
                        cars = favorites,
                        social = social,
                        onSocialLogin = { selected = null; tab = 4 },
                        onComments = { commentsCar = it },
                        fullWidth = true,
                        favoriteIds = favoriteIds,
                        favoriteBusy = favoriteBusy,
                        onFavorite = ::toggleListingFavorite,
                        loading = favoritesLoading,
                        error = favoritesError,
                        search = "",
                        searching = false,
                        session = current,
                        onSearchChange = {},
                        onRefresh = { refreshFavorites(current) },
                        onSelect = { selected = it },
                        onPost = { tab = 0 },
                        title = "نشان‌های من"
                    )
                }
                4 -> AccountPanel(
                    api = api,
                    session = session,
                    onLogin = { saveSession(it); tab = 4; refreshMine(it) },
                    sessionRecovery = sessionRecovery,
                    onNavigate = { tab = it },
                    supportMessage = supportMessage,
                    onListing = { selected = it },
                    onLogout = {
                        val current = session
                        showReauth = false; reauthUser = null; session = null; store.clear(); mine = emptyList();
                        favoriteIds = emptySet(); favorites = emptyList();
                        mineHasMore = false; mineError = null; mineMoreError = null; tab = 0
                        if (current != null) scope.launch {
                            val token = PelakPush.lastToken(context)
                            if (!token.isNullOrBlank()) runCatching { api.unregisterPush(current, token) }
                            PelakPush.discardLocalToken(context)
                        }
                    }
                )
                9 -> NativeDiscoverPanel(api, session, social, favoriteIds, favoriteBusy, ::toggleListingFavorite, { tab = 4 }, { commentsCar = it }, { selected = it })
                8 -> {
                    val current = session
                    if (current == null) LoginRequired(onGoToLogin = { tab = 4 })
                    else key(current.userId) { RadarPanel(api, current, sessionRecovery, onBack = { tab = 4 }, onListing = { selected = it }) }
                }
                else -> if (session == null) LoginRequired(onGoToLogin = { tab = 4 })
                else ChatInbox(api, session!!, onThread = { chatTarget = it })
            }
        }
    }

        if (pelakIntroVisible(introPending, loading, introMinimumElapsed, tab, notification != null, showReauth)) {
            PelakStartupIntro(onMinimumElapsed = { introMinimumElapsed = true })
        }
    }

    selected?.let { car ->
        var contactExpanded by remember(car.id) { mutableStateOf(false) }
        val context = LocalContext.current
        Dialog(onDismissRequest = { selected = null },
            properties = DialogProperties(usePlatformDefaultWidth = false)) {
            Surface(modifier = Modifier.fillMaxSize(), color = Color.White) {
                Column(Modifier.fillMaxSize()) {
                    Row(Modifier.fillMaxWidth().background(Navy).padding(horizontal = 16.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("جزئیات آگهی", fontWeight = FontWeight.Bold, fontSize = 18.sp,
                            color = Color.White, modifier = Modifier.weight(1f))
                        ListingClose(onClose = { selected = null }, light = true)
                    }
                    Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    ListingGallery(car.imagePaths, car.title,
                        session?.takeIf { it.userId == car.userId }?.accessToken) { expandedPhoto = car to it }
                    val vehicleName = listOf(car.make, car.model, car.trim).filter(::listingHasValue).joinToString(" ")
                    Text(car.title, fontWeight = FontWeight.Bold, fontSize = 21.sp, color = Ink)
                    if (vehicleName.isNotBlank()) Text(vehicleName, fontSize = 15.sp, color = ListingMuted)
                    if ((car.priceNegotiable || listingHasValue(car.price)) && listingHasValue(car.priceLabel())) Text(listingDisplayNumber(car.priceLabel()), color = Navy, fontWeight = FontWeight.Bold, fontSize = 25.sp)
                    if (car.listingStatus != "published")
                        Text(ownerListingStatusLabel(car.listingStatus, car.review?.state, car.submitted),
                            color = Navy, fontWeight = FontWeight.Medium,
                            modifier = Modifier.background(Pale, RoundedCornerShape(8.dp)).padding(horizontal = 10.dp, vertical = 5.dp))
                    HorizontalDivider(color = Color(0xFFE2E8F0))
                    val visibleSpecs = visibleListingSpecs(car)
                    if (visibleSpecs.isNotEmpty()) {
                        Text("مشخصات خودرو", color = Navy, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                        ListingSpecGrid(visibleSpecs)
                    }
                    val location = listOf(car.country, car.city).filter(::listingHasValue).joinToString("، ")
                    if (location.isNotBlank()) {
                        Text("موقعیت خودرو", color = Navy, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                        Text(location, color = Ink, fontSize = 15.sp)
                    }
                    if (car.listingStatus == "published") {
                        NativeSocialBar(social, car, session, { selected = null; tab = 4 }, { commentsCar = car },
                            onFavorite = { toggleListingFavorite(car) }, saved = car.id in favoriteIds, favoriteBusy = favoriteBusy)
                    }
                    if (car.description.isNotBlank()) {
                        HorizontalDivider(color = Color(0xFFE2E8F0))
                        Text("توضیحات", fontWeight = FontWeight.Bold, color = Navy)
                        Text(car.description, color = Ink, fontSize = 15.sp, lineHeight = 24.sp)
                    }
                    HorizontalDivider(color = Color(0xFFE2E8F0))
                    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (car.userId == session?.userId && car.listingStatus == "draft" &&
                        car.review == null && !car.submitted) {
                        Button(modifier = Modifier.fillMaxWidth(), onClick = { editing = car; selected = null; tab = 2 }) {
                            Text("ویرایش پیش‌نویس")
                        }
                        Button(modifier = Modifier.fillMaxWidth(), enabled = car.imagePaths.isNotEmpty(), onClick = {
                            ownerActionConfirm = car to "submit"; selected = null
                        }) { Text("ارسال برای بررسی") }
                    }
                    if (car.userId == session?.userId) {
                        if (car.listingStatus == "draft" && car.review?.state == "needs_revision") {
                            val notice = requireNotNull(car.review)
                            Text("علت بازگشت: " + notice.reason, color = Navy)
                            notice.deleteAfter?.let { deadline ->
                                val deadlineMs = revisionDeadlineMillis(deadline)
                                if (deadlineMs != null) {
                                    val days = kotlin.math.ceil(
                                        (deadlineMs - System.currentTimeMillis()) / 86400000.0
                                    ).toInt()
                                    Text(if (days > 0) "مهلت اصلاح: $days روز باقی مانده" else
                                        "مهلت اصلاح به پایان رسیده؛ ارسال مجدد ممکن نیست.",
                                        color = if (days > 0) Navy else MaterialTheme.colorScheme.error,
                                        fontSize = 12.sp)
                                } else {
                                    Text("آخرین مهلت اصلاح: $deadline", fontSize = 12.sp)
                                }
                            }
                            OutlinedButton(modifier = Modifier.fillMaxWidth(), onClick = { editing = car; selected = null; tab = 2 }) {
                                Text("اصلاح آگهی")
                            }
                            val deadlinePassed = revisionDeadlineMillis(notice.deleteAfter)
                                ?.let { it <= System.currentTimeMillis() } ?: true
                            if (!deadlinePassed) {
                                if (car.imagePaths.isNotEmpty()) {
                                    TextButton(onClick = {
                                        ownerActionConfirm = car to "resubmit"; selected = null
                                    }) {
                                        Text("ارسال مجدد برای بررسی")
                                    }
                                } else {
                                    Text("برای ارسال مجدد، ابتدا دست‌کم یک عکس خودرو ذخیره کن.",
                                        fontSize = 12.sp, color = MaterialTheme.colorScheme.error)
                                }
                            } else {
                                Text("مهلت تمام شده؛ آگهی و تصاویر آن در صف حذف خودکار هستند.",
                                    fontSize = 12.sp, color = MaterialTheme.colorScheme.error)
                            }
                        }
                        if (car.listingStatus == "draft" && (car.review?.state == "resubmitted" || (car.review == null && car.submitted))) {
                            Text("آگهی برای بررسی مدیر ارسال شده است.", color = Navy, fontSize = 13.sp)
                        }
                        if (car.listingStatus == "published" || car.listingStatus == "archived") {
                            OutlinedButton(modifier = Modifier.fillMaxWidth(), onClick = { ownerActionConfirm = car to "renew"; selected = null }) {
                                Text("تمدید آگهی")
                            }
                        }
                        if (car.listingStatus in listOf("draft", "published", "archived")) {
                            OutlinedButton(modifier = Modifier.fillMaxWidth(), onClick = { ownerActionConfirm = car to "cancel"; selected = null }) {
                                Text("لغو آگهی", color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.Medium)
                            }
                        }
                    }
                    }
                    }
                    if (car.listingStatus == "published") {
                        HorizontalDivider(color = ListingLine)
                        Column(Modifier.fillMaxWidth().background(Color.White).navigationBarsPadding().padding(horizontal = 16.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            val canContact = car.sellerPhone.isNotBlank() || (session != null && car.userId != session?.userId)
                            if (canContact) Button(onClick = { contactExpanded = !contactExpanded }, modifier = Modifier.fillMaxWidth()) {
                                Text(if (contactExpanded) "بستن راه‌های تماس" else "تماس با فروشنده")
                            }
                            if (contactExpanded && car.sellerPhone.isNotBlank()) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    ListingAction(Modifier.weight(1f), "تماس", Icons.Filled.Phone, primary = true, onClick = {
                                        try {
                                            context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + car.sellerPhone.filter { it.isDigit() || it == '+' })))
                                        } catch (_: ActivityNotFoundException) {
                                            Toast.makeText(context, "برنامه تماس روی دستگاه موجود نیست.", Toast.LENGTH_SHORT).show()
                                        }
                                    })
                                    ListingAction(Modifier.weight(1f), "پیامک", Icons.Filled.Email, onClick = {
                                        val phone = car.sellerPhone.filter { it.isDigit() || it == '+' }
                                        try {
                                            context.startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:$phone")).apply {
                                                putExtra("sms_body", "سلام، درباره آگهی " + car.title + " در پلاک پیام می‌دهم.")
                                            })
                                        } catch (_: ActivityNotFoundException) {
                                            Toast.makeText(context, "برنامه پیامک روی دستگاه موجود نیست.", Toast.LENGTH_SHORT).show()
                                        }
                                    })
                                }
                            }
                            if (contactExpanded && session != null && car.userId != session?.userId) {
                                ListingAction(Modifier.fillMaxWidth(), "چت پلاک", Icons.Filled.Chat, primary = car.sellerPhone.isBlank(), onClick = {
                                    chatTarget = ChatTarget(car.id, car.userId, car.title)
                                    selected = null
                                })
                            }
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                ListingAction(Modifier.weight(1f), "اشتراک‌گذاری", Icons.Filled.Share, onClick = {
                                    val message = listOf(
                                        car.title,
                                        listOf(car.make, car.model, car.trim).filter(::listingHasValue).joinToString(" "),
                                        "سال ساخت: ${listingModelYearLabel(car.year, car.make)}",
                                        car.mileageKm?.let { "کارکرد: " + listingMileageLabel(it) }.orEmpty(),
                                        "قیمت: ${car.priceLabel()}",
                                        "موقعیت: ${car.city}، ${car.country}",
                                        "شناسه آگهی: ${car.id}",
                                        "پلاک: https://pelakauto.ir/?listing=${Uri.encode(car.id)}&src=share"
                                    ).filter { it.isNotBlank() }.joinToString("\n")
                                    try {
                                        context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_TEXT, message)
                                        }, "اشتراک‌گذاری آگهی"))
                                    } catch (_: ActivityNotFoundException) {
                                        Toast.makeText(context, "برنامه‌ای برای اشتراک‌گذاری موجود نیست.", Toast.LENGTH_SHORT).show()
                                    }
                                })
                                if (session != null && car.userId != session?.userId) {
                                    ListingAction(Modifier.weight(1f), "گزارش", Icons.Filled.Flag, onClick = { reporting = car; selected = null })
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    commentsCar?.let { car -> NativeCommentsDialog(social, car, session, { selected = null; tab = 4 }, { commentsCar = null }) }
    expandedPhoto?.let { (photoCar, photoIndex) ->
        ListingPhotoViewer(photoCar, photoIndex,
            if (photoCar.userId == session?.userId) session?.accessToken else null) { expandedPhoto = null }
    }
    ownerActionConfirm?.let { (car, action) ->
        val current = session
        AlertDialog(
            onDismissRequest = { if (!ownerActionBusy) ownerActionConfirm = null },
            title = { Text(when (action) {
                "cancel" -> "لغو آگهی"
                "renew" -> "تمدید آگهی"
                "submit" -> "ارسال برای بررسی"
                else -> "ارسال مجدد برای بررسی"
            }) },
            text = { Text(when (action) {
                "cancel" -> "آگهی «${car.title}» لغو شود؟ ممکن است طبق سیاست پاک‌سازی پلاک، تصاویر آن بعداً حذف شوند."
                "renew" -> "درخواست تمدید آگهی «${car.title}» ثبت شود؟"
                "submit" -> "آگهی «${car.title}» برای بررسی مدیر ارسال شود؟"
                else -> "آگهی «${car.title}» پس از اصلاح برای بررسی دوباره ارسال شود؟"
            }) },
            confirmButton = {
                Button(enabled = !ownerActionBusy && current != null, onClick = {
                    val active = current ?: return@Button
                    scope.launch {
                        ownerActionBusy = true
                        try {
                            when (action) {
                                "cancel" -> api.cancelMyListing(active, car.id)
                                "renew" -> api.renewMyListing(active, car.id)
                                "resubmit" -> api.resubmitMyListing(active, car.id)
                                "submit" -> api.submitDraft(active, car.id)
                            }
                            ownerActionConfirm = null
                            refreshMine(active)
                            Toast.makeText(context, "درخواست با موفقیت ثبت شد.", Toast.LENGTH_SHORT).show()
                        } catch (_: Exception) {
                            Toast.makeText(context, if (action == "resubmit") "ابتدا اصلاحات را ذخیره کن؛ سپس با عکس و شماره تماس معتبر و پیش از پایان مهلت، دوباره ارسال کن." else "عملیات انجام نشد؛ وضعیت آگهی یا دسترسی را بررسی کن.", Toast.LENGTH_LONG).show()
                        } finally { ownerActionBusy = false }
                    }
                }) { Text(if (ownerActionBusy) "در حال انجام…" else "تأیید") }
            },
            dismissButton = {
                TextButton(enabled = !ownerActionBusy, onClick = { ownerActionConfirm = null }) {
                    Text("انصراف")
                }
            }
        )
    }
    reporting?.let { car ->
        val current = session
        if (current != null) ReportListingDialog(api, current, car, onClose = { reporting = null })
    }
    if (chatTarget != null && session != null) {
        ChatDialog(api, session!!, chatTarget!!, sessionRecovery, onClose = { chatTarget = null })
    }
    val reauth = session?.takeIf { it.userId == reauthUser }
    if (reauth != null && showReauth) {
        Dialog(onDismissRequest = { showReauth = false }, properties = DialogProperties(dismissOnBackPress = true, dismissOnClickOutside = false)) {
            Surface(shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth().fillMaxHeight(0.82f)) {
                Column(Modifier.fillMaxSize().padding(10.dp)) {
                    Text("برای ادامه، دوباره وارد همین حساب شو.", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(8.dp))
                    Text("اطلاعات و پیش‌نویس‌های ذخیره‌شده حذف نمی‌شوند.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 8.dp))
                    TextButton(onClick = { showReauth = false }) { Text("فعلاً نه؛ بازگشت") }
                    Box(Modifier.weight(1f)) {
                        PelakAuthPanel(api, onLogin = { renewed ->
                            if (renewed.userId != reauth.userId || session?.userId != reauth.userId)
                                throw IllegalStateException("different account")
                            saveSession(renewed)
                            reauthUser = null
                            showReauth = false
                        }, lockedEmail = reauth.email)
                    }
                }
            }
        }
    }
}

@Composable
private fun ReportListingDialog(api: PelakApi, session: PelakSession, car: Car, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    val reasons = listOf(
        "incorrect" to "مشخصات نادرست",
        "wrong_photos" to "عکس‌های نامرتبط",
        "fraud" to "احتمال کلاهبرداری",
        "duplicate" to "آگهی تکراری",
        "suspicious_contact" to "اطلاعات تماس مشکوک",
        "other" to "سایر موارد"
    )
    var reason by remember(car.id) { mutableStateOf(reasons.first().first) }
    var details by remember(car.id) { mutableStateOf("") }
    var busy by remember(car.id) { mutableStateOf(false) }
    var error by remember(car.id) { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = { if (!busy) onClose() },
        title = { Text("گزارش آگهی") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(car.title, fontWeight = FontWeight.Bold)
                reasons.forEach { (key, label) ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        RadioButton(selected = reason == key, onClick = { if (!busy) reason = key })
                        Text(label, modifier = Modifier.clickable(enabled = !busy) { reason = key })
                    }
                }
                OutlinedTextField(
                    value = details,
                    onValueChange = { details = it.take(1200) },
                    label = { Text("شرح مشکل (۱۰ تا ۱۲۰۰ نویسه)") },
                    minLines = 3,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !busy
                )
                if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error)
            }
        },
        confirmButton = {
            Button(enabled = !busy && details.trim().length in 10..1200, onClick = {
                scope.launch {
                    busy = true
                    error = ""
                    try {
                        api.reportListing(session, car.id, reason, details)
                        onClose()
                    } catch (_: Exception) {
                        error = "ثبت گزارش ناموفق بود؛ اتصال یا محدودیت گزارش را بررسی کن."
                    } finally { busy = false }
                }
            }) { Text(if (busy) "در حال ارسال…" else "ارسال گزارش") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = onClose) { Text("انصراف") } }
    )
}

@Composable
private fun ListingsPanel(
    cars: List<Car>,
    loading: Boolean,
    error: String?,
    search: String,
    searching: Boolean,
    session: PelakSession? = null,
    hasMore: Boolean = false,
    moreLoading: Boolean = false,
    moreError: String? = null,
    onLoadMore: () -> Unit = {},
    onSearchChange: (String) -> Unit,
    onOpenSearch: () -> Unit = {},
    onResumeSearch: (() -> Unit)? = null,
    onRefresh: () -> Unit,
    onSelect: (Car) -> Unit,
    onPost: () -> Unit,
    title: String = "جدیدترین آگهی‌های خودرو",
    serverFiltered: Boolean = false,
    onFiltersChanged: (ListingFilters) -> Unit = {},
    searchHistory: List<String> = emptyList(),
    onHistorySelect: (String) -> Unit = {},
    onHistoryClear: () -> Unit = {},
    cachedPreview: Boolean = false,
    favoriteIds: Set<String> = emptySet(),
    favoriteBusy: Boolean = false,
    onFavorite: ((Car) -> Unit)? = null,
    social: NativeSocialState? = null,
    onSocialLogin: () -> Unit = {},
    onComments: (Car) -> Unit = {},
    fullWidth: Boolean = false
) {
    var filterOpen by rememberSaveable { mutableStateOf(false) }
    var brandFilter by rememberSaveable { mutableStateOf("") }
    var cityFilter by rememberSaveable { mutableStateOf("") }
    var minYear by rememberSaveable { mutableStateOf("") }
    var maxYear by rememberSaveable { mutableStateOf("") }
    var minMileage by rememberSaveable { mutableStateOf("") }
    var maxMileage by rememberSaveable { mutableStateOf("") }
    var priceCurrency by rememberSaveable { mutableStateOf("IRR") }
    var minPrice by rememberSaveable { mutableStateOf("") }
    var maxPrice by rememberSaveable { mutableStateOf("") }
    var statusFilter by rememberSaveable { mutableStateOf("همه") }
    var negotiableOnly by rememberSaveable { mutableStateOf(false) }
    var photosOnly by rememberSaveable { mutableStateOf(false) }
    var sortMode by rememberSaveable { mutableStateOf("جدیدترین") }
    var minCc by rememberSaveable { mutableStateOf("") }
    var maxCc by rememberSaveable { mutableStateOf("") }
    var minHp by rememberSaveable { mutableStateOf("") }
    var maxHp by rememberSaveable { mutableStateOf("") }
    var bodyFilter by rememberSaveable { mutableStateOf("") }
    var techFilter by rememberSaveable { mutableStateOf("") }
    var comprehensiveFilter by rememberSaveable { mutableStateOf("") }
    var thirdPartyFilter by rememberSaveable { mutableStateOf("") }
    val specFilters = VehicleSpecFilters(minCc,maxCc,minHp,maxHp,bodyFilter,techFilter,comprehensiveFilter,thirdPartyFilter)
    val requestedFilters = ListingFilters(brandFilter, cityFilter, minYear, maxYear, minMileage, maxMileage,
        minPrice, maxPrice, priceCurrency, statusFilter, negotiableOnly, photosOnly, sortMode, specFilters)
    LaunchedEffect(requestedFilters, serverFiltered) {
        if (serverFiltered) { delay(350); onFiltersChanged(requestedFilters) }
    }
    val filteredCars = remember(cars, serverFiltered, brandFilter, cityFilter, minYear, maxYear,
        minMileage, maxMileage, minPrice, maxPrice, priceCurrency, statusFilter, negotiableOnly, photosOnly, specFilters) {
        if (serverFiltered) cars else cars.filter { car ->
            val searchFields = listOf(car.make, car.model, car.trim, car.title).joinToString(" ")
            val amount = car.price?.toBigDecimalOrNull()
            val priceFilterActive = minPrice.isNotBlank() || maxPrice.isNotBlank()
            val priceInSelectedUnit = if (car.currency == "IRR" && priceCurrency == "IRR")
                amount?.divide(java.math.BigDecimal.TEN) else amount
            (brandFilter.isBlank() || vehicleSearchKey(brandFilter) in vehicleSearchKey(searchFields)) &&
                (cityFilter.isBlank() || listOf(car.city, car.country).joinToString(" ")
                    .contains(cityFilter.trim(), ignoreCase = true)) &&
                (minYear.toIntOrNull()?.let { car.year >= it } ?: true) &&
                (maxYear.toIntOrNull()?.let { car.year <= it } ?: true) &&
                (minMileage.toIntOrNull()?.let { (car.mileageKm ?: Int.MAX_VALUE) >= it } ?: true) &&
                (maxMileage.toIntOrNull()?.let { (car.mileageKm ?: Int.MAX_VALUE) <= it } ?: true) &&
                (!priceFilterActive || car.currency == priceCurrency) &&
                (minPrice.toBigDecimalOrNull()?.let { priceInSelectedUnit != null && priceInSelectedUnit >= it } ?: true) &&
                (maxPrice.toBigDecimalOrNull()?.let { priceInSelectedUnit != null && priceInSelectedUnit <= it } ?: true) &&
                (statusFilter == "همه" || car.vehicleStatus == statusFilter) &&
                (!negotiableOnly || car.priceNegotiable) &&
                (!photosOnly || car.imagePaths.isNotEmpty()) && specFilters.matches(car.condition)
        }
    }
    // Compare prices only within one currency; mixed-currency feeds must not imply an FX rate.
    val sortedCars = remember(filteredCars, sortMode, priceCurrency, serverFiltered) {
        if (serverFiltered) return@remember filteredCars
        val sameCurrency = filteredCars.all { it.currency == priceCurrency }
        when (sortMode) {
            "ارزان‌ترین" -> if (sameCurrency)
                filteredCars.sortedWith(compareBy<Car> {
                    it.price?.toBigDecimalOrNull() ?: java.math.BigDecimal("999999999999999999999")
                }) else filteredCars
            "گران‌ترین" -> if (sameCurrency)
                filteredCars.sortedWith(compareByDescending<Car> {
                    it.price?.toBigDecimalOrNull() ?: java.math.BigDecimal.ZERO
                }) else filteredCars
            "کم‌کارکردترین" -> filteredCars.sortedWith(compareBy<Car> { it.mileageKm ?: Int.MAX_VALUE })
            "جدیدترین مدل" -> filteredCars.sortedWith(compareByDescending<Car> { it.year })
            else -> filteredCars
        }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
        item(key = "listing-controls") { Column(Modifier.fillMaxWidth()) {
        if (!searching && title == "جدیدترین آگهی‌های خودرو") {
            OutlinedButton(onClick = onOpenSearch,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp)) {
                Text("⌕ جست‌وجوی برند، مدل، تیپ یا شهر")
            }
        }
        if (onResumeSearch != null) {
            TextButton(onClick = onResumeSearch) { Text("ادامهٔ آخرین جست‌وجو") }
        }
        if (searching) {
            if (searchHistory.isNotEmpty()) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically) {
                    Text("جست‌وجوهای اخیر", color = Color.Gray, fontSize = 12.sp)
                    TextButton(onClick = onHistoryClear) { Text("پاک‌کردن", fontSize = 12.sp) }
                }
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    searchHistory.forEach { query ->
                        AssistChip(onClick = { onHistorySelect(query) }, label = { Text(query, maxLines = 1) })
                    }
                }
            }
            Box(Modifier.padding(12.dp)) {
                VehicleBrandField(search, "نام برند، مدل، تیپ یا شهر", onSearchChange)
            }
        }
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(title, color = Navy, fontWeight = FontWeight.Bold)
            TextButton(onClick = onRefresh, enabled = !loading) { Text("↻ تازه‌سازی") }
        }
        if (sortMode in listOf("ارزان‌ترین", "گران‌ترین") &&
            filteredCars.any { it.currency != priceCurrency }) {
            Text("برای مرتب‌سازی قیمت، ارز آگهی‌ها باید یکسان باشد. از فیلتر ارز و محدوده قیمت استفاده کن.",
                modifier = Modifier.padding(horizontal = 14.dp), fontSize = 12.sp, color = Color.Gray)
        }
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("جدیدترین", "ارزان‌ترین", "گران‌ترین", "کم‌کارکردترین", "جدیدترین مدل").forEach { option ->
                FilterChip(selected = sortMode == option, onClick = { sortMode = option }, label = { Text(option, fontSize = 12.sp) })
            }
        }
        TextButton(onClick = { filterOpen = !filterOpen }, modifier = Modifier.padding(horizontal = 12.dp)) {
            Text(if (filterOpen) "بستن فیلترها" else "⚙ فیلترهای پیشرفته")
        }
        if (filterOpen) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)) {
                VehicleBrandField(brandFilter, "برند، مدل یا تیپ") { brandFilter = it }
                OutlinedTextField(cityFilter, { cityFilter = it }, label = { Text("شهر یا کشور") },
                    modifier = Modifier.fillMaxWidth(), singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(minYear, { minYear = it.filter(Char::isDigit).take(4) },
                        label = { Text("سال از") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(maxYear, { maxYear = it.filter(Char::isDigit).take(4) },
                        label = { Text("سال تا") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(minMileage, { minMileage = it.filter(Char::isDigit) },
                        label = { Text("کارکرد از (km)") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(maxMileage, { maxMileage = it.filter(Char::isDigit) },
                        label = { Text("کارکرد تا (km)") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                Text("مشخصات فنی و بیمه", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(minCc, { minCc = normalizedSpecNumber(it).filter { c -> c in '0'..'9' }.take(5) },
                        label = { Text("حجم از (cc)") }, modifier = Modifier.weight(1f), singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                    OutlinedTextField(maxCc, { maxCc = normalizedSpecNumber(it).filter { c -> c in '0'..'9' }.take(5) },
                        label = { Text("حجم تا (cc)") }, modifier = Modifier.weight(1f), singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(minHp, { minHp = normalizedSpecNumber(it).filter { c -> c in '0'..'9' || c == '.' }.take(7) },
                        label = { Text("قدرت از (hp)") }, modifier = Modifier.weight(1f), singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                    OutlinedTextField(maxHp, { maxHp = normalizedSpecNumber(it).filter { c -> c in '0'..'9' || c == '.' }.take(7) },
                        label = { Text("قدرت تا (hp)") }, modifier = Modifier.weight(1f), singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                }
                if (!specFilters.valid()) Text("بازه حجم یا قدرت موتور معتبر نیست.", color = MaterialTheme.colorScheme.error, fontSize = 12.sp)
                VehicleConditionPicker("وضعیت بدنه", bodyFilter, mapOf("" to "همه") + BodyConditions) { bodyFilter = it }
                VehicleConditionPicker("وضعیت فنی", techFilter, mapOf("" to "همه") + TechnicalConditions) { techFilter = it }
                VehicleConditionPicker("بیمه بدنه", comprehensiveFilter, mapOf("" to "همه") + InsuranceConditions) { comprehensiveFilter = it }
                VehicleConditionPicker("بیمه شخص ثالث", thirdPartyFilter, mapOf("" to "همه") + InsuranceConditions) { thirdPartyFilter = it }
                Text("ارز قیمت برای فیلتر", fontSize = 12.sp)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    listOf("تومان" to "IRR", "دلار" to "USD", "یورو" to "EUR",
                        "درهم" to "AED", "ریال عمان" to "OMR", "لاری" to "GEL").forEach { (label, code) ->
                        FilterChip(selected = priceCurrency == code, onClick = { priceCurrency = code },
                            label = { Text(label) })
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(minPrice, { minPrice = it.filter(Char::isDigit) },
                        label = { Text(if (priceCurrency == "IRR") "قیمت از (تومان)" else "قیمت از ($priceCurrency)") }, modifier = Modifier.weight(1f), singleLine = true)
                    OutlinedTextField(maxPrice, { maxPrice = it.filter(Char::isDigit) },
                        label = { Text(if (priceCurrency == "IRR") "قیمت تا (تومان)" else "قیمت تا ($priceCurrency)") }, modifier = Modifier.weight(1f), singleLine = true)
                }
                Text("وضعیت خودرو", fontSize = 12.sp)
                Row(Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    listOf("همه" to "همه", "آماده تحویل" to "ready",
                        "خارج از کشور" to "abroad", "در مسیر" to "in_transit",
                        "گمرک" to "customs").forEach { (label, value) ->
                        FilterChip(selected = statusFilter == value,
                            onClick = { statusFilter = value }, label = { Text(label) })
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = negotiableOnly, onCheckedChange = { negotiableOnly = it })
                    Text("فقط قیمت توافقی")
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = photosOnly, onCheckedChange = { photosOnly = it })
                    Text("فقط آگهی‌های عکس‌دار")
                }
                TextButton(onClick = {
                    brandFilter = ""; cityFilter = ""; minYear = ""; maxYear = ""
                    minMileage = ""; maxMileage = ""; minPrice = ""; maxPrice = ""
                    statusFilter = "همه"; priceCurrency = "IRR"; negotiableOnly = false; photosOnly = false
                    minCc = ""; maxCc = ""; minHp = ""; maxHp = ""
                    bodyFilter = ""; techFilter = ""; comprehensiveFilter = ""; thirdPartyFilter = ""
                }) { Text("پاک‌کردن فیلترها") }
                Text(if (serverFiltered) "فیلترها روی همهٔ آگهی‌های منتشرشده اعمال می‌شوند. مرتب‌سازی قیمت در ارز انتخاب‌شده انجام می‌شود." else "فیلترها روی آگهی‌های بارگذاری‌شده اعمال می‌شوند.",
                    color = Color.Gray, fontSize = 11.sp)
            }
        }
        if (!serverFiltered && hasMore && sortMode != "جدیدترین") Text("مرتب‌سازی روی آگهی‌های بارگذاری‌شده انجام می‌شود.", modifier = Modifier.padding(horizontal = 16.dp), color = Color.Gray, fontSize = 11.sp)
        if (loading) {
            LinearProgressIndicator(Modifier.fillMaxWidth())
        }
        if (cachedPreview && sortedCars.isNotEmpty()) {
            Row(Modifier.fillMaxWidth().background(ListingTint).padding(horizontal = 12.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Text(if (error != null) "نسخهٔ ذخیره‌شده؛ برای قیمت و وضعیت فعلی دوباره تلاش کنید."
                    else "آخرین آگهی‌های ذخیره‌شده؛ در انتظار اطلاعات تازه.",
                    color = Navy, fontSize = 12.sp, modifier = Modifier.weight(1f))
                if (error != null) TextButton(onClick = onRefresh) { Text("تلاش مجدد") }
            }
        }
        } }
        if (error != null && (!cachedPreview || sortedCars.isEmpty())) {
            item(key = "listing-error") { EmptyPanel(error, "تلاش مجدد", onRefresh) }
        } else if (loading && sortedCars.isEmpty()) {
            // The lazy feed owns vertical scrolling, including cold-start placeholders.
            // Never mount another vertical scrolling container inside a lazy item.
            items(3, key = { index -> "listing-loading-$index" }) {
                Column(Modifier.fillMaxWidth().padding(horizontal = 10.dp).clip(RoundedCornerShape(14.dp)).background(Color.White)) {
                    Box(Modifier.fillMaxWidth().aspectRatio(4f / 3f).background(ListingTint))
                    Spacer(Modifier.height(12.dp))
                    Box(Modifier.padding(horizontal = 12.dp).fillMaxWidth(0.65f).height(18.dp).clip(RoundedCornerShape(5.dp)).background(ListingTint))
                    Spacer(Modifier.height(10.dp))
                    Box(Modifier.padding(horizontal = 12.dp).fillMaxWidth(0.4f).height(14.dp).clip(RoundedCornerShape(5.dp)).background(ListingTint))
                    Spacer(Modifier.height(14.dp))
                }
            }
        } else if (!loading && sortedCars.isEmpty()) {
            item(key = "listing-empty") { EmptyPanel(
                if (searching && search.isNotBlank())
                    "آگهی مطابق جست‌وجو پیدا نشد."
                else "فعلاً آگهی منتشرشده‌ای وجود ندارد.",
                "ثبت آگهی",
                onPost
            ) }
        } else {

                items(sortedCars.distinctBy { it.id }, key = { it.id }) { car ->
                    Box(Modifier.padding(horizontal = 10.dp)) {
                    if (fullWidth) NativeFeedCard(car, session, cachedPreview, car.id in favoriteIds, favoriteBusy,
                        onFavorite?.let { action -> { action(car) } }, social, onSocialLogin, { onComments(car) }, { onSelect(car) })
                    else CarRow(car = car, session = session, cachedPreview = cachedPreview, saved = car.id in favoriteIds,
                        favoriteBusy = favoriteBusy, ownerList = title == "آگهی‌های من", onFavorite = onFavorite?.let { action -> { action(car) } }, onClick = { onSelect(car) })
                    }
                }
                if (hasMore) item(key = "listing-more") {
                    if (moreError != null) Text(moreError, color = MaterialTheme.colorScheme.error, fontSize = 12.sp)
                    Button(onClick = onLoadMore, enabled = !moreLoading,
                        modifier = Modifier.fillMaxWidth()) {
                        Text(if (moreLoading) "در حال دریافت…" else "نمایش آگهی‌های بیشتر")
                    }
                }
        }
    }
}

internal fun listingPublishedDate(raw: String?): java.util.Date? {
    if (raw.isNullOrBlank()) return null
    return runCatching { java.util.Date.from(java.time.OffsetDateTime.parse(raw).toInstant()) }.getOrNull()
}

internal fun listingPublicationLabel(car: Car): String? {
    if (car.listingStatus != "published") return null
    val date = listingPublishedDate(car.publishedAt) ?: return null
    val format = android.icu.text.SimpleDateFormat("d MMMM y، HH:mm", android.icu.util.ULocale("fa_IR@calendar=persian"))
    format.timeZone = android.icu.util.TimeZone.getTimeZone("Asia/Tehran")
    return "انتشار: " + format.format(date)
}

@Composable
internal fun CarRow(car: Car, session: PelakSession?, cachedPreview: Boolean = false, saved: Boolean = false,
    favoriteBusy: Boolean = false, ownerList: Boolean = false, onFavorite: (() -> Unit)? = null, onClick: () -> Unit) {
    val context = LocalContext.current
    val photoCount = car.imagePaths.size
    Card(
        modifier = Modifier.fillMaxWidth().then(if (cachedPreview) Modifier else Modifier.clickable(onClick = onClick)),
        shape = RoundedCornerShape(15.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, ListingLine)
    ) {
        Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            if (photoCount > 0) {
                val pager = rememberPagerState(pageCount = { photoCount })
                Box(Modifier.size(124.dp).clip(RoundedCornerShape(12.dp)).background(Pale)) {
                    HorizontalPager(state = pager, modifier = Modifier.fillMaxSize(), beyondViewportPageCount = 0) { page ->
                        CarPhoto(car.imagePaths.getOrNull(page), car.title,
                            session?.takeIf { !cachedPreview && it.userId == car.userId }?.accessToken,
                            Modifier.fillMaxSize().then(if (cachedPreview) Modifier else Modifier.clickable(onClick = onClick)),
                            contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                            thumbnail = true, cacheOnly = cachedPreview)
                    }
                    ListingPhotoCount(pager.currentPage, photoCount,
                        Modifier.align(Alignment.BottomEnd).padding(5.dp))
                }
            } else {
                CarPhoto(null, car.title, null, Modifier.size(124.dp))
            }
            Spacer(Modifier.width(11.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(car.title, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis, color = Ink, fontSize = 15.sp)
                val details = listOf(car.make, car.model, car.trim).filter(::listingHasValue)
                    .joinToString(" · ")
                if (details.isNotBlank()) Text(details, color = Ink, fontSize = 12.sp, maxLines = 2)
                val location = listOf(car.country, car.city).filter(::listingHasValue).joinToString("، ")
                val meta = listOfNotNull(car.year.takeIf { it in 1950..2100 }?.let { "سال ${listingModelYearLabel(it, car.make)}" }, location.takeIf { it.isNotBlank() }).joinToString(" • ")
                if (meta.isNotBlank()) Text(meta, color = ListingMuted, fontSize = 12.sp, maxLines = 2)
                if ((car.priceNegotiable || listingHasValue(car.price)) && listingHasValue(car.priceLabel())) Text(listingDisplayNumber(car.priceLabel()), color = Navy, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                car.mileageKm?.let {
                    Text("کارکرد " + listingMileageLabel(it), color = ListingMuted, fontSize = 12.sp)
                }
                val status = when (car.vehicleStatus) {
                    "abroad" -> "خارج از کشور"
                    "in_transit" -> "در مسیر"
                    "customs" -> "گمرک"
                    "ready" -> "آماده تحویل"
                    else -> ""
                }
                if (status.isNotBlank()) Text(status, color = Navy, fontSize = 11.sp, modifier = Modifier.background(ListingTint, RoundedCornerShape(6.dp)).padding(horizontal = 7.dp, vertical = 4.dp))
                listingPublicationLabel(car)?.let { label ->
                    Text(label, color = ListingMuted, fontSize = 11.sp, lineHeight = 17.sp)
                }
                if (car.listingStatus != "published")
                    Text(ownerListingStatusLabel(car.listingStatus, car.review?.state, car.submitted), color = Navy, fontSize = 12.sp, fontWeight = FontWeight.Medium)

            }
        }
        if (ownerList && !cachedPreview) {
            TextButton(onClick = onClick, modifier = Modifier.padding(horizontal = 12.dp)) { Text("مشاهده جزئیات") }
        }
        if (car.listingStatus == "published" && !cachedPreview) {
            HorizontalDivider(color = ListingLine)
            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = {
                        val details = listOf(car.make, car.model, car.trim).filter(::listingHasValue).joinToString(" ")
                        val message = listOf(car.title, details, "سال ساخت: ${listingModelYearLabel(car.year, car.make)}",
                            car.mileageKm?.let { "کارکرد: " + listingMileageLabel(it) }.orEmpty(),
                            "قیمت: ${car.priceLabel()}", "موقعیت: ${car.city}، ${car.country}",
                            "شناسه آگهی: ${car.id}", "https://pelakauto.ir/?listing=${Uri.encode(car.id)}&src=share")
                            .filter { it.isNotBlank() }.joinToString("\n")
                        try {
                            context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_TEXT, message)
                            }, "اشتراک‌گذاری آگهی"))
                        } catch (_: ActivityNotFoundException) {
                            Toast.makeText(context, "برنامه اشتراک‌گذاری پیدا نشد.", Toast.LENGTH_SHORT).show()
                        }
                    }, contentPadding = PaddingValues(0.dp)) { Text("↗ اشتراک‌گذاری", fontSize = 12.sp) }
                if (!ownerList && onFavorite != null) TextButton(onClick = onFavorite, enabled = !favoriteBusy) {
                    Text(if (saved) "★ نشان‌شده" else "☆ نشان", color = Navy, fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
private fun EmptyPanel(message: String, action: String, onAction: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().padding(30.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("🚘", fontSize = 44.sp)
        Text(message, color = Color.Gray)
        Button(onClick = onAction) { Text(action) }
    }
}

@Composable
private fun LoginRequired(onGoToLogin: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(22.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text("برای ادامه وارد حساب پلاک شو", fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(15.dp))
        Button(onClick = onGoToLogin) { Text("ورود یا ساخت حساب") }
    }
}

@Composable
private fun AccountPanel(
    api: PelakApi,
    session: PelakSession?,
    sessionRecovery: PelakSessionRecovery,
    onLogin: (PelakSession) -> Unit,
    onLogout: () -> Unit,
    onNavigate: (Int) -> Unit,
    supportMessage: String? = null,
    onListing: (Car) -> Unit = {}
) {
    if (session != null) {
        PelakAccountMenu(api, session, sessionRecovery, onNavigate, onLogout, supportMessage, onListing)
    } else {
        PelakAuthPanel(api, onLogin)
    }
}

private val IranianVehicleBrands = setOf(
    "ایران خودرو", "سایپا", "پارس خودرو", "بهمن موتور", "کرمان موتور", "آرین پارس موتور"
)
private const val FirstGregorianModelYear = 1950
private const val OlderModelYearCutoff = 1970
private const val ModelYearCalendarOffset = 621
private val IranianListingBrandAliases = setOf("iran khodro", "ikco", "saipa", "pars khodro", "bahman motor", "kerman motor", "arian pars motor")

internal fun isIranianListingBrand(make: String): Boolean =
    make.trim().replace('‌', ' ').replace('ي', 'ی').replace('ك', 'ک').lowercase(java.util.Locale.ROOT)
        .replace(Regex("\\s+"), " ").let { it in IranianVehicleBrands || it in IranianListingBrandAliases }

internal fun listingModelYearLabel(year: Int, make: String): String =
    if (year in FirstGregorianModelYear..2100 && isIranianListingBrand(make))
        (year - ModelYearCalendarOffset).toString().map { "۰۱۲۳۴۵۶۷۸۹"[it - '0'] }.joinToString("")
    else year.toString()

@Composable
private fun ListingYearPicker(selected: Int?, make: String, onSelect: (Int) -> Unit) {
    val solar = isIranianListingBrand(make)
    var open by rememberSaveable { mutableStateOf(false) }
    var older by rememberSaveable { mutableStateOf(false) }
    // Match the website's model-year convention and keep the stored year Gregorian.
    fun label(year: Int): String = listingModelYearLabel(year, make)

    val fieldLabel = if (solar) "سال ساخت شمسی" else "سال ساخت میلادی"
    OutlinedButton(
        onClick = { older = false; open = true },
        modifier = Modifier.fillMaxWidth()
    ) {
        Text(selected?.let { "$fieldLabel: ${label(it)}" } ?: fieldLabel)
    }
    if (open) AlertDialog(
        onDismissRequest = { open = false },
        title = { Text(if (older) "سال دقیق خودرو" else "انتخاب سال ساخت") },
        text = {
            Column {
                key(solar, older) {
                    val years = if (older) (OlderModelYearCutoff - 1) downTo FirstGregorianModelYear
                        else 2027 downTo OlderModelYearCutoff
                    LazyColumn(Modifier.fillMaxWidth().heightIn(max = 320.dp)) {
                        items(years.toList(), key = { it }) { year ->
                            TextButton(
                                onClick = { onSelect(year); open = false },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(label(year), fontWeight = if (year == selected) FontWeight.Bold else FontWeight.Normal)
                            }
                        }
                        if (!older) item {
                            TextButton(onClick = { older = true }, modifier = Modifier.fillMaxWidth()) {
                                Text("پایین‌تر از ${label(OlderModelYearCutoff)}")
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            if (older) TextButton(onClick = { older = false }) { Text("مرحله قبل") }
        },
        dismissButton = { TextButton(onClick = { open = false }) { Text("انصراف") } }
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DraftPanel(api: PelakApi, session: PelakSession, editing: Car?, onSaved: () -> Unit) {
    val formScroll = androidx.compose.foundation.lazy.rememberLazyListState()
    val context = LocalContext.current
    val focusManager = LocalFocusManager.current
    val scope = rememberCoroutineScope()
    var title by rememberSaveable(editing?.id) { mutableStateOf(editing?.title.orEmpty()) }
    var make by rememberSaveable(editing?.id) { mutableStateOf(editing?.make.orEmpty()) }
    var model by rememberSaveable(editing?.id) { mutableStateOf(editing?.model.orEmpty()) }
    var trim by rememberSaveable(editing?.id) { mutableStateOf(editing?.trim.orEmpty()) }
    var mileage by rememberSaveable(editing?.id) { mutableStateOf(editing?.mileageKm?.toString().orEmpty()) }
    var engineCc by rememberSaveable(editing?.id) { mutableStateOf(editing?.condition?.engineCc?.toString().orEmpty()) }
    var powerHp by rememberSaveable(editing?.id) { mutableStateOf(editing?.condition?.powerHp.orEmpty()) }
    var bodyCondition by rememberSaveable(editing?.id) { mutableStateOf(editing?.condition?.body.orEmpty()) }
    var technicalCondition by rememberSaveable(editing?.id) { mutableStateOf(editing?.condition?.technical.orEmpty()) }
    var comprehensive by rememberSaveable(editing?.id) { mutableStateOf(editing?.condition?.comprehensive.orEmpty()) }
    var thirdParty by rememberSaveable(editing?.id) { mutableStateOf(editing?.condition?.thirdParty.orEmpty()) }
    val condition = VehicleCondition(engineCc.toIntOrNull(), powerHp.takeIf { it.isNotBlank() }, bodyCondition.takeIf { it.isNotBlank() }, technicalCondition.takeIf { it.isNotBlank() }, comprehensive.takeIf { it.isNotBlank() }, thirdParty.takeIf { it.isNotBlank() })
    var vehicleStatus by rememberSaveable(editing?.id) { mutableStateOf(editing?.vehicleStatus ?: "ready") }
    var description by rememberSaveable(editing?.id) { mutableStateOf(editing?.description.orEmpty()) }
    var year by rememberSaveable(editing?.id) { mutableStateOf(editing?.year?.toString().orEmpty()) }
    var city by rememberSaveable(editing?.id) { mutableStateOf(editing?.city.orEmpty()) }
    var country by rememberSaveable(editing?.id) { mutableStateOf(editing?.country ?: "ایران") }
    var consentedPhone by remember(editing?.id, session.userId) { mutableStateOf<String?>(null) }
    var verifiedPhone by remember(session.userId, session.accessToken) { mutableStateOf<String?>(null) }
    var phoneStatus by remember(session.userId, session.accessToken) { mutableStateOf("loading") }
    val contactConsent = verifiedPhone != null && verifiedPhone == consentedPhone
    var phoneStatusRetry by remember(session.userId) { mutableIntStateOf(0) }
    LaunchedEffect(session.userId, session.accessToken, phoneStatusRetry) {
        phoneStatus = "loading"
        try {
            verifiedPhone = api.verifiedListingPhone(session)
            phoneStatus = "ready"
        } catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
        catch (_: Exception) { verifiedPhone = null; phoneStatus = "error" }
    }
    var price by rememberSaveable(editing?.id) {
        mutableStateOf(
            if (editing?.currency == "IRR" && editing.price != null)
                runCatching { BigDecimal(editing.price).divide(BigDecimal.TEN).toPlainString() }.getOrDefault("")
            else ""
        )
    }
    var negotiable by rememberSaveable(editing?.id) { mutableStateOf(editing?.priceNegotiable ?: false) }
    val photoCheckpoint = remember(context, session.userId) { DraftPhotoCheckpoint(context, session.userId) }
    val restoredPhotos = remember(editing?.id, session.userId) {
        editing?.id?.let { photoCheckpoint.restore(it, editing.imagePaths) }
    }
    var photos by rememberSaveable(editing?.id, stateSaver = DraftPhotoListSaver) {
        mutableStateOf(restoredPhotos ?: editing?.imagePaths.orEmpty().map { DraftPhoto(path = it) })
    }
    var photoErrors by remember(editing?.id) { mutableStateOf<Map<String, String>>(emptyMap()) }
    var draftId by rememberSaveable(editing?.id) { mutableStateOf(editing?.id) }
    var step by rememberSaveable(editing?.id) { mutableIntStateOf(0) }
    var working by remember { mutableStateOf(false) }
    var info by remember { mutableStateOf(if (restoredPhotos != null) "صف عکس‌های ذخیره‌شده روی این گوشی بازیابی شد؛ برای ادامه، ذخیره را بزن." else "") }
    var uploadProgress by remember { mutableStateOf("") }
    var processedPhotos by remember { mutableIntStateOf(0) }
    var totalUploadPhotos by remember { mutableIntStateOf(0) }
    // Start uploading as soon as the user selects photos. The objects remain private
    // and are attached to a valid draft only by the existing final-save transaction.
    var earlyJob by remember { mutableStateOf<kotlinx.coroutines.Job?>(null) }
    var earlyActive by remember { mutableStateOf<Set<String>>(emptySet()) }
    var earlyAttempted by remember { mutableStateOf<Set<String>>(emptySet()) }
    var earlyPaths by remember { mutableStateOf<Set<String>>(emptySet()) }
    fun beginEarlyUploads() {
        if (working || earlyJob?.isActive == true) return
        earlyJob = scope.launch {
            try {
                runDraftPhotoWorkers(claimNext = {
                    if (working) null else photos.firstOrNull {
                        it.path == null && it.uri != null && it.id !in earlyAttempted
                    }?.also { photo ->
                        earlyAttempted = earlyAttempted + photo.id
                        earlyActive = earlyActive + photo.id
                    }
                }) { photo ->
                    try {
                        val path = api.uploadPhoto(session, context.contentResolver, photo.uri!!, photo.id, photo.rotation)
                        earlyPaths = earlyPaths + path
                        if (photos.any { it.id == photo.id }) {
                            photos = photos.map { if (it.id == photo.id) it.copy(path = path) else it }
                            photoErrors = photoErrors - photo.id
                        } else {
                            try { api.removeUnattachedPhoto(session, path); earlyPaths = earlyPaths - path }
                            catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                            catch (_: Exception) { /* Unreferenced object; retention cleanup required. */ }
                        }
                    } catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                    catch (_: Exception) {
                        if (photos.any { it.id == photo.id }) photoErrors = photoErrors + (photo.id to "ارسال ناموفق")
                    } finally { earlyActive = earlyActive - photo.id }
                }
            } finally { earlyActive = emptySet() }
        }
    }
    LaunchedEffect(Unit) { beginEarlyUploads() }
    fun saveListing(send: Boolean) {
        if (working) return
        val reviewAction = listingFormReviewAction(editing?.listingStatus, editing?.review?.state,
            editing?.submitted ?: false, revisionDeadlineMillis(editing?.review?.deleteAfter), System.currentTimeMillis())
                    val y = year.toIntOrNull()
                    val p = price.toBigDecimalOrNull()
                    if (send && reviewAction == null) {
                        info = "این آگهی در وضعیت قابل ارسال نیست."
                    } else if (send && (verifiedPhone == null || !contactConsent)) {
                        info = "برای ارسال، شمارهٔ حساب را تأیید و با نمایش عمومی آن موافقت کن."
                    } else if (send && photos.isEmpty()) {
                        info = "برای ارسال آگهی دست‌کم یک عکس خودرو اضافه کن."
                    } else if (!validVehicleNumbers(engineCc, powerHp)) {
                        info = "حجم و قدرت موتور را بررسی کن."; step = 1
                    } else if (!negotiable && listingPriceExceedsStorage(p)) {
                        info = ListingPriceLimitMessage
                    } else if (title.isBlank() || make.isBlank() || model.isBlank() ||
                        y == null || y !in 1950..2100 || country.isBlank() || city.isBlank() ||
                        (mileage.isNotBlank() && mileage.toIntOrNull() == null) || (!negotiable && (p == null || p <= BigDecimal.ZERO))) {
                        info = "عنوان، برند، مدل، سال، کارکرد، کشور، شهر و قیمت را درست وارد کن."
                    } else {
                        focusManager.clearFocus()
                        working = true
                        info = ""
                        uploadProgress = "در حال ذخیره اطلاعات آگهی…"
                        scope.launch {
                            try {
                                // Never start a second upload for a photo already in flight.
                                earlyJob?.join()
                                val rials = if (negotiable) null else
                                    p!!.multiply(BigDecimal.TEN).toPlainString()
                                val savedId = draftId
                                var lastKnownAttached = emptyList<String>()
                                val id = if (savedId == null) {
                                    api.createDraft(session, title, make, model, y, rials, country, city, consentedPhone?.takeIf { contactConsent }, trim, mileage.toIntOrNull(), description, vehicleStatus, condition)
                                        .also { draftId = it }
                                } else {
                                    lastKnownAttached = api.updateDraft(session, savedId, title, make, model, y, rials,
                                        country, city, consentedPhone?.takeIf { contactConsent }, trim, mileage.toIntOrNull(), description, vehicleStatus, condition)
                                    savedId
                                }
                                photoErrors = emptyMap()
                                val pending = photos.filter { it.path == null }
                                processedPhotos = 0
                                totalUploadPhotos = pending.size
                                var attachedPaths: List<String>? = lastKnownAttached
                                var uncertainAttachments = emptyList<List<String>>()
                                // Persist the chosen order and IDs before sending any photo.
                                photoCheckpoint.save(id, photos, lastKnownAttached)
                                // Upload sequentially on weak mobile connections, then attach in groups of four.
                                // A successful storage upload is retained locally even when the listing PATCH fails.
                                for (group in pending.chunked(4)) {
                                    for (photo in group) {
                                        uploadProgress = "در حال ارسال عکس ${processedPhotos + 1} از ${pending.size}…"
                                        try {
                                            val path = api.uploadPhoto(session, context.contentResolver,
                                                photo.uri ?: error("فایل عکس در دسترس نیست"), photo.id, photo.rotation)
                                            photos = photos.map { if (it.id == photo.id) it.copy(path = path) else it }
                                            photoCheckpoint.save(id, photos, lastKnownAttached, uncertainAttachments)
                                        } catch (cancel: kotlinx.coroutines.CancellationException) {
                                            throw cancel
                                        } catch (failure: Exception) {
                                            photoErrors = photoErrors + (photo.id to
                                                (failure.message?.takeIf { it.startsWith("ارسال ناموفق:") || it.startsWith("HTTP ") || it == "آماده‌سازی عکس ناموفق" }
                                                    ?: "ارسال عکس ناموفق") + "؛ دوباره تلاش کن")
                                        }
                                        processedPhotos++
                                    }
                                    val paths = photos.mapNotNull { it.attachmentPath() }
                                    if (paths != attachedPaths) {
                                        uploadProgress = "در حال اتصال ${paths.size} عکس به آگهی…"
                                        try {
                                            uncertainAttachments = (uncertainAttachments + listOf(paths)).distinct().takeLast(3)
                                            photoCheckpoint.save(id, photos, lastKnownAttached, uncertainAttachments)
                                            api.attachPhotos(session, id, paths)
                                            attachedPaths = paths
                                            lastKnownAttached = paths
                                            uncertainAttachments = emptyList()
                                            photoCheckpoint.save(id, photos, lastKnownAttached)
                                        } catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                                        catch (_: Exception) { /* Retry the exact same paths at final reconciliation. */ }
                                    }
                                }
                                val paths = photos.mapNotNull { it.attachmentPath() }
                                if (paths != attachedPaths) {
                                    uploadProgress = "در حال ثبت نهایی ${paths.size} عکس…"
                                    uncertainAttachments = (uncertainAttachments + listOf(paths)).distinct().takeLast(3)
                                    photoCheckpoint.save(id, photos, lastKnownAttached, uncertainAttachments)
                                    api.attachPhotos(session, id, paths)
                                    lastKnownAttached = paths
                                    photoCheckpoint.save(id, photos, lastKnownAttached)
                                }
                                val missing = photos.count { it.path == null }
                                if (missing == 0) {
                                    photoCheckpoint.clear(id)
                                    if (send) {
                                        uploadProgress = "در حال ارسال آگهی برای بررسی…"
                                        try {
                                            when (reviewAction) {
                                                "submit" -> api.submitDraft(session, id)
                                                "resubmit" -> api.resubmitMyListing(session, id)
                                                else -> error("Invalid review action")
                                            }
                                        } catch (cancel: kotlinx.coroutines.CancellationException) {
                                            throw cancel
                                        } catch (_: Exception) {
                                            // A response may be lost after the server commits the request.
                                            // Re-read the owner state before claiming failure or allowing retry.
                                            val actual = try { api.mine(session).firstOrNull { it.id == id } }
                                                catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                                                catch (_: Exception) { null }
                                            val confirmed = actual != null && (actual.listingStatus == "published" ||
                                                actual.review?.state == "resubmitted" ||
                                                (actual.review == null && actual.submitted))
                                            if (!confirmed) {
                                                info = "پیش‌نویس و عکس‌ها ذخیره شدند، اما ارسال برای بررسی تأیید نشد. وضعیت را در آگهی‌های من بررسی کن."
                                                return@launch
                                            }
                                        }
                                        Toast.makeText(context, "آگهی برای بررسی مدیر ارسال شد.", Toast.LENGTH_LONG).show()
                                    } else {
                                        Toast.makeText(context, "پیش‌نویس ذخیره شد.", Toast.LENGTH_SHORT).show()
                                    }
                                    onSaved()
                                }
                                else info = "پیش‌نویس ذخیره شد؛ ${paths.size} از ${photos.size} عکس متصل است. $missing عکس ناموفق؛ دوباره ذخیره را بزن."

                            } catch (cancel: kotlinx.coroutines.CancellationException) {
                                throw cancel
                            } catch (_: Exception) {
                                val pendingPhotos = photos.count { it.path == null }
                                info = if (draftId == null) {
                                    "ثبت پیش‌نویس انجام نشد؛ اتصال اینترنت و اطلاعات آگهی را بررسی کن و دوباره تلاش کن."
                                } else if (pendingPhotos > 0) {
                                    "پیش‌نویس با شناسه ${draftId} ذخیره شده، اما ${pendingPhotos} عکس هنوز متصل نشده است. دوباره ذخیره را بزن؛ عکس‌های قبلی تکراری بارگذاری نمی‌شوند."
                                } else {
                                    "ذخیره آگهی کامل نشد؛ پیش‌نویس موجود است. دوباره تلاش کن."
                                }
                            } finally { working = false; uploadProgress = "" }
                        }
                    }
    }
    LaunchedEffect(step) { formScroll.scrollToItem(0) }
    LazyColumn(
        state = formScroll,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(if (editing == null) "ثبت آگهی خودرو" else "ویرایش آگهی",
                fontSize = 21.sp, fontWeight = FontWeight.Bold, color = Navy)
        }
        item {
            Text("مرحله \u2066${step + 1}\u2069 از \u20663\u2069", fontWeight = FontWeight.Bold, color = Navy)
            LinearProgressIndicator(progress = { (step + 1) / 3f }, modifier = Modifier.fillMaxWidth())
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                listOf("عکس خودرو", "مشخصات", "قیمت و ثبت").forEachIndexed { index, label ->
                    Text(label, fontSize = 11.sp,
                        color = if (index == step) Navy else Color.Gray)
                }
            }
        }
        if (step == 0) item {
            DraftPhotoEditor(photos, photoErrors, session.accessToken, !working, earlyActive, onRetry = { id ->
                val failed = photos.firstOrNull { it.id == id }
                if (failed != null && canRetryDraftPhoto(!working, failed.uri != null, failed.path != null,
                        id in earlyActive, id in photoErrors)) {
                    photoErrors = photoErrors - id
                    earlyAttempted = earlyAttempted - id
                    beginEarlyUploads()
                }
            }) { updated ->
                val removed = photos.filter { old -> updated.none { it.id == old.id } }.mapNotNull { it.path }.filter { it in earlyPaths }
                photos = updated
                photoErrors = photoErrors.filterKeys { id -> updated.any { photo -> photo.id == id } }
                if (removed.isNotEmpty() && !working) scope.launch {
                    for (path in removed) {
                        try { api.removeUnattachedPhoto(session, path); earlyPaths = earlyPaths - path }
                        catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
                        catch (_: Exception) { /* Retention cleanup required. */ }
                    }
                }
                beginEarlyUploads()
            }
        }
        if (step == 0) item { ListingGuideText(R.string.listing_guide_photos) }
        if (step == 0 && photos.isNotEmpty() && !working) item {
            Text("عکس‌های ارسال‌شده: ${photos.count { it.path != null }} از ${photos.size}", fontSize = 12.sp, color = Navy)
            if (earlyActive.isNotEmpty()) LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        }
        if (step == 1) {
        item { NativeField("عنوان آگهی", title) { title = it } }
        item { VehicleBrandField(make, "برند خودرو") { if (it != make) { model = ""; trim = "" }; make = it } }
        item { VehicleDetailField(model, make, null, "مدل خودرو") { if (it != model) trim = ""; model = it } }
        item { VehicleDetailField(trim, make, model, "تیپ خودرو") { trim = it } }
        item { NativeField("کارکرد (کیلومتر)", mileage, KeyboardType.Number) { mileage = it.filter(Char::isDigit) } }
        item {
            ListingGuide(R.string.listing_guide_year) { ListingYearPicker(year.toIntOrNull(), make) { year = it.toString() } }
        }
        item { NativeField("حجم موتور (سی‌سی)", engineCc, KeyboardType.Number) { engineCc = normalizedSpecNumber(it).filter { c -> c in '0'..'9' }.take(5) }
            ListingHelp("راهنمای حجم موتور", "برای خودروی برقی یا در صورت نامشخص بودن، فیلد را خالی بگذار.") }
        item { NativeField("قدرت موتور (اسب بخار)", powerHp, KeyboardType.Decimal) { powerHp = normalizedSpecNumber(it).filter { c -> c in '0'..'9' || c == '.' }.take(7) } }
        item { Text("وضعیت خودرو و بیمه", color = Navy, fontWeight = FontWeight.Bold) }
        item { VehicleConditionPicker("وضعیت بدنه", bodyCondition, BodyConditions) { bodyCondition = it } }
        item { VehicleConditionPicker("وضعیت فنی", technicalCondition, TechnicalConditions) { technicalCondition = it } }
        item { VehicleConditionPicker("بیمه بدنه", comprehensive, InsuranceConditions) { comprehensive = it } }
        item { VehicleConditionPicker("بیمه شخص ثالث", thirdParty, InsuranceConditions) { thirdParty = it } }
        }
        if (step == 2) {
        item {
            NativeField("کشور", country) { country = it }
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                ListingPhone.preferredCountries.forEach { option ->
                    FilterChip(selected = country == option, onClick = { country = option }, label = { Text(option) })
                }
            }
        }
        item { NativeField("شهر", city) { city = it } }
        item {
            Text("وضعیت خودرو", color = Navy)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                listOf("آماده تحویل" to "ready", "خارج از کشور" to "abroad",
                    "در مسیر" to "in_transit", "گمرک" to "customs").forEach { (label, code) ->
                    FilterChip(selected = vehicleStatus == code, onClick = { vehicleStatus = code },
                        label = { Text(label) })
                }
            }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Switch(checked = negotiable, onCheckedChange = { negotiable = it })
                Spacer(Modifier.width(8.dp))
                Text("قیمت توافقی")
            }
        }
        if (!negotiable) item {
            ListingGuide(R.string.listing_guide_price) { NativeField("قیمت به تومان", price, KeyboardType.Decimal, ListingPriceGrouping) {
                normalizeListingPrice(it)?.let { normalized -> price = normalized }
            } }
        }
        }
        if (step == 2) {
        item {
            OutlinedTextField(value = description, onValueChange = { description = it.take(4000) },
                label = { Text("توضیحات خودرو") }, modifier = Modifier.fillMaxWidth(),
                minLines = 3, maxLines = 6)
        }

        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (step > 0) OutlinedButton(onClick = { step-- }, enabled = !working) {
                    Text("مرحله قبل")
                }
                if (step < 2) Button(onClick = {
                    val y = year.toIntOrNull()
                    info = when {
                        step == 1 && (title.isBlank() || make.isBlank() || model.isBlank() ||
                            y == null || y !in 1950..2100 || (mileage.isNotBlank() && mileage.toIntOrNull() == null)) ->
                            "عنوان، برند، مدل و سال ساخت معتبر را وارد کن."
                        step == 1 && !validVehicleNumbers(engineCc, powerHp) -> "حجم و قدرت موتور را به صورت عدد معتبر وارد کن."
                        else -> ""
                    }
                    if (info.isBlank()) {
                        focusManager.clearFocus()
                        step++
                    }
                }, enabled = !working) { Text("مرحله بعد") }
            }
        }
        if (step == 2) item {
            val reviewAction = listingFormReviewAction(editing?.listingStatus, editing?.review?.state,
                editing?.submitted ?: false, revisionDeadlineMillis(editing?.review?.deleteAfter), System.currentTimeMillis())
            if (reviewAction != null) {
                if (phoneStatus == "loading") {
                    Text("در حال بررسی شمارهٔ تأییدشدهٔ حساب…", style = MaterialTheme.typography.bodySmall)
                } else if (phoneStatus == "error") {
                    Text("بررسی شمارهٔ حساب انجام نشد.", style = MaterialTheme.typography.bodySmall)
                    TextButton(onClick = { phoneStatusRetry++ }) { Text("بررسی دوبارهٔ شمارهٔ حساب") }
                } else if (verifiedPhone == null) {
                    Text("برای ارسال، شمارهٔ حساب را تأیید کن. پیش‌نویس را می‌توانی ذخیره کنی.",
                        style = MaterialTheme.typography.bodySmall, color = Navy)
                } else {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = contactConsent, onCheckedChange = { consentedPhone = if (it) verifiedPhone else null }, enabled = !working)
                        Text("موافقم شمارهٔ تأییدشدهٔ حسابم (\u2066${verifiedPhone.orEmpty()}\u2069) پس از انتشار عمومی باشد.",
                            style = MaterialTheme.typography.bodySmall)
                    }
                }
                Button(modifier = Modifier.fillMaxWidth(), enabled = !working,
                    onClick = { saveListing(true) }) {
                    Text(if (working) "در حال انجام…" else if (reviewAction == "resubmit")
                        "ارسال مجدد برای بررسی" else "ارسال آگهی برای بررسی")
                }
                if (photos.isEmpty()) Text("برای ارسال حداقل یک عکس لازم است.", color = Color.Gray, fontSize = 12.sp)
            }
            OutlinedButton(modifier = Modifier.fillMaxWidth(), enabled = !working,
                onClick = { saveListing(false) }) { Text("ذخیره پیش‌نویس") }
            if (working && uploadProgress.isNotBlank()) {
                if (totalUploadPhotos > 0) LinearProgressIndicator(progress = { processedPhotos.toFloat() / totalUploadPhotos }, modifier = Modifier.fillMaxWidth())
                else LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                Text(uploadProgress, fontSize = 12.sp, color = Navy)
                Text("پردازش‌شده: $processedPhotos از $totalUploadPhotos | بارگذاری‌شده: ${photos.count { it.path != null }} از ${photos.size}", fontSize = 12.sp, color = Navy)
            }
        }
        item { if (info.isNotBlank()) Text(info, color = Navy) }
        if (step == 2) item {
            ListingHelp("راهنمای ذخیرهٔ آگهی",
                "ذخیرهٔ پیش‌نویس رایگان است. آگهی پس از بررسی مدیر منتشر می‌شود.")
        }
    }
}

@Composable
private fun VehicleConditionPicker(label: String, selected: String, options: Map<String, String>, onSelect: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    OutlinedButton(onClick = { open = true }, modifier = Modifier.fillMaxWidth()) {
        Text("$label: " + (options[selected] ?: "انتخاب کنید"))
    }
    if (open) AlertDialog(onDismissRequest = { open = false }, title = { Text(label) },
        text = { Column { options.forEach { (code, name) ->
            TextButton(onClick = { onSelect(code); open = false }, modifier = Modifier.fillMaxWidth()) { Text(name) }
        } } }, confirmButton = { TextButton(onClick = { open = false }) { Text("بستن") } })
}

// The existing native form is Persian. Keep hints in the same language until app-wide locale selection is wired.
@Composable
private fun ListingGuideText(resId: Int) {
    val context = LocalContext.current
    val resources = remember(context) {
        val configuration = android.content.res.Configuration(context.resources.configuration)
        configuration.setLocale(java.util.Locale.forLanguageTag("fa"))
        context.createConfigurationContext(configuration).resources
    }
    ListingHelp("راهنمای این بخش", resources.getString(resId))
}

@Composable
private fun ListingHelp(label: String, message: String) {
    var expanded by rememberSaveable(message) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth()) {
        IconButton(onClick = { expanded = !expanded },
            modifier = Modifier.semantics { contentDescription = if (expanded) "بستن $label" else label }) {
            Text("ⓘ", color = Navy, fontSize = 21.sp)
        }
        if (expanded) Text(message, color = ListingMuted, fontSize = 12.sp)
    }
}

@Composable
private fun ListingGuide(resId: Int, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        content()
        ListingGuideText(resId)
    }
}

@Composable
private fun NativeField(
    label: String,
    value: String,
    keyboard: KeyboardType = KeyboardType.Text,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    onChange: (String) -> Unit
) {
    OutlinedTextField(
        value = value, onValueChange = onChange,
        label = { Text(label) }, singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = keyboard),
        visualTransformation = visualTransformation,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp)
    )
}

@Composable
internal fun CarPhoto(
    path: String?, title: String, jwt: String?, modifier: Modifier = Modifier,
    contentScale: androidx.compose.ui.layout.ContentScale = androidx.compose.ui.layout.ContentScale.Crop,
    highResolution: Boolean = false,
    thumbnail: Boolean = false,
    cacheOnly: Boolean = false
) {
    val context = LocalContext.current
    val api = remember { PelakApi() }
    val motion = remember(context) { runCatching { pelakIntroMotionAllowed(context) }.getOrDefault(false) }
    var retry by remember(path, jwt, cacheOnly) { mutableIntStateOf(0) }
    var cacheMiss by remember(path, jwt, retry, thumbnail, cacheOnly) { mutableStateOf(false) }
    var failed by remember(path, jwt, retry, cacheOnly) { mutableStateOf(false) }
    var loaded by remember(path, jwt, retry, cacheOnly) { mutableStateOf(false) }
    // Public card thumbnails may be read from Coil's cache before requesting a fresh signed URL.
    // Cached catalogue previews never request a new URL or download an image.
    val probe = path != null && thumbnail && jwt == null && retry == 0 && !cacheMiss
    val url by produceState<String?>(null, path, jwt, retry, probe, cacheOnly) {
        value = null
        if (!probe && !cacheOnly) {
            failed = false
            loaded = false
            value = path?.let { api.signedPhoto(it, jwt, forceRefresh = retry > 0) }
            if (path != null && value == null) failed = true
        }
    }
    val data = if (probe) "https://pelakauto.ir/" else if (cacheOnly) null else url
    val request = remember(data, path, jwt, highResolution, thumbnail, retry, probe, motion) {
        coil.request.ImageRequest.Builder(context).data(data)
            .apply {
                if (highResolution) size(1600)
                else if (thumbnail) size(400)
                if (probe) {
                    networkCachePolicy(coil.request.CachePolicy.DISABLED)
                    memoryCachePolicy(coil.request.CachePolicy.READ_ONLY)
                    diskCachePolicy(coil.request.CachePolicy.READ_ONLY)
                } else if (retry > 0) {
                    memoryCachePolicy(coil.request.CachePolicy.WRITE_ONLY)
                    diskCachePolicy(coil.request.CachePolicy.WRITE_ONLY)
                }
                if (thumbnail && motion && !probe) crossfade(120) else crossfade(false)
            }
            .memoryCacheKey(path?.let { photoCacheKey(it, jwt) + if (thumbnail) ":card400" else if (highResolution) ":full1600" else "" })
            .diskCacheKey(path?.let { photoCacheKey(it, jwt) }).build()
    }
    Box(modifier.background(Pale, RoundedCornerShape(11.dp)), contentAlignment = Alignment.Center) {
        if (data != null) androidx.compose.runtime.key(path, jwt, cacheOnly, probe, retry) {
            AsyncImage(request, title, Modifier.fillMaxSize(), contentScale = contentScale,
                onSuccess = { loaded = true; failed = false },
                onError = {
                    if (probe) { cacheMiss = true; loaded = false }
                    else { failed = true; loaded = false }
                })
        }
        if (path == null || (cacheOnly && cacheMiss)) Text("🚘", fontSize = 27.sp)
        else if (failed && !cacheOnly) TextButton(onClick = { retry++ }) { Text("دریافت دوبارهٔ عکس") }
        else if (!loaded && !thumbnail) CircularProgressIndicator(Modifier.size(24.dp))
        else if (!loaded && thumbnail) Box(Modifier.size(24.dp).clip(RoundedCornerShape(6.dp)).background(ListingLine))
    }
}

@Composable
private fun rememberChatForeground(): Boolean {
    val context = LocalContext.current
    val lifecycle = (context as? androidx.lifecycle.LifecycleOwner)?.lifecycle
    var foreground by remember(lifecycle) {
        mutableStateOf(lifecycle?.currentState?.isAtLeast(androidx.lifecycle.Lifecycle.State.STARTED) ?: true)
    }
    DisposableEffect(lifecycle) {
        val observer = androidx.lifecycle.LifecycleEventObserver { source, _ ->
            foreground = source.lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.STARTED)
        }
        lifecycle?.addObserver(observer)
        onDispose { lifecycle?.removeObserver(observer) }
    }
    return foreground
}

@Composable
private fun ChatInbox(api: PelakApi, session: PelakSession, onThread: (ChatTarget) -> Unit) {
    var messages by remember(session.userId) { mutableStateOf<List<ChatMessage>>(emptyList()) }
    var inboxSearch by rememberSaveable(session.userId) { mutableStateOf("") }
    var busy by remember(session.userId) { mutableStateOf(true) }
    var error by remember(session.userId) { mutableStateOf<String?>(null) }
    var reload by remember(session.userId) { mutableIntStateOf(0) }
    val foreground = rememberChatForeground()
    // Schedule the next read after the previous one completes; no background polling.
    LaunchedEffect(session.userId, session.accessToken, reload, foreground) {
        if (!foreground) return@LaunchedEffect
        var failures = 0
        while (true) {
            if (messages.isEmpty()) busy = true
            try { messages = api.inbox(session); error = null; failures = 0 }
            catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
            catch (_: Exception) { error = "دریافت پیام‌ها ممکن نشد"; failures++ }
            finally { busy = false }
            delay(if (failures > 0) 60000L else 20000L)
        }
    }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("پیام‌های پلاک", color = Navy, fontWeight = FontWeight.Bold, fontSize = 20.sp)
            TextButton(onClick = { reload++ }) { Text("تازه‌سازی") }
        }
        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (error != null) Text(error.orEmpty(), color = Color.Gray)
        OutlinedTextField(
            value = inboxSearch,
            onValueChange = { inboxSearch = it.take(100) },
            label = { Text("جست‌وجو در پیام‌ها یا شناسه آگهی") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp)
        )
        // The API returns newest messages first. Group once to avoid scanning all messages
        // for every conversation during each recomposition.
        val conversations = messages.groupBy { msg ->
            msg.listingId + ":" + if (msg.senderId == session.userId) msg.recipientId else msg.senderId
        }
        val threads = conversations.values.mapNotNull { it.firstOrNull() }
        val term = inboxSearch.trim()
        val visibleThreads = if (term.isEmpty()) threads else threads.filter { msg ->
            val peer = if (msg.senderId == session.userId) msg.recipientId else msg.senderId
            val key = msg.listingId + ":" + peer
            msg.listingId.contains(term, ignoreCase = true) ||
                conversations[key].orEmpty().any { it.body.contains(term, ignoreCase = true) }
        }
        if (!busy && threads.isEmpty()) Text("هنوز گفت‌وگویی نداری.", color = Color.Gray)
        else if (!busy && visibleThreads.isEmpty()) Text("گفت‌وگوی مطابق جست‌وجو پیدا نشد.", color = Color.Gray)
        LazyColumn(verticalArrangement = Arrangement.spacedBy(9.dp)) {
            items(visibleThreads, key = { it.id }) { msg ->
                val peer = if (msg.senderId == session.userId) msg.recipientId else msg.senderId
                Card(
                    modifier = Modifier.fillMaxWidth().clickable {
                        onThread(ChatTarget(msg.listingId, peer, "گفت‌وگوی آگهی"))
                    },
                    colors = CardDefaults.cardColors(containerColor = Color.White)
                ) {
                    Column(Modifier.padding(15.dp)) {
                        Text("گفت‌وگوی آگهی • " + msg.listingId.take(8),
                            color = Navy, fontWeight = FontWeight.Bold)
                        Text(msg.body, maxLines = 2, color = Color.Gray, fontSize = 13.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun ChatDialog(api: PelakApi, session: PelakSession, target: ChatTarget, recovery: PelakSessionRecovery, onClose: () -> Unit) {
    var messages by remember(target.listingId, target.peerId) { mutableStateOf<List<ChatMessage>>(emptyList()) }
    var body by remember(target.listingId, target.peerId) { mutableStateOf("") }
    var working by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var reload by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    val messageScroll = rememberScrollState()
    LaunchedEffect(messages.lastOrNull()?.id) {
        messageScroll.animateScrollTo(messageScroll.maxValue)
    }
    val foreground = rememberChatForeground()
    LaunchedEffect(target.listingId, target.peerId, session.accessToken, reload, foreground) {
        if (!foreground) return@LaunchedEffect
        var failures = 0
        while (true) {
            try { messages = api.thread(session, target.listingId, target.peerId); error = null; failures = 0 }
            catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
            catch (_: Exception) { error = "خواندن پیام‌ها ممکن نشد."; failures++ }
            delay(if (failures > 0) 60000L else 12000L)
        }
    }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(target.title, maxLines = 1, color = Navy) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.fillMaxWidth().heightIn(max = 310.dp).verticalScroll(messageScroll),
                    verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    if (messages.isEmpty()) Text("برای شروع گفت‌وگو پیام بنویس.", color = Color.Gray)
                    messages.forEach { msg ->
                        Text(
                            (if (msg.senderId == session.userId) "من: " else "طرف مقابل: ") + msg.body,
                            color = Ink,
                            modifier = Modifier.fillMaxWidth().background(
                                if (msg.senderId == session.userId) Pale else Color.White,
                                RoundedCornerShape(9.dp)).padding(8.dp),
                            fontSize = 13.sp
                        )
                    }
                }
                OutlinedTextField(body, { body = it.take(1500) },
                    modifier = Modifier.fillMaxWidth(), label = { Text("متن پیام") },
                    maxLines = 4)
                if (error != null) Text(error.orEmpty(), color = Color.Red, fontSize = 12.sp)
            }
        },
        confirmButton = {
            Button(onClick = {
                scope.launch {
                    working = true
                    try {
                        val fresh = recovery.fresh(session.userId)
                        api.sendMessage(fresh, target.listingId, target.peerId, body)
                        body = ""; reload++
                    } catch (_: Exception) { error = "ارسال انجام نشد؛ دسترسی یا اینترنت را بررسی کن." }
                    finally { working = false }
                }
            }, enabled = !working && body.trim().isNotEmpty()) {
                Text(if (working) "در حال ارسال…" else "ارسال پیام")
            }
        },
        dismissButton = {
            TextButton(onClick = { reload++ }) { Text("↻ تازه‌سازی") }
            TextButton(onClick = onClose) { Text("بستن") }
        }
    )
}


