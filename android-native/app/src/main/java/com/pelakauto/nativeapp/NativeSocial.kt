package com.pelakauto.nativeapp

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import android.content.ActivityNotFoundException
import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import coil.compose.AsyncImage
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.window.Dialog
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import org.json.JSONObject
import org.json.JSONArray

private fun visibleListingSocialCount(count: Long?): String? = count?.takeIf { it > 0 }?.toString()

internal class NativeSocialState(val api: PelakApi,
    private val transport: suspend (String, JSONObject, PelakSession?) -> Any = { action, data, session -> api.social(action,data,session) }) {
    suspend fun call(action: String, data: JSONObject = JSONObject(), session: PelakSession? = null): Any = transport(action,data,session)
    var enabled by mutableStateOf(false)
    // The host remembers this state per signed-in user; feed and details share it.
    val stats = mutableStateMapOf<String, JSONObject>()
    private val pending = mutableStateMapOf<String, Boolean>()
    private val reading = mutableMapOf<String, Any>()
    private val slots = Semaphore(3)
    fun votePending(id: String): Boolean = pending.containsKey(id)
    suspend fun activate() { enabled = (call("status") as JSONObject).optBoolean("enabled") }
    private fun store(id: String, value: JSONObject) {
        if (stats.size >= 100 && !stats.containsKey(id)) {
            stats.keys.firstOrNull { !votePending(it) }?.let { stats.remove(it) }
        }
        stats[id] = value
    }
    suspend fun refresh(id: String, session: PelakSession?) {
        if (!enabled || votePending(id)) return
        val ticket = Any()
        reading[id] = ticket
        try {
            slots.withPermit {
                if (reading[id] !== ticket) return@withPermit
                val result = call("stats", JSONObject().put("listing_id", id), session) as JSONObject
                if (reading[id] === ticket && result.has("likes")) store(id, result)
            }
        } catch (c: CancellationException) { throw c }
        catch (error: Exception) { if (reading[id] === ticket) throw error }
        finally { if (reading[id] === ticket) reading.remove(id) }
    }

    /** Apply one intent synchronously, before the first suspending RPC. */
    suspend fun vote(id: String, intent: Int, session: PelakSession) {
        val before = stats[id] ?: return
        if (!enabled || votePending(id) || before.optBoolean("is_owner") || (intent != -1 && intent != 1)) return
        val current = before.optInt("my_vote")
        val next = if (current == intent) 0 else intent
        fun Int.mark(value: Int) = if (this == value) 1 else 0
        fun total(field: String, kind: Int) =
            (before.optLong(field).coerceAtLeast(0L) + next.mark(kind) - current.mark(kind)).coerceAtLeast(0L)
        val optimistic = JSONObject(before.toString())
            .put("my_vote", next).put("likes", total("likes", 1)).put("dislikes", total("dislikes", -1))
        pending[id] = true
        // Reads begun before this write must not overwrite the projected result.
        reading.remove(id)
        store(id, optimistic)
        var accepted = false
        try {
            val ack = call("vote", JSONObject().put("listing_id", id).put("vote", next), session) as? JSONObject
            check(ack?.optInt("vote", Int.MIN_VALUE) == next) { "Vote not acknowledged" }
            accepted = true
        } finally {
            if (!accepted) store(id, before)
            pending.remove(id)
        }
        // A confirmed vote stays visible even if refreshing the exact totals fails.
        refresh(id, session)
    }
}

@Composable
internal fun NativeSocialBar(state: NativeSocialState, car: Car, session: PelakSession?, onLogin: () -> Unit, onComments: () -> Unit, onShare: (() -> Unit)? = null, onFavorite: (() -> Unit)? = null, saved: Boolean = false, favoriteBusy: Boolean = false) {
    if (car.listingStatus != "published") return
    val scope = rememberCoroutineScope()
    var error by remember(state, car.id, session?.userId) { mutableStateOf(false) }
    val stats = state.stats[car.id]
    val canVote = state.enabled && !state.votePending(car.id) && (session == null || (stats != null && !stats.optBoolean("is_owner")))
    LaunchedEffect(state, state.enabled, car.id, session?.userId) {
        if (!state.enabled) return@LaunchedEffect
        try { state.refresh(car.id, session); error = false }
        catch (c: CancellationException) { throw c }
        catch (_: Exception) { error = true }
    }
    fun vote(n: Int) {
        if (session == null) { onLogin(); return }
        if (!canVote) return
        scope.launch(start = CoroutineStart.UNDISPATCHED) {
            error = false
            try { state.vote(car.id, n, session) }
            catch (c: CancellationException) { throw c }
            catch (_: Exception) { error = true }
        }
    }
    androidx.compose.runtime.CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Ltr) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            PelakFeedAction("like", "لایک", visibleListingSocialCount(stats?.optLong("likes")), stats?.optInt("my_vote") == 1, canVote, modifier = Modifier.weight(1f)) { vote(1) }
            PelakFeedAction("dislike", "دیسلایک", visibleListingSocialCount(stats?.optLong("dislikes")), stats?.optInt("my_vote") == -1, canVote, modifier = Modifier.weight(1f)) { vote(-1) }
            PelakFeedAction("comments", "دیدگاه‌ها", visibleListingSocialCount(stats?.optLong("comments")), modifier = Modifier.weight(1f), onClick = onComments)
            if (onShare != null) PelakFeedAction("share", "اشتراک‌گذاری", onClick = onShare)
            Spacer(Modifier.weight(0.3f))
            if (onFavorite != null) PelakFeedAction("bookmark", if (saved) "حذف نشان" else "نشان", selected = saved, enabled = !favoriteBusy, onClick = onFavorite)
        }
    }
    if (error) TextButton(onClick = { scope.launch { try { state.refresh(car.id, session); error = false } catch (c: CancellationException) { throw c } catch (_: Exception) {} } }) { Text("تلاش مجدد") }
}

private fun JSONArray.objects(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun NativeCommentsDialog(state: NativeSocialState, car: Car, session: PelakSession?, onLogin: () -> Unit, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    var rows by remember(car.id) { mutableStateOf<List<JSONObject>>(emptyList()) }
    var parent by remember(car.id) { mutableStateOf<JSONObject?>(null) }
    var reply by remember(car.id) { mutableStateOf<JSONObject?>(null) }
    var body by remember(car.id) { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var loaded by remember { mutableStateOf(false) }
    var retry by remember(car.id) { mutableIntStateOf(0) }
    var loading by remember(car.id) { mutableStateOf(true) }
    var mutationMessage by remember(car.id) { mutableStateOf("") }
    var more by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var moderation by remember { mutableStateOf<Pair<JSONObject,String>?>(null) }
    val commentsList = rememberLazyListState()
    val focusManager = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    suspend fun readPage(append: Boolean = false) {
        val data = JSONObject().put("listing_id",car.id).put("parent_id",parent?.optString("id") ?: JSONObject.NULL)
        if (append) rows.lastOrNull()?.let { data.put("before",it.optString("created_at")).put("before_id",it.optString("id")) }
        val list = (state.call("comments",data,session) as JSONArray).objects().filter { it.optString("id").isNotBlank() }
        rows = (if (append) rows + list else list).distinctBy { it.optString("id") }
        more = list.size == 20
        loaded = true
        message = ""
    }
    fun request(action: String, payload: JSONObject = JSONObject(), authenticated: Boolean = false) {
        if (authenticated && session == null) { onClose(); onLogin(); return }
        if (busy || loading || !state.enabled) return
        busy = true
        mutationMessage = ""
        scope.launch {
            try {
                val previous = if (action == "post") rows.map { it.optString("id") }.toSet() else emptySet()
                state.call(action, payload, session)
                if (action == "post") {
                    body = ""; reply = null
                    focusManager.clearFocus()
                    keyboard?.hide()
                }
                mutationMessage = if (action == "report") "گزارش ثبت شد." else ""
                try {
                    readPage()
                    if (action == "post") {
                        val posted = rows.indexOfFirst {
                            it.optString("id") !in previous && it.optString("body") == payload.optString("body")
                        }
                        if (posted >= 0) commentsList.requestScrollToItem(posted)
                    }
                    state.refresh(car.id, session)
                }
                catch (c: CancellationException) { throw c }
                catch (_: Exception) { message = "عملیات ثبت شد؛ تازه‌سازی دیدگاه‌ها ناموفق بود." }
            } catch (c: CancellationException) { throw c }
            catch (_: Exception) { mutationMessage = "عملیات ناموفق بود. اتصال یا نام نمایشی پروفایل را بررسی کن." }
            finally { busy = false }
        }
    }
    fun loadMore() {
        if (busy || loading) return
        busy = true
        scope.launch {
            try { readPage(true) }
            catch (c: CancellationException) { throw c }
            catch (_: Exception) { message = "دریافت دیدگاه‌های بیشتر ناموفق بود." }
            finally { busy = false }
        }
    }
    LaunchedEffect(car.id, parent?.optString("id"), retry) {
        loading = true
        rows = emptyList(); loaded = false; more = false; message = ""
        try {
            if (!state.enabled) state.activate()
            if (!state.enabled) { message = "دیدگاه‌ها فعلاً در دسترس نیستند."; return@LaunchedEffect }
            readPage()
        } catch (c: CancellationException) { throw c }
        catch (_: Exception) { message = "دریافت دیدگاه‌ها ناموفق بود." }
        finally { loading = false }
    }
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val navy = Color(0xFF10233F)
    val muted = Color(0xFF52647A)
    ModalBottomSheet(onDismissRequest = onClose, sheetState = sheetState,
        containerColor = Color.White, contentColor = navy,
        shape = androidx.compose.foundation.shape.RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp),
        dragHandle = { BottomSheetDefaults.DragHandle() }) {
        Column(Modifier.fillMaxWidth().fillMaxHeight(0.88f).padding(horizontal = 12.dp).imePadding()) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("دیدگاه‌ها", Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 17.sp, color = navy)
                IconButton(onClick = onClose) { Text("×", color = navy, fontSize = 25.sp, modifier = Modifier.semantics { contentDescription = "بستن دیدگاه‌ها" }) }
            }
            HorizontalDivider(color = Color(0xFFE0E7EF))
            if (parent != null) TextButton(enabled = !busy && !loading, onClick = { parent = null; reply = null }) { Text("بازگشت به دیدگاه‌ها") }
            if (busy || loading) LinearProgressIndicator(Modifier.fillMaxWidth())
            LazyColumn(Modifier.weight(1f).fillMaxWidth(), state = commentsList, contentPadding = PaddingValues(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (loaded && rows.isEmpty()) item { Text("هنوز دیدگاهی ثبت نشده.", color = muted) }
                items(rows, key = { it.optString("id") }) { c ->
                    var menu by remember(c.optString("id")) { mutableStateOf(false) }
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                        val avatar = state.api.socialAvatarUrl(c.optString("avatar_path"),c.optString("avatar_version"))
                        val name = c.optString("display_name", "کاربر پلاک")
                        Box(Modifier.size(38.dp).clip(CircleShape).background(Color(0xFFE8EEF5)), contentAlignment = Alignment.Center) {
                            Text(name.take(1), fontWeight = FontWeight.Bold, color = navy)
                            if (avatar != null) AsyncImage(avatar,"عکس پروفایل",Modifier.fillMaxSize(),contentScale = androidx.compose.ui.layout.ContentScale.Crop)
                        }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(name + if (c.optBoolean("is_seller")) " · فروشنده" else "", fontWeight = FontWeight.Bold, color = navy, fontSize = 13.sp)
                            Text(c.optString("body"),color = navy,fontSize = 14.sp)
                            val date = c.optString("created_at").take(10)
                            if (date.isNotBlank()) Text(date,fontSize = 10.sp,color = muted)
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                if (parent == null) TextButton(enabled = !busy && !loading, onClick = { reply = c },contentPadding = PaddingValues(0.dp)) { Text("پاسخ",fontSize = 12.sp,color = muted) }
                                if (parent == null && c.optInt("replies") > 0) TextButton(enabled = !busy && !loading, onClick = { parent = c; reply = c },contentPadding = PaddingValues(0.dp)) { Text("پاسخ‌ها " + nativeSocialCount(c.optInt("replies")),fontSize = 12.sp,color = muted) }
                            }
                        }
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            PelakFeedAction("like","پسندیدن دیدگاه",nativeSocialCount(c.optInt("likes")),c.optBoolean("liked"),!busy && !loading) {
                                request("like", JSONObject().put("comment_id", c.optString("id")).put("liked", !c.optBoolean("liked")), true)
                            }
                            Box {
                                IconButton(onClick = { menu = true },enabled = !busy && !loading,modifier = Modifier.size(40.dp)) {
                                    Icon(androidx.compose.material.icons.Icons.Filled.MoreVert,contentDescription = "گزینه‌های دیدگاه",tint = muted)
                                }
                                DropdownMenu(expanded = menu,onDismissRequest = { menu = false }) {
                                    DropdownMenuItem(text = { Text(if (c.optBoolean("is_mine")) "حذف" else "گزارش") },onClick = { menu = false; moderation = c to if (c.optBoolean("is_mine")) "delete_own" else "report" })
                                    if (state.stats[car.id]?.optBoolean("is_owner") == true && !c.optBoolean("is_mine")) {
                                        DropdownMenuItem(text = { Text("پنهان‌کردن") },onClick = { menu = false; moderation = c to "owner_hide" })
                                        DropdownMenuItem(text = { Text("مسدودکردن") },onClick = { menu = false; moderation = c to "owner_block" })
                                    }
                                }
                            }
                        }
                    }
                }
                if (more) item { TextButton(enabled = !busy && !loading, onClick = { loadMore() }) { Text("دیدگاه‌های بیشتر") } }
            }
            if (message.isNotBlank()) { Text(message, fontSize = 12.sp,color = muted); TextButton(enabled = !busy && !loading, onClick = { retry++ }) { Text("تلاش مجدد") } }
            if (mutationMessage.isNotBlank()) Text(mutationMessage,fontSize = 12.sp,color = muted)
            HorizontalDivider(color = Color(0xFFE0E7EF))
            if (reply != null) Row(verticalAlignment = Alignment.CenterVertically) {
                Text("پاسخ به " + reply?.optString("display_name"), Modifier.weight(1f), fontSize = 12.sp)
                if (parent == null) TextButton(onClick = { reply = null }) { Text("لغو") }
            }
            if (session == null) Button(onClick = { onClose(); onLogin() },modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp)) { Text("ورود برای ثبت دیدگاه") }
            else Row(Modifier.fillMaxWidth().padding(vertical = 8.dp),verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(body, { body = it.take(500) }, Modifier.weight(1f), placeholder = { Text("دیدگاه خود را بنویس…",fontSize = 13.sp) }, maxLines = 3,
                    shape = androidx.compose.foundation.shape.RoundedCornerShape(22.dp))
                TextButton(enabled = !busy && !loading && state.enabled && body.isNotBlank(), onClick = {
                    request("post", JSONObject().put("listing_id",car.id).put("body",body.trim())
                        .put("reply_to_id",(reply ?: parent)?.optString("id") ?: JSONObject.NULL).put("public_confirmed",true),true)
                }) { Text("ارسال",fontWeight = FontWeight.Bold,color = navy) }
            }
        }
    }
    moderation?.let { (c, action) ->
        var reason by remember(c, action) { mutableStateOf("spam") }
        AlertDialog(onDismissRequest = { moderation = null }, title = { Text(if (action == "report") "گزارش دیدگاه" else "تأیید عملیات") },
            text = { Column(Modifier.verticalScroll(rememberScrollState())) {
                if (action == "report") listOf("spam" to "هرزنامه", "abuse" to "توهین", "fraud" to "کلاهبرداری", "threat" to "تهدید", "privacy" to "حریم خصوصی", "off_topic" to "نامرتبط", "other" to "سایر").forEach { (key,label) ->
                    Row(verticalAlignment = Alignment.CenterVertically) { RadioButton(selected = reason == key, onClick = { reason = key }); Text(label) }
                } else Text("این اقدام را تأیید می‌کنی؟")
            } },
            confirmButton = { TextButton(onClick = {
                moderation = null
                val data = JSONObject().put("comment_id", c.optString("id"))
                if (action == "report") data.put("reason",reason)
                if (action == "owner_block") data.put("block",true)
                request(action,data,true)
            }) { Text("تأیید") } }, dismissButton = { TextButton(onClick = { moderation = null }) { Text("لغو") } })
    }
}

@Composable
internal fun NativeSocialProfile(
    api: PelakApi, session: PelakSession, onListing: (Car) -> Unit,
    readSection: suspend (String) -> Any = { action ->
        if (action == "avatar") api.socialProfile(action, session = session)
        else api.social(action, session = session)
    }
) {
    val context = LocalContext.current
    var name by remember(session.userId) { mutableStateOf("") }
    var blocks by remember(session.userId) { mutableStateOf<List<JSONObject>>(emptyList()) }
    var avatar by remember(session.userId) { mutableStateOf<String?>(null) }
    var savedName by remember(session.userId) { mutableStateOf("") }
    var selectedPhoto by remember(session.userId) { mutableStateOf<Uri?>(null) }
    var pickerOpen by remember(session.userId) { mutableStateOf(false) }
    var savingProfile by remember(session.userId) { mutableStateOf(false) }
    var activities by remember(session.userId) { mutableStateOf<List<JSONObject>>(emptyList()) }
    var activityReady by remember(session.userId) { mutableStateOf(false) }
    var activityMore by remember(session.userId) { mutableStateOf(false) }
    var removeConfirm by remember(session.userId) { mutableStateOf(false) }
    var showPrivacyHelp by remember(session.userId) { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var ready by remember(session.userId) { mutableStateOf(false) }
    var nameLoading by remember(session.userId) { mutableStateOf(false) }
    var avatarLoading by remember(session.userId) { mutableStateOf(false) }
    var blocksLoading by remember(session.userId) { mutableStateOf(false) }
    var blocksReady by remember(session.userId) { mutableStateOf(false) }
    var nameFailed by remember(session.userId) { mutableStateOf(false) }
    var avatarFailed by remember(session.userId) { mutableStateOf(false) }
    var blocksFailed by remember(session.userId) { mutableStateOf(false) }
    var message by remember(session.userId) { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    suspend fun refreshAvatar() {
        val p = readSection("avatar") as JSONObject
        avatar = api.socialAvatarUrl(p.optString("avatar_path"),p.optString("version"))
    }
    fun receivePhoto(uri: Uri?) {
        pickerOpen = false
        if (uri != null && !savingProfile) {
            selectedPhoto = uri
            message = ""
        }
    }
    val fallbackPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent(), ::receivePhoto)
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia(), ::receivePhoto)

    fun openPhotoPicker() {
        if (pickerOpen || savingProfile) return
        pickerOpen = true
        message = ""
        try { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
        catch (_: ActivityNotFoundException) {
            try { fallbackPicker.launch("image/*") }
            catch (_: ActivityNotFoundException) {
                pickerOpen = false
                message = "برنامهٔ انتخاب عکس روی این گوشی در دسترس نیست."
            }
            catch (_: SecurityException) {
                pickerOpen = false
                message = "اندروید اجازهٔ باز کردن گالری را نداد."
            }
        }
        catch (_: SecurityException) {
            pickerOpen = false
            message = "اندروید اجازهٔ باز کردن گالری را نداد."
        }
    }

    fun saveProfile() {
        val nextName = name.trim()
        if (!ready || nextName.isBlank() || busy || savingProfile || pickerOpen || (selectedPhoto != null && avatarLoading)) return
        val pending = selectedPhoto
        val saveName = nextName != savedName
        if (!saveName && pending == null) return
        savingProfile = true
        busy = true
        message = ""
        scope.launch {
            var nameSavedNow = false
            try {
                if (saveName) {
                    api.social("save_profile",JSONObject().put("display_name",nextName),session)
                    savedName = nextName
                    nameSavedNow = true
                }
                if (pending != null) {
                    api.uploadSocialAvatar(session,context.contentResolver,pending)
                    selectedPhoto = null
                    avatar = pending.toString()
                    // Upload is already durable: a preview refresh failure is not an upload failure.
                    try { refreshAvatar() }
                    catch (c: CancellationException) { throw c }
                    catch (_: Exception) { /* Keep the local preview until the next successful read. */ }
                }
                message = if (pending != null) "عکس پروفایل ذخیره شد." else "نام نمایشی ذخیره شد."
            } catch (c: CancellationException) { throw c }
            catch (_: Exception) {
                message = when {
                    pending == null -> "ذخیرهٔ نام ناموفق بود. دوباره تلاش کن."
                    nameSavedNow -> "نام ذخیره شد، اما عکس هنوز ذخیره نشده. دوباره «ذخیرهٔ عکس» را بزن."
                    saveName -> "ذخیرهٔ پروفایل ناموفق بود. عکس هنوز انتخاب شده؛ دوباره تلاش کن."
                    else -> "عکس ذخیره نشد. دوباره تلاش کن یا عکس دیگری انتخاب کن."
                }
            } finally { savingProfile = false; busy = false }
        }
    }
    fun loadActivity(append: Boolean = false) {
        if (busy) return
        busy = true
        scope.launch {
            try {
                val data = JSONObject().put("before",if (append) activities.lastOrNull()?.optString("notification_id") ?: JSONObject.NULL else JSONObject.NULL)
                val page = (api.socialProfile("inbox",data,session) as JSONArray).objects()
                activities = if (append) (activities + page).distinctBy { it.optString("notification_id") } else page
                activityMore = page.size == 20; activityReady = true; message = ""
            } catch (c: CancellationException) { throw c }
            catch (_: Exception) { message = "دریافت فعالیت‌ها ناموفق بود." }
            finally { busy = false }
        }
    }
    fun loadName() {
        if (nameLoading) return
        nameLoading = true; nameFailed = false
        scope.launch {
            try {
                val profile = readSection("my_profile") as JSONObject
                name = if (profile.isNull("display_name")) "" else profile.optString("display_name")
                savedName = name.trim()
                ready = true
            } catch (c: CancellationException) { throw c }
            catch (_: Exception) { nameFailed = true }
            finally { nameLoading = false }
        }
    }
    fun loadAvatar() {
        if (avatarLoading) return
        avatarLoading = true; avatarFailed = false
        scope.launch {
            try { refreshAvatar() }
            catch (c: CancellationException) { throw c }
            catch (_: Exception) { avatarFailed = true }
            finally { avatarLoading = false }
        }
    }
    fun loadBlocks() {
        if (blocksLoading) return
        blocksLoading = true; blocksFailed = false
        scope.launch {
            try {
                blocks = (readSection("my_blocks") as JSONArray).objects()
                blocksReady = true
            } catch (c: CancellationException) { throw c }
            catch (_: Exception) { blocksFailed = true }
            finally { blocksLoading = false }
        }
    }
    LaunchedEffect(session.userId) { loadName(); loadAvatar(); loadBlocks() }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("اطلاعات پروفایل", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                    IconButton(onClick = { showPrivacyHelp = true }) {
                        Icon(Icons.Outlined.Info, contentDescription = "راهنمای حریم خصوصی")
                    }
                }
                NativeSocialIdentityEditor(
                    name = name, onName = { name = it.take(60) },
                    currentPhoto = avatar, selectedPhoto = selectedPhoto,
                    pickerEnabled = !pickerOpen && !savingProfile,
                    formEnabled = ready && !busy && !pickerOpen && !avatarLoading,
                    nameChanged = name.trim() != savedName,
                    onPick = ::openPhotoPicker, onClearSelection = { selectedPhoto = null; message = "" },
                    onDelete = { removeConfirm = true }, onSave = ::saveProfile
                )
                if (nameLoading) Text("در حال دریافت نام نمایشی…")
                if (nameFailed) TextButton(onClick = ::loadName) { Text("دریافت نام ناموفق بود؛ تلاش مجدد") }
                if (avatarLoading) Text("در حال دریافت عکس…")
                if (avatarFailed) TextButton(enabled = !busy, onClick = ::loadAvatar) { Text("دریافت عکس ناموفق بود؛ تلاش مجدد") }
            }
        }
        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (message.isNotBlank()) Text(message, style = MaterialTheme.typography.bodySmall)
        key(session.userId) {
            NativeSocialProfilePanels(
                activities = {
                    OutlinedButton(enabled = !busy,onClick = { loadActivity() }) { Text("بررسی فعالیت‌ها") }
                    if (activityReady && activities.isEmpty()) Text("فعالیتی ثبت نشده است.")
                    activities.forEach { row ->
                        val kind = when(row.optString("kind")) { "comment" -> "دیدگاه ثبت کرد"; "reply" -> "پاسخ داد"; "like" -> "دیدگاه را پسندید"; else -> "فعالیت جدید" }
                        Text(row.optString("actor_name","کاربر پلاک") + " · " + kind,fontWeight = if (row.isNull("read_at")) FontWeight.Bold else FontWeight.Normal)
                        TextButton(enabled = !busy,onClick = {
                            busy = true
                            scope.launch {
                                try {
                                    val car = api.radarListing(row.optString("listing_id")) ?: error("Unavailable")
                                    api.socialProfile("mark_read",JSONObject().put("notification_id",row.optString("notification_id")),session)
                                    row.put("read_at","read"); activities = activities.toList()
                                    onListing(car)
                                } catch (c: CancellationException) { throw c }
                                catch (_: Exception) { message = "آگهی یا فعالیت در دسترس نیست." }
                                finally { busy = false }
                            }
                        }) { Text(row.optString("listing_title","مشاهده آگهی")) }
                        HorizontalDivider()
                    }
                    if (activityMore) TextButton(enabled = !busy,onClick = { loadActivity(true) }) { Text("فعالیت‌های بیشتر") }
                },
                blocks = {
                    if (blocksLoading) Text("در حال دریافت فهرست…")
                    if (blocksFailed) TextButton(onClick = ::loadBlocks) { Text("دریافت فهرست ناموفق بود؛ تلاش مجدد") }
                    if (blocksReady && !blocksLoading && !blocksFailed && blocks.isEmpty()) Text("کاربری مسدود نشده است.")
                    blocks.forEach { row ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(row.optString("display_name","کاربر پلاک"),Modifier.weight(1f))
                            TextButton(enabled = !busy && !blocksLoading,onClick = {
                                busy = true
                                scope.launch {
                                    try {
                                        api.social("unblock",JSONObject().put("block_key",row.optString("block_key")),session)
                                        blocks = blocks.filterNot { it.optString("block_key") == row.optString("block_key") }
                                    } catch (c: CancellationException) { throw c }
                                    catch (_: Exception) { message = "رفع مسدودیت ناموفق بود." }
                                    finally { busy = false }
                                }
                            }) { Text("رفع مسدودیت") }
                        }
                    }
                }
            )
        }
    }
    if (showPrivacyHelp) {
        AlertDialog(
            onDismissRequest = { showPrivacyHelp = false },
            title = { Text("حریم خصوصی پروفایل") },
            text = { Text("نام نمایشی و عکس پروفایل در دیدگاه‌ها دیده می‌شوند. ایمیل و شماره تماس در پروفایل اجتماعی نمایش داده نمی‌شوند.") },
            confirmButton = { TextButton(onClick = { showPrivacyHelp = false }) { Text("بستن") } }
        )
    }
    if (removeConfirm) AlertDialog(onDismissRequest = { removeConfirm = false },title = { Text("حذف عکس پروفایل") },
        text = { Text("عکس عمومی پروفایل حذف شود؟") },confirmButton = { TextButton(onClick = {
            removeConfirm = false
            if (!busy) { busy = true; scope.launch {
                try { api.deleteSocialAvatar(session); refreshAvatar(); message = "عکس حذف شد." }
                catch (c: CancellationException) { throw c }
                catch (_: Exception) { message = "حذف عکس ناموفق بود." }
                finally { busy = false }
            } }
        }) { Text("حذف") } },dismissButton = { TextButton(onClick = { removeConfirm = false }) { Text("لغو") } })

}

@Composable
internal fun NativeSocialIdentityEditor(
    name: String, onName: (String) -> Unit, currentPhoto: String?, selectedPhoto: Uri?,
    pickerEnabled: Boolean, formEnabled: Boolean, nameChanged: Boolean,
    onPick: () -> Unit, onClearSelection: () -> Unit, onDelete: () -> Unit, onSave: () -> Unit
) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        val preview = selectedPhoto ?: currentPhoto
        if (preview != null) {
            val description = if (selectedPhoto == null) "عکس پروفایل" else "پیش‌نمایش عکس انتخاب‌شده"
            Box(Modifier.size(56.dp).clip(CircleShape).semantics { contentDescription = description },
                contentAlignment = Alignment.Center) {
                val placeholder = androidx.compose.ui.res.painterResource(android.R.drawable.ic_menu_gallery)
                AsyncImage(preview, null, Modifier.fillMaxSize(),
                    placeholder = placeholder, error = placeholder,
                    contentScale = androidx.compose.ui.layout.ContentScale.Crop)
            }
        } else {
            Surface(shape = CircleShape, color = MaterialTheme.colorScheme.surfaceVariant) {
                Box(Modifier.size(56.dp), contentAlignment = Alignment.Center) {
                    Icon(Icons.Outlined.Person, contentDescription = null)
                }
            }
        }
        Column(Modifier.weight(1f)) {
            Text("عکس پروفایل", style = MaterialTheme.typography.labelLarge)
            TextButton(enabled = pickerEnabled, onClick = onPick) {
                Text(if (preview == null) "انتخاب عکس" else "تغییر عکس")
            }
        }
        if (selectedPhoto != null) {
            TextButton(enabled = pickerEnabled, onClick = onClearSelection) { Text("لغو انتخاب") }
        } else if (currentPhoto != null) {
            TextButton(enabled = formEnabled, onClick = onDelete) { Text("حذف عکس") }
        }
    }
    OutlinedTextField(name, onName, Modifier.fillMaxWidth(), enabled = formEnabled,
        label = { Text("نام نمایشی") }, singleLine = true)
    if (selectedPhoto != null && name.isBlank()) {
        Text("برای ذخیرهٔ این عکس، نام نمایشی را هم وارد کن.", style = MaterialTheme.typography.bodySmall)
    }
    val label = when {
        selectedPhoto != null && nameChanged -> "ذخیرهٔ نام و عکس"
        selectedPhoto != null -> "ذخیرهٔ عکس"
        else -> "ذخیرهٔ نام"
    }
    Button(enabled = formEnabled && name.isNotBlank() && (selectedPhoto != null || nameChanged),
        onClick = onSave) { Text(label) }
}

@Composable
internal fun NativeSocialProfilePanels(
    activities: @Composable ColumnScope.() -> Unit,
    blocks: @Composable ColumnScope.() -> Unit
) {
    var expanded by remember { mutableStateOf<Int?>(null) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("فعالیت‌های اجتماعی" to activities, "کاربران مسدودشده" to blocks).forEachIndexed { index, (title, render) ->
            val isOpen = expanded == index
            OutlinedCard(Modifier.fillMaxWidth()) {
                Row(
                    Modifier.fillMaxWidth().clickable { expanded = if (isOpen) null else index }
                        .heightIn(min = 50.dp).padding(horizontal = 12.dp, vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                    Icon(if (isOpen) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore,
                        contentDescription = if (isOpen) "بستن" else "باز کردن")
                }
                if (isOpen) {
                    HorizontalDivider()
                    Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
                        content = render)
                }
            }
        }
    }
}
