package com.pelakauto.nativeapp

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import coil.compose.AsyncImage
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.window.Dialog
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import org.json.JSONObject
import org.json.JSONArray

internal class NativeSocialState(val api: PelakApi) {
    var enabled by mutableStateOf(false)
    val stats = mutableStateMapOf<String, JSONObject>()
    private val slots = Semaphore(3)
    suspend fun activate() { enabled = (api.social("status") as JSONObject).optBoolean("enabled") }
    suspend fun refresh(id: String, session: PelakSession?) {
        if (!enabled) return
        slots.withPermit {
            val result = api.social("stats", JSONObject().put("listing_id", id), session) as JSONObject
            if (result.has("likes")) {
                if (stats.size >= 100 && !stats.containsKey(id)) stats.keys.firstOrNull()?.let { stats.remove(it) }
                stats[id] = result
            }
        }
    }
}

@Composable
internal fun NativeSocialBar(state: NativeSocialState, car: Car, session: PelakSession?, onLogin: () -> Unit, onComments: () -> Unit, onShare: (() -> Unit)? = null, onFavorite: (() -> Unit)? = null, saved: Boolean = false, favoriteBusy: Boolean = false) {
    if (car.listingStatus != "published") return
    val scope = rememberCoroutineScope()
    var busy by remember(car.id) { mutableStateOf(false) }
    var error by remember(car.id) { mutableStateOf(false) }
    val stats = state.stats[car.id]
    LaunchedEffect(state, state.enabled, car.id, session?.userId) {
        if (!state.enabled) return@LaunchedEffect
        try { state.refresh(car.id, session); error = false }
        catch (c: CancellationException) { throw c }
        catch (_: Exception) { error = true }
    }
    fun vote(n: Int) {
        if (session == null) { onLogin(); return }
        if (busy || stats == null || stats.optBoolean("is_owner")) return
        busy = true
        scope.launch {
            try {
                state.api.social("vote", JSONObject().put("listing_id", car.id).put("vote", if (stats.optInt("my_vote") == n) 0 else n), session)
                state.refresh(car.id, session); error = false
            } catch (c: CancellationException) { throw c }
            catch (_: Exception) { error = true }
            finally { busy = false }
        }
    }
    androidx.compose.runtime.CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Ltr) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            PelakFeedAction("like", "لایک", stats?.optInt("likes")?.toString() ?: "–", stats?.optInt("my_vote") == 1, state.enabled && !busy && stats != null && !stats.optBoolean("is_owner")) { vote(1) }
            PelakFeedAction("dislike", "دیسلایک", stats?.optInt("dislikes")?.toString() ?: "–", stats?.optInt("my_vote") == -1, state.enabled && !busy && stats != null && !stats.optBoolean("is_owner")) { vote(-1) }
            PelakFeedAction("comments", "دیدگاه‌ها", stats?.optInt("comments")?.toString() ?: "–", false, state.enabled, onComments)
            if (onShare != null) PelakFeedAction("share", "اشتراک‌گذاری", onClick = onShare)
            Spacer(Modifier.weight(1f))
            if (onFavorite != null) PelakFeedAction("bookmark", if (saved) "حذف نشان" else "نشان", selected = saved, enabled = !favoriteBusy, onClick = onFavorite)
        }
    }
    if (error) TextButton(onClick = { scope.launch { try { state.refresh(car.id, session); error = false } catch (c: CancellationException) { throw c } catch (_: Exception) {} } }) { Text("تلاش مجدد") }
}

private fun JSONArray.objects(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }

@Composable
internal fun NativeCommentsDialog(state: NativeSocialState, car: Car, session: PelakSession?, onLogin: () -> Unit, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    var rows by remember(car.id) { mutableStateOf<List<JSONObject>>(emptyList()) }
    var parent by remember(car.id) { mutableStateOf<JSONObject?>(null) }
    var reply by remember(car.id) { mutableStateOf<JSONObject?>(null) }
    var body by remember(car.id) { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var loaded by remember { mutableStateOf(false) }
    var more by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var moderation by remember { mutableStateOf<Pair<JSONObject,String>?>(null) }
    fun request(action: String, payload: JSONObject = JSONObject(), authenticated: Boolean = false) {
        if (authenticated && session == null) { onClose(); onLogin(); return }
        if (busy) return
        busy = true
        scope.launch {
            try {
                state.api.social(action, payload, session)
                if (action == "post") { body = ""; reply = null }
                val data = JSONObject().put("listing_id", car.id).put("parent_id", parent?.optString("id") ?: JSONObject.NULL)
                val list = (state.api.social("comments", data, session) as JSONArray).objects()
                rows = list; more = list.size == 20; loaded = true
                state.refresh(car.id, session)
                message = if (action == "report") "گزارش ثبت شد." else ""
            } catch (c: CancellationException) { throw c }
            catch (_: Exception) { message = "عملیات ناموفق بود. اتصال یا نام نمایشی پروفایل را بررسی کن." }
            finally { busy = false }
        }
    }
    fun load(append: Boolean = false) {
        if (busy) return
        busy = true
        scope.launch {
            try {
                val data = JSONObject().put("listing_id",car.id).put("parent_id",parent?.optString("id") ?: JSONObject.NULL)
                if (append) rows.lastOrNull()?.let { data.put("before",it.optString("created_at")).put("before_id",it.optString("id")) }
                val list = (state.api.social("comments",data,session) as JSONArray).objects()
                rows = if (append) (rows + list).distinctBy { it.optString("id") } else list
                more = list.size == 20; loaded = true; message = ""
            } catch (c: CancellationException) { throw c }
            catch (_: Exception) { message = "دریافت دیدگاه‌ها ناموفق بود." }
            finally { busy = false }
        }
    }
    LaunchedEffect(car.id, parent?.optString("id")) { rows = emptyList(); loaded = false; load() }
    Dialog(onDismissRequest = onClose) {
        Surface(shape = MaterialTheme.shapes.large) {
            Column(Modifier.fillMaxWidth().heightIn(max = 620.dp).padding(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("دیدگاه‌ها", Modifier.weight(1f), fontWeight = FontWeight.Bold)
                    TextButton(onClick = onClose) { Text("بستن") }
                }
                if (parent != null) TextButton(enabled = !busy, onClick = { parent = null; reply = null }) { Text("بازگشت به دیدگاه‌ها") }
                if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                LazyColumn(Modifier.weight(1f, fill = false).heightIn(min = 100.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (loaded && rows.isEmpty()) item { Text("هنوز دیدگاهی ثبت نشده.") }
                    items(rows, key = { it.optString("id") }) { c ->
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                val avatar = state.api.socialAvatarUrl(c.optString("avatar_path"),c.optString("avatar_version"))
                                if (avatar != null) AsyncImage(avatar,"عکس پروفایل",Modifier.size(32.dp).clip(CircleShape),contentScale = androidx.compose.ui.layout.ContentScale.Crop)
                                Text(c.optString("display_name", "کاربر پلاک") + if (c.optBoolean("is_seller")) " · فروشنده" else "", fontWeight = FontWeight.Bold)
                            }
                            Text(c.optString("body"))
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                TextButton(enabled = !busy, onClick = { request("like", JSONObject().put("comment_id", c.optString("id")).put("liked", !c.optBoolean("liked")), true) }) { Text((if (c.optBoolean("liked")) "♥ " else "♡ ") + c.optInt("likes")) }
                                if (parent == null) TextButton(enabled = !busy, onClick = { reply = c }) { Text("پاسخ") }
                                if (parent == null && c.optInt("replies") > 0) TextButton(enabled = !busy, onClick = { parent = c; reply = c }) { Text("پاسخ‌ها " + c.optInt("replies")) }
                            }
                            Row {
                                TextButton(enabled = !busy, onClick = { moderation = c to if (c.optBoolean("is_mine")) "delete_own" else "report" }) { Text(if (c.optBoolean("is_mine")) "حذف" else "گزارش") }
                                if (state.stats[car.id]?.optBoolean("is_owner") == true && !c.optBoolean("is_mine")) {
                                    TextButton(enabled = !busy, onClick = { moderation = c to "owner_hide" }) { Text("پنهان‌کردن") }
                                    TextButton(enabled = !busy, onClick = { moderation = c to "owner_block" }) { Text("مسدود") }
                                }
                            }
                            HorizontalDivider()
                        }
                    }
                    if (more) item { TextButton(enabled = !busy, onClick = { load(true) }) { Text("دیدگاه‌های بیشتر") } }
                }
                if (message.isNotBlank()) { Text(message, fontSize = 12.sp); TextButton(enabled = !busy, onClick = { load() }) { Text("تلاش مجدد") } }
                if (reply != null) Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("پاسخ به " + reply?.optString("display_name"), Modifier.weight(1f), fontSize = 12.sp)
                    if (parent == null) TextButton(onClick = { reply = null }) { Text("لغو") }
                }
                if (session == null) Button(onClick = { onClose(); onLogin() }) { Text("ورود برای ثبت دیدگاه") }
                else {
                    OutlinedTextField(body, { body = it.take(500) }, Modifier.fillMaxWidth(), label = { Text("دیدگاه عمومی") }, maxLines = 3)
                    Button(enabled = !busy && body.isNotBlank(), onClick = {
                        request("post", JSONObject().put("listing_id",car.id).put("body",body.trim())
                            .put("reply_to_id",(reply ?: parent)?.optString("id") ?: JSONObject.NULL).put("public_confirmed",true),true)
                    }) { Text("ارسال عمومی") }
                }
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
internal fun NativeSocialProfile(api: PelakApi, session: PelakSession, onListing: (Car) -> Unit) {
    val context = LocalContext.current
    var name by remember(session.userId) { mutableStateOf("") }
    var blocks by remember(session.userId) { mutableStateOf<List<JSONObject>>(emptyList()) }
    var avatar by remember(session.userId) { mutableStateOf<String?>(null) }
    var canUpload by remember(session.userId) { mutableStateOf(false) }
    var activities by remember(session.userId) { mutableStateOf<List<JSONObject>>(emptyList()) }
    var activityReady by remember(session.userId) { mutableStateOf(false) }
    var activityMore by remember(session.userId) { mutableStateOf(false) }
    var removeConfirm by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var ready by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    suspend fun refreshAvatar() {
        val p = api.socialProfile("avatar",session = session) as JSONObject
        canUpload = p.optString("upload_path").let { it.isNotBlank() && it != "null" }
        avatar = api.socialAvatarUrl(p.optString("avatar_path"),p.optString("version"))
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null && !busy) {
            busy = true
            scope.launch {
                try { api.uploadSocialAvatar(session,context.contentResolver,uri); refreshAvatar(); message = "عکس پروفایل ذخیره شد." }
                catch (c: CancellationException) { throw c }
                catch (_: Exception) { message = "بارگذاری عکس ناموفق بود." }
                finally { busy = false }
            }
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
    fun load() {
        if (busy) return
        busy = true
        scope.launch {
            try {
                name = (api.social("my_profile",session = session) as? JSONObject)?.optString("display_name").orEmpty()
                blocks = (api.social("my_blocks",session = session) as JSONArray).objects()
                ready = true; message = ""
                refreshAvatar()
            } catch (c: CancellationException) { throw c }
            catch (_: Exception) { message = "دریافت پروفایل ناموفق بود." }
            finally { busy = false }
        }
    }
    LaunchedEffect(session.userId) { load() }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("نام نمایشی شما در دیدگاه‌ها نمایش داده می‌شود؛ ایمیل و شماره تماس نمایش داده نمی‌شوند.")
        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        OutlinedTextField(name, { name = it.take(60) }, Modifier.fillMaxWidth(), enabled = ready && !busy, label = { Text("نام نمایشی") }, singleLine = true)
        Button(enabled = ready && !busy && name.isNotBlank(), onClick = {
            busy = true
            scope.launch {
                try { api.social("save_profile",JSONObject().put("display_name",name.trim()),session); refreshAvatar(); message = "نام نمایشی ذخیره شد." }
                catch (c: CancellationException) { throw c }
                catch (_: Exception) { message = "ذخیره نام ناموفق بود." }
                finally { busy = false }
            }
        }) { Text("ذخیره") }
        if (message.isNotBlank()) Text(message)
        if (!ready) TextButton(enabled = !busy,onClick = { load() }) { Text("تلاش مجدد") }
        HorizontalDivider()
        Text("عکس پروفایل",fontWeight = FontWeight.Bold)
        Row(verticalAlignment = Alignment.CenterVertically) {
            avatar?.let { AsyncImage(it,"عکس پروفایل",Modifier.size(64.dp).clip(CircleShape),contentScale = androidx.compose.ui.layout.ContentScale.Crop) }
            TextButton(enabled = canUpload && !busy,onClick = { picker.launch("image/*") }) { Text("انتخاب عکس") }
            if (avatar != null) TextButton(enabled = !busy,onClick = { removeConfirm = true }) { Text("حذف عکس") }
        }
        if (!canUpload) Text("ابتدا نام نمایشی را ذخیره کن.",fontSize = 12.sp)
        HorizontalDivider()
        Text("فعالیت‌های اجتماعی",fontWeight = FontWeight.Bold)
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
        Text("کاربران مسدودشده", fontWeight = FontWeight.Bold)
        if (ready && blocks.isEmpty()) Text("کاربری مسدود نشده است.")
        blocks.forEach { row ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(row.optString("display_name","کاربر پلاک"),Modifier.weight(1f))
                TextButton(enabled = !busy,onClick = {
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
