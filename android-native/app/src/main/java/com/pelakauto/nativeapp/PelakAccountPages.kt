package com.pelakauto.nativeapp

import androidx.compose.foundation.clickable
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.layout.ContentScale
import coil.compose.AsyncImage
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import java.util.UUID

internal data class SupportThread(val id: String, val subject: String, val status: String)
internal data class SupportMessage(val mine: Boolean, val body: String, val attachments: List<String> = emptyList())
internal data class ShowroomProfile(
    val name: String = "", val city: String = "", val phone: String = "",
    val bio: String = "", val status: String = "",
    val avatarPath: String = "", val coverPath: String = ""
)

internal enum class ShowroomImageKind(val prefix: String, val label: String) {
    AVATAR("avatar", "لوگو / عکس پروفایل"), COVER("cover", "عکس کاور نمایشگاه")
}
internal fun checkedShowroomImagePath(owner: String, kind: ShowroomImageKind, path: String): String? {
    if (runCatching { UUID.fromString(owner).toString().equals(owner, ignoreCase = true) }.getOrNull() != true) return null
    if (!path.startsWith("$owner/")) return null
    return path.takeIf { it.substringAfter('/').matches(Regex(kind.prefix + "-[A-Za-z0-9-]{1,90}\\.jpg")) }
}
private data class ShowroomSelection(val uri: Uri, val uploadedPath: String? = null)


@Composable
internal fun PelakSupportPage(api: PelakApi, session: PelakSession, messageId: String? = null) {
    val scope = rememberCoroutineScope()
    var threads by remember { mutableStateOf(emptyList<SupportThread>()) }
    var messages by remember { mutableStateOf(emptyList<SupportMessage>()) }
    var active by remember { mutableStateOf<SupportThread?>(null) }
    var composing by remember { mutableStateOf(false) }
    var pendingThread by remember { mutableStateOf<SupportThread?>(null) }
    var pendingMessageId by remember { mutableStateOf<String?>(null) }
    val context = LocalContext.current
    var screenshot by remember { mutableStateOf<Uri?>(null) }
    var uploadedScreenshot by remember { mutableStateOf<String?>(null) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) { screenshot = uri; uploadedScreenshot = null }
    }
    var subject by remember { mutableStateOf("") }
    var replyEmail by remember(session.userId) { mutableStateOf("") }
    val trimmedEmail = replyEmail.trim()
    val replyEmailOk = trimmedEmail.isBlank() || android.util.Patterns.EMAIL_ADDRESS.matcher(trimmedEmail).matches()
    var body by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf("") }
    var refresh by remember { mutableIntStateOf(0) }

    val linkGate = remember(session.userId, messageId) { NativeSupportLinkGate() }
    var linkRetry by remember(linkGate) { mutableIntStateOf(0) }
    var linkError by remember(linkGate) { mutableStateOf(false) }
    fun dismissNotificationLink() {
        linkGate.dismiss()
        linkError = false
    }
    LaunchedEffect(linkGate, linkRetry) {
        if (messageId.isNullOrBlank() || !linkGate.acceptsResult) return@LaunchedEffect
        linkError = false
        try {
            val linkedThread = api.supportThreadForMessage(session, messageId)
            currentCoroutineContext().ensureActive()
            if (linkGate.acceptsResult && !composing) {
                if (linkedThread == null) linkError = true
                else {
                    if (active?.id != linkedThread.id) messages = emptyList()
                    active = linkedThread
                }
            }
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (_: Exception) {
            if (linkGate.acceptsResult && !composing) linkError = true
        }
    }
    LaunchedEffect(active?.id, refresh) {
        loading = true
        error = ""
        try {
            val thread = active
            if (thread == null) threads = api.supportThreads(session)
            else messages = api.supportMessages(session, thread)
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (_: Exception) {
            error = "دریافت گفتگوها انجام نشد. دوباره تلاش کن."
        } finally {
            loading = false
        }
    }

    LazyColumn(Modifier.fillMaxSize().imePadding(), contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error)
            if (linkError) {
                Text("باز کردن گفتگوی اعلان ممکن نشد.", color = MaterialTheme.colorScheme.error)
                TextButton(enabled = !busy, onClick = { linkRetry++ }) { Text("تلاش مجدد برای باز کردن گفتگو") }
            }
            if (loading || busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (active != null || composing) {
                    TextButton(enabled = !busy, onClick = {
                        dismissNotificationLink()
                        active = null
                        composing = false
                        pendingThread = null
                        pendingMessageId = null
                        screenshot = null
                        uploadedScreenshot = null
                        subject = ""
                        replyEmail = ""
                        body = ""
                        messages = emptyList()
                        refresh++
                    }) { Text("گفتگوهای من") }
                } else {
                    Button(onClick = { dismissNotificationLink(); composing = true }) { Text("پیام تازه") }
                }
                TextButton(enabled = !loading && !busy, onClick = { refresh++ }) { Text("تازه‌سازی") }
            }
        }
        if (active == null && !composing) {
            items(threads, key = { it.id }) { thread ->
                ListItem(headlineContent = { Text(thread.subject) },
                    supportingContent = { Text(if (thread.status == "closed") "بسته‌شده" else if (thread.status == "answered") "پاسخ داده شده" else "باز") },
                    modifier = Modifier.clickable {
                        dismissNotificationLink()
                        messages = emptyList()
                        active = thread
                    })
                HorizontalDivider()
            }
            if (threads.isEmpty() && !loading && error.isEmpty()) item { Text("هنوز گفتگویی نداری.") }
        } else {
            val thread = active
            if (thread != null) {
                item { Text(thread.subject, style = MaterialTheme.typography.titleMedium) }
                items(messages) { message ->
                    ListItem(headlineContent = { Text(if (message.mine) "شما" else "پشتیبانی پلاک") },
                        supportingContent = {
                            Column {
                                Text(message.body)
                                message.attachments.forEach { path ->
                                    var url by remember(path, refresh) { mutableStateOf<String?>(null) }
                                    LaunchedEffect(path, refresh) {
                                        try { url = api.signedSupportScreenshot(session, path) }
                                        catch (cancel: CancellationException) { throw cancel }
                                        catch (_: Exception) { url = null }
                                    }
                                    if (url != null) AsyncImage(model = url, contentDescription = "تصویر پیوست",
                                        modifier = Modifier.fillMaxWidth().height(220.dp), contentScale = ContentScale.Fit)
                                    else Text("تصویر پیوست؛ برای دریافت دوباره تازه‌سازی کن")
                                }
                            }
                        })
                }
            } else item {
                OutlinedTextField(subject, { subject = it.take(120) }, enabled = !busy && pendingThread == null,
                    label = { Text("موضوع") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(replyEmail, { replyEmail = it.take(254) },
                    enabled = !busy && pendingMessageId == null, isError = !replyEmailOk,
                    label = { Text("ایمیل برای پاسخ (اختیاری)") },
                    supportingText = { Text(if (replyEmailOk) "فقط پشتیبانی ایمیلت رو می‌بینه." else "آدرس ایمیل معتبر وارد کن.") },
                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Email),
                    singleLine = true, modifier = Modifier.fillMaxWidth())
            }
            if (thread?.status == "closed") item { Text("این گفتگو بسته شده است.") }
            else item {
                OutlinedTextField(body, { body = it.take(3000) }, enabled = !busy && pendingMessageId == null, label = { Text("پیام") },
                    minLines = 2, modifier = Modifier.fillMaxWidth())
                if (screenshot != null) {
                    AsyncImage(model = screenshot, contentDescription = "پیش‌نمایش اسکرین‌شات",
                        modifier = Modifier.fillMaxWidth().height(180.dp), contentScale = ContentScale.Fit)
                    TextButton(enabled = !busy && pendingMessageId == null, onClick = {
                        screenshot = null; uploadedScreenshot = null
                    }) { Text("حذف تصویر") }
                } else OutlinedButton(enabled = !busy && pendingMessageId == null, onClick = {
                    picker.launch("image/*")
                }) { Text("بارگذاری اسکرین‌شات") }
                Text("تصویر فقط برای شما و پشتیبانی قابل مشاهده است؛ اطلاعات حساس را پیش از ارسال بپوشان.")
                Button(enabled = !busy && (body.isNotBlank() || screenshot != null) && (thread != null || (subject.trim().length >= 3 && replyEmailOk)), onClick = {
                    if (!busy) {
                        busy = true
                        error = ""
                        scope.launch {
                            try {
                                val target = thread ?: pendingThread ?: SupportThread(
                                    UUID.randomUUID().toString(), subject.trim(), "open"
                                ).also { pendingThread = it }
                                if (thread == null) api.createSupportThread(session, target)
                                val messageId = pendingMessageId ?: UUID.randomUUID().toString().also { pendingMessageId = it }
                                val attachment = uploadedScreenshot ?: screenshot?.let { uri ->
                                    api.uploadSupportScreenshot(session, target, messageId, context.contentResolver, uri)
                                        .also { uploadedScreenshot = it }
                                }
                                val report = supportReportText(body, if (thread == null) trimmedEmail else "")
                                api.sendSupportMessage(session, target, messageId, report, attachment)
                                screenshot = null
                                uploadedScreenshot = null
                                body = ""
                                replyEmail = ""
                                pendingMessageId = null
                                pendingThread = null
                                active = target
                                composing = false
                                refresh++
                            } catch (cancel: CancellationException) {
                                throw cancel
                            } catch (_: Exception) {
                                error = "ارسال پیام تأیید نشد. می‌توانی دوباره تلاش کنی."
                            } finally {
                                busy = false
                            }
                        }
                    }
                }) { Text("ارسال پیام") }
            }
        }
    }
}

@Composable
internal fun PelakShowroomPage(api: PelakApi, session: PelakSession, destination: ShowroomDestination,
    onOtherShowroom: (ShowroomDestination) -> Unit, onMyListings: () -> Unit) {
    key(session.userId, destination) {
        val resolver = LocalContext.current.contentResolver
        ShowroomProfileForm(session.userId, loadProfile = { api.myShowroom(session) },
            saveProfile = { api.saveShowroom(session, it) }, destination = destination,
            onOtherShowroom = onOtherShowroom, onMyListings = onMyListings,
            mediaUrl = { kind, path -> api.showroomMediaUrl(session, kind, path) },
            uploadImage = { kind, uri -> api.uploadShowroomImage(session, resolver, uri, kind) },
            attachImages = { avatar, cover -> api.attachShowroomImages(session, avatar, cover) })
    }
}

@Composable
internal fun ShowroomProfileForm(
    sessionKey: String,
    loadProfile: suspend () -> ShowroomProfile?,
    saveProfile: suspend (ShowroomProfile) -> Unit,
    destination: ShowroomDestination = ShowroomDestination.REGISTER,
    onOtherShowroom: (ShowroomDestination) -> Unit = {},
    onMyListings: () -> Unit = {},
    mediaUrl: (ShowroomImageKind, String) -> String? = { _, _ -> null },
    uploadImage: (suspend (ShowroomImageKind, Uri) -> String)? = null,
    attachImages: (suspend (String?, String?) -> Unit)? = null
) {
    val scope = rememberCoroutineScope()
    var profile by remember(sessionKey) { mutableStateOf<ShowroomProfile?>(null) }
    var existing by remember(sessionKey) { mutableStateOf(false) }
    var loading by remember(sessionKey) { mutableStateOf(true) }
    var saving by remember(sessionKey) { mutableStateOf(false) }
    var info by remember(sessionKey) { mutableStateOf("") }
    var reload by remember(sessionKey) { mutableIntStateOf(0) }
    var avatar by remember(sessionKey) { mutableStateOf<ShowroomSelection?>(null) }
    var cover by remember(sessionKey) { mutableStateOf<ShowroomSelection?>(null) }
    var retryMedia by remember(sessionKey) { mutableStateOf(false) }
    val supportsMedia = uploadImage != null && attachImages != null
    val pickAvatar = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) {
        if (it != null && !saving) avatar = ShowroomSelection(it)
    }
    val pickCover = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) {
        if (it != null && !saving) cover = ShowroomSelection(it)
    }
    LaunchedEffect(sessionKey, reload) {
        loading = true
        try {
            val stored = loadProfile()
            existing = stored != null
            profile = stored ?: ShowroomProfile()
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (_: Exception) {
            info = "دریافت مشخصات نمایشگاه ناموفق بود."
        } finally {
            loading = false
        }
    }
    Column(Modifier.fillMaxSize().testTag("showroom-profile-form").imePadding()
        .verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (destination == ShowroomDestination.MANAGE) {
            OutlinedButton(onClick = onMyListings, modifier = Modifier.fillMaxWidth()) { Text("مدیریت همهٔ آگهی‌ها") }
        }
        if (loading || saving) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (info.isNotEmpty()) Text(info, style = MaterialTheme.typography.bodyMedium)
        val value = profile
        if (value == null && !loading) TextButton(onClick = { info = ""; reload++ }) { Text("تلاش دوباره") }
        if (value != null && !loading) {
            if (destination == ShowroomDestination.REGISTER && existing && !retryMedia) {
                if (info.isEmpty()) Text("این حساب قبلاً نمایشگاه دارد.")
                OutlinedButton(onClick = { onOtherShowroom(ShowroomDestination.MANAGE) }) { Text("رفتن به مدیریت نمایشگاه") }
            } else if (destination == ShowroomDestination.MANAGE && !existing) {
                Text("هنوز برای این حساب نمایشگاهی ثبت نشده است.")
                OutlinedButton(onClick = { onOtherShowroom(ShowroomDestination.REGISTER) }) { Text("ثبت رایگان نمایشگاه") }
            } else if (value.status == "rejected") Text("پروفایل نمایشگاه نیاز به بررسی پشتیبانی دارد.")
            else {
                Text("نام، شهر و موارد اختیاریِ ذخیره‌شده در صفحهٔ عمومی نمایشگاه دیده می‌شوند.",
                    style = MaterialTheme.typography.bodySmall)
                ShowroomField(value.name, { profile = value.copy(name = it.take(100)) }, "نام نمایشی", !saving)
                ShowroomField(value.city, { profile = value.copy(city = it.take(80)) }, "شهر فعالیت", !saving)
                ShowroomField(value.phone, { profile = value.copy(phone = it.take(22)) },
                    "شماره کاری (اختیاری، عمومی)", !saving, KeyboardType.Phone)
                OutlinedTextField(value.bio, { profile = value.copy(bio = it.take(700)) }, enabled = !saving,
                    label = { Text("درباره نمایشگاه (اختیاری)") }, minLines = 2, modifier = Modifier.fillMaxWidth())
                if (supportsMedia) {
                    ShowroomImageRow(ShowroomImageKind.AVATAR, avatar?.uri ?: mediaUrl(ShowroomImageKind.AVATAR, value.avatarPath),
                        enabled = !saving, selected = avatar != null, onPick = { pickAvatar.launch("image/*") },
                        onCancel = { avatar = null })
                    ShowroomImageRow(ShowroomImageKind.COVER, cover?.uri ?: mediaUrl(ShowroomImageKind.COVER, value.coverPath),
                        enabled = !saving, selected = cover != null, onPick = { pickCover.launch("image/*") },
                        onCancel = { cover = null })
                }
                Button(modifier = Modifier.fillMaxWidth(), enabled = !saving && value.name.trim().length >= 2 && value.city.trim().length >= 2,
                    onClick = {
                        if (!saving) {
                            saving = true
                            info = ""
                            scope.launch {
                                var textSaved = false
                                try {
                                    val wasExisting = existing && !retryMedia
                                    saveProfile(value)
                                    textSaved = true
                                    existing = true
                                    if (attachImages != null && uploadImage != null && (avatar != null || cover != null)) {
                                        // Check availability before sending bytes. Keep successful uploads for a retry.
                                        if (avatar?.uploadedPath == null && cover?.uploadedPath == null) attachImages(null, null)
                                        avatar?.let { if (it.uploadedPath == null) avatar = it.copy(uploadedPath = uploadImage(ShowroomImageKind.AVATAR, it.uri)) }
                                        cover?.let { if (it.uploadedPath == null) cover = it.copy(uploadedPath = uploadImage(ShowroomImageKind.COVER, it.uri)) }
                                        val avatarPath = avatar?.uploadedPath
                                        val coverPath = cover?.uploadedPath
                                        attachImages(avatarPath, coverPath)
                                        profile = value.copy(avatarPath = avatarPath ?: value.avatarPath, coverPath = coverPath ?: value.coverPath)
                                        avatar = null
                                        cover = null
                                    }
                                    retryMedia = false
                                    info = if (wasExisting) "مشخصات نمایشگاه ذخیره شد." else "نمایشگاه مجازی ساخته شد."
                                } catch (cancel: CancellationException) {
                                    throw cancel
                                } catch (_: Exception) {
                                    if (textSaved) {
                                        retryMedia = true
                                        info = "مشخصات ذخیره شد؛ ذخیرهٔ عکس‌ها انجام نشد. دوباره تلاش کن."
                                    } else {
                                        info = "ذخیرهٔ مشخصات نمایشگاه انجام نشد."
                                    }
                                } finally {
                                    saving = false
                                }
                            }
                        }
                    }) { Text(if (saving) "در حال ذخیره…" else if (existing) "ذخیره تغییرات" else "ثبت رایگان نمایشگاه") }
            }
        }
    }
}

@Composable
private fun ShowroomField(value: String, onChange: (String) -> Unit, label: String, enabled: Boolean,
    keyboard: KeyboardType = KeyboardType.Text) {
    OutlinedTextField(value, onChange, enabled = enabled, singleLine = true, label = { Text(label) },
        keyboardOptions = KeyboardOptions(keyboardType = keyboard), modifier = Modifier.fillMaxWidth())
}

@Composable
private fun ShowroomImageRow(kind: ShowroomImageKind, preview: Any?, enabled: Boolean, selected: Boolean,
    onPick: () -> Unit, onCancel: () -> Unit) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (preview != null && kind == ShowroomImageKind.COVER) {
                AsyncImage(preview, kind.label, Modifier.fillMaxWidth().height(100.dp), contentScale = ContentScale.Fit)
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (preview != null && kind == ShowroomImageKind.AVATAR) {
                    AsyncImage(preview, kind.label, Modifier.size(44.dp), contentScale = ContentScale.Fit)
                }
                Text(kind.label, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                TextButton(onClick = onPick, enabled = enabled) { Text(if (preview == null) "انتخاب" else "تغییر") }
            }
            if (selected) TextButton(onClick = onCancel, enabled = enabled) { Text("لغو انتخاب") }
        }
    }
}

@Composable
internal fun PelakNewsPage() {
    var notes by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf(false) }
    var refresh by remember { mutableIntStateOf(0) }
    LaunchedEffect(refresh) {
        error = false
        try {
            val release = loadPelakRelease().getJSONObject("android")
            notes = listOf(release.optString("versionName"), release.optString("notes"))
                .filter { it.isNotBlank() }.joinToString("\n\n")
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (_: Exception) {
            error = true
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("آخرین اطلاعیهٔ نسخهٔ اندروید", style = MaterialTheme.typography.titleMedium)
        when {
            error -> Text("دریافت اطلاعیه انجام نشد.")
            notes == null -> LinearProgressIndicator(Modifier.fillMaxWidth())
            else -> Text(notes.orEmpty().ifBlank { "فعلاً اطلاعیه‌ای منتشر نشده است." })
        }
        TextButton(onClick = { refresh++ }) { Text("تازه‌سازی") }
    }
}

