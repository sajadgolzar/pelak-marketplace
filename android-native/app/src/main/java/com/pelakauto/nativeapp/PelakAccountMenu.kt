package com.pelakauto.nativeapp

import androidx.activity.compose.BackHandler
import android.Manifest
import android.os.Build
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

private data class AccountEntry(val title: String, val icon: ImageVector, val action: String)

@Composable
internal fun PelakAccountMenu(
    api: PelakApi,
    session: PelakSession,
    sessionRecovery: PelakSessionRecovery,
    onNavigate: (Int) -> Unit,
    onLogout: () -> Unit,
    supportMessage: String? = null,
    onListing: (Car) -> Unit = {},
    initialShowroom: ShowroomDestination? = null,
    onShowroomHandled: () -> Unit = {}
) {
    val context = LocalContext.current
    val email = session.email
    val pushScope = rememberCoroutineScope()
    var pushStatus by remember(session.userId) { mutableStateOf("وضعیت اتصال دستگاه بررسی نشده است.") }
    var pushBusy by remember { mutableStateOf(false) }
    fun registerDevice() {
        if (pushBusy) return
        pushBusy = true
        pushStatus = "در حال اتصال دستگاه…"
        pushScope.launch {
            try {
                val token = kotlinx.coroutines.withTimeoutOrNull(15000L) {
                    kotlinx.coroutines.suspendCancellableCoroutine<String?> { cont ->
                        PelakPush.token(context) { value -> if (cont.isActive) cont.resumeWith(Result.success(value)) }
                    }
                }
                if (token.isNullOrBlank()) {
                    pushStatus = "دریافت شناسه اعلان ناموفق بود؛ اینترنت و سرویس‌های گوگل را بررسی کن."
                } else if (PelakSessionStore(context).load()?.userId == session.userId) {
                    api.registerPush(session, token)
                    pushStatus = "دستگاه در پلاک ثبت شد؛ دریافت واقعی اعلان هنوز باید آزمایش شود."
                }
            } catch (cancel: kotlinx.coroutines.CancellationException) { throw cancel }
            catch (_: Exception) { pushStatus = "ثبت دستگاه در سرور ناموفق بود؛ دوباره تلاش کن." }
            finally { pushBusy = false }
        }
    }
    var page by remember(session.userId) { mutableStateOf(initialShowroom?.page) }
    LaunchedEffect(initialShowroom) {
        if (initialShowroom != null) {
            page = initialShowroom.page
            onShowroomHandled()
        }
    }
    var dialog by remember { mutableStateOf<String?>(null) }
    var showSettings by remember { mutableStateOf(false) }
    var notificationAllowed by remember {
        mutableStateOf(Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
    }
    val notificationPermission = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted -> notificationAllowed = granted; if (granted) registerDevice() }
    val entries = listOf(
        AccountEntry("اعلان‌های پلاک", Icons.Outlined.Notifications, "notifications"),
        AccountEntry("پروفایل اجتماعی", Icons.Outlined.Person, "social"),
        AccountEntry("آگهی‌های من", Icons.Outlined.ListAlt, "mine"),
        AccountEntry("رادار خودرو (آزمایشی)", Icons.Outlined.Search, "radar"),
        AccountEntry("آمار آگهی‌های من", Icons.Outlined.BarChart, "insights"),
        AccountEntry(ShowroomDestination.REGISTER.label, Icons.Outlined.Storefront, ShowroomDestination.REGISTER.page),
        AccountEntry(ShowroomDestination.MANAGE.label, Icons.Outlined.Storefront, ShowroomDestination.MANAGE.page),
        AccountEntry("نشان‌ها", Icons.Outlined.BookmarkBorder, "favorites"),
        AccountEntry("بازدیدهای اخیر", Icons.Outlined.History, "recent"),
        AccountEntry("اشتراک‌گذاری پلاک", Icons.Outlined.Share, "share"),
        AccountEntry("تنظیمات", Icons.Outlined.Settings, "settings"),
        AccountEntry("امنیت و گزارش تخلف", Icons.Outlined.Security, "safety"),
        AccountEntry("اخبار و اطلاعیه‌های پلاک", Icons.Outlined.Article, "news"),
        AccountEntry("راهنما و پشتیبانی", Icons.Outlined.HelpOutline, "help"),
        AccountEntry("درباره پلاک", Icons.Outlined.Info, "about")
    )
    LaunchedEffect(supportMessage) { if (!supportMessage.isNullOrBlank()) page = "help" }
    val menuState = key(session.userId) { rememberLazyListState() }
    val currentPage = page
    if (currentPage != null) {
        BackHandler { page = null }
        val title = entries.first { it.action == currentPage }.title
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
                IconButton(onClick = { page = null }) { Icon(Icons.Outlined.Close, contentDescription = "بازگشت") }
            }
            HorizontalDivider()
            Box(Modifier.weight(1f)) {
                when (currentPage) {
                    "notifications" -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(if (notificationAllowed) "مجوز اعلان گوشی فعال است."
                            else "مجوز اعلان گوشی غیرفعال است.",
                            style = MaterialTheme.typography.bodySmall)

                        if (!notificationAllowed && Build.VERSION.SDK_INT >= 33) {
                            OutlinedButton(onClick = {
                                notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                            }) { Text("فعال‌کردن اعلان‌ها") }
                            TextButton(onClick = {
                                context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.parse("package:" + context.packageName)))
                            }) { Text("تنظیمات اعلان در گوشی") }
                        } else {
                            OutlinedButton(enabled = !pushBusy, onClick = { registerDevice() }) { Text("بررسی و اتصال دستگاه") }
                        }
                        Text(pushStatus, style = MaterialTheme.typography.bodySmall)
                    }
                    "social" -> NativeSocialProfile(api, session, onListing)
                    ShowroomDestination.REGISTER.page, ShowroomDestination.MANAGE.page -> PelakShowroomPage(api, session,
                        if (currentPage == ShowroomDestination.REGISTER.page) ShowroomDestination.REGISTER else ShowroomDestination.MANAGE,
                        onOtherShowroom = { page = it.page }, onMyListings = { onNavigate(3) })
                    "insights" -> PelakListingInsights(api, session, sessionRecovery)
                    "help" -> PelakSupportPage(api, session, supportMessage)
                    "news" -> PelakNewsPage()
                    "safety" -> Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("برای گزارش یک آگهی، جزئیات آن را باز کن و «گزارش آگهی» را بزن.")
                        Text("پیش از بازدید و بررسی مدارک، پول یا کد تأیید در اختیار فروشنده قرار نده.")
                        OutlinedButton(onClick = { page = null; onNavigate(0) }) { Text("رفتن به آگهی‌ها") }
                        TextButton(onClick = { page = "help" }) { Text("پیام به پشتیبانی") }
                    }
                }
            }
        }
        return
    }
    fun openEntry(action: String) {
        when (action) {
            "mine" -> onNavigate(3)
            "radar" -> onNavigate(8)
            "favorites" -> onNavigate(6)
            "recent" -> onNavigate(7)
            "share" -> {
                val message = "پلاک؛ خودروی بعدی تو، اینجاست.\nhttps://pelakauto.com"
                context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, message)
                }, "اشتراک‌گذاری پلاک"))
            }
            "settings" -> showSettings = true
            "about" -> dialog = action
            else -> page = action
        }
    }
    val sections = listOf(
        "حساب و آگهی‌ها" to listOf("social", "mine", "insights"),
        "نمایشگاه" to listOf(ShowroomDestination.REGISTER.page, ShowroomDestination.MANAGE.page),
        "ذخیره‌ها و جست‌وجو" to listOf("favorites", "recent", "radar"),
        "تنظیمات و پشتیبانی" to listOf("notifications", "settings", "help", "safety", "news", "share", "about")
    )
    val indexed = entries.associateBy { it.action }
    LazyColumn(
        modifier = Modifier.fillMaxSize().testTag("pelak-account-menu"),
        state = menuState,
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item("header") {
            Surface(shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.surfaceVariant) {
                Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Icon(Icons.Outlined.AccountCircle, contentDescription = null, modifier = Modifier.size(36.dp),
                        tint = MaterialTheme.colorScheme.primary)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text("پلاک من", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text(email, style = MaterialTheme.typography.bodySmall, maxLines = 2,
                            overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
        sections.forEach { (title, keys) ->
            item(title) {
                Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text(title, style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(horizontal = 4.dp))
                    OutlinedCard(Modifier.fillMaxWidth()) {
                        keys.forEachIndexed { index, key ->
                            val entry = indexed.getValue(key)
                            if (index != 0) HorizontalDivider(Modifier.padding(horizontal = 12.dp))
                            Row(
                                Modifier.fillMaxWidth().clickable { openEntry(entry.action) }
                                    .heightIn(min = 50.dp).padding(horizontal = 13.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(11.dp)
                            ) {
                                Icon(entry.icon, contentDescription = null, modifier = Modifier.size(22.dp),
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(entry.title, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                                Icon(Icons.Outlined.ChevronLeft, contentDescription = null, modifier = Modifier.size(18.dp),
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
        }
        item("logout") {
            TextButton(onClick = onLogout) { Text("خروج از حساب") }
        }
    }
    if (showSettings) {
        AlertDialog(
            onDismissRequest = { showSettings = false },
            title = { Text("تنظیمات پلاک") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("حساب کاربری", fontWeight = FontWeight.Bold)
                    Text(email, style = MaterialTheme.typography.bodySmall)
                    HorizontalDivider()
                    Text("اعلان‌ها", fontWeight = FontWeight.Bold)
                    Text("مجوز اعلان‌ها از تنظیمات گوشی مدیریت می‌شود.", style = MaterialTheme.typography.bodySmall)
                    OutlinedButton(onClick = {
                        val intent = if (Build.VERSION.SDK_INT >= 26) {
                            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                                .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                        } else {
                            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + context.packageName))
                        }
                        context.startActivity(intent)
                    }) { Text("تنظیمات اعلان‌های گوشی") }
                    HorizontalDivider()
                    Text("زبان", fontWeight = FontWeight.Bold)
                    Text("فارسی · زبان‌های دیگر در دست توسعه", style = MaterialTheme.typography.bodySmall)
                    HorizontalDivider()
                    Text("ظاهر", fontWeight = FontWeight.Bold)
                    Text("حالت تاریک در نسخه‌های بعدی اضافه می‌شود.", style = MaterialTheme.typography.bodySmall)
                    HorizontalDivider()
                    Text("نسخه برنامه: " + BuildConfig.VERSION_NAME, style = MaterialTheme.typography.bodySmall)
                    NativeUpdateChecker()
                }
            },
            confirmButton = { TextButton(onClick = { showSettings = false }) { Text("بستن") } }
        )
    }
    if (dialog != null) {
        AlertDialog(
            onDismissRequest = { dialog = null },
            title = { Text("درباره پلاک") },
            text = { Text("پلاک؛ خودروی بعدی تو، اینجاست.\nنسخهٔ اندروید " + BuildConfig.VERSION_NAME) },
            confirmButton = { TextButton(onClick = { dialog = null }) { Text("بستن") } }
        )
    }
}

@Composable
internal fun AccountQuickActions(onShowroom: (ShowroomDestination) -> Unit, onSupport: (() -> Unit)? = null) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)) {
        ShowroomDestination.entries.forEach { destination ->
            OutlinedButton(onClick = { onShowroom(destination) }, modifier = Modifier.fillMaxWidth()) { Text(destination.label) }
        }
        if (onSupport != null) TextButton(onClick = onSupport, modifier = Modifier.fillMaxWidth()) { Text("پشتیبانی پلاک") }
    }
}
