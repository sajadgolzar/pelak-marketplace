package com.pelakauto.nativeapp

import android.content.ActivityNotFoundException
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

// Only our own fixed HTTPS endpoints are trusted. Metadata cannot redirect downloads to arbitrary hosts.
private const val UPDATE_MANIFEST = "https://pelakauto.ir/pelak-release.json"
private data class UpdateInfo(val code: Int, val label: String, val notes: String, val required: Boolean, val apkUrl: String)

internal suspend fun loadPelakRelease(): JSONObject = withContext(Dispatchers.IO) {
    val conn = URL(UPDATE_MANIFEST + "?fresh=" + System.currentTimeMillis()).openConnection() as HttpURLConnection
    try {
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        conn.instanceFollowRedirects = false
        conn.useCaches = false
        conn.setRequestProperty("Cache-Control", "no-cache, no-store, max-age=0")
        if (conn.responseCode != 200) throw IllegalStateException("HTTP ${conn.responseCode}")
        val body = conn.inputStream.bufferedReader().use { it.readText() }
        JSONObject(body)
    } finally { conn.disconnect() }
}

private suspend fun fetchUpdateInfo(): UpdateInfo {
    val data = loadPelakRelease().getJSONObject("android")
    return UpdateInfo(data.getInt("versionCode"), data.optString("versionName"), data.optString("notes"),
        data.optInt("minimumVersionCode", 0) > BuildConfig.VERSION_CODE,
        PelakUpdateFiles.trustedUrl(data.getString("apkUrl")))
}

@Composable
internal fun NativeUpdateChecker(modifier: Modifier = Modifier, compactHeader: Boolean = false,headerDarkText:Boolean=false) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var checking by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    var update by remember { mutableStateOf<UpdateInfo?>(null) }
    var availableUpdate by remember { mutableStateOf<UpdateInfo?>(null) }
    var checked by remember { mutableStateOf(false) }
    var downloading by remember { mutableStateOf(false) }
    var progress by remember { mutableStateOf<Int?>(null) }

    fun check(manual: Boolean) {
        if (checking || downloading) return
        checking = true
        scope.launch {
            try {
                val latest = fetchUpdateInfo()
                require(latest.code > 0) { "Invalid Android release" }
                availableUpdate = latest.takeIf { it.code > BuildConfig.VERSION_CODE }
                // Startup checks never interrupt browsing, forms or image selection.
                update = if (manual) availableUpdate else null
                if (manual && availableUpdate == null) message = if (latest.code == BuildConfig.VERSION_CODE)
                    "نسخه پلاک به‌روز است (نسخه ${BuildConfig.VERSION_NAME})."
                else "فایل انتشار هنوز هماهنگ نشده است؛ دوباره بررسی کنید."
            } catch (cancel: CancellationException) { throw cancel }
            catch (_: Exception) {
                availableUpdate = null
                update = null
                if (manual) message = "بررسی نسخه ممکن نشد. اتصال اینترنت را بررسی کن."
            } finally { checking = false }
        }
    }

    LaunchedEffect(Unit) { if (!checked) { checked = true; PelakUpdateFiles.cleanupInstalled(context); check(false) } }

    TextButton(onClick = { check(true) }, enabled = !checking && !downloading, modifier = modifier,
        contentPadding = if (compactHeader) PaddingValues(horizontal = 2.dp, vertical = 4.dp)
            else ButtonDefaults.TextButtonContentPadding) {
        if (compactHeader) Text(
            if (checking) "در حال بررسی…" else if (availableUpdate != null) "نسخه جدید\nآماده است" else "بررسی\nبه‌روزرسانی",
            fontSize = 11.sp,
            color=if(headerDarkText)androidx.compose.ui.graphics.Color(0xFF11243D) else androidx.compose.ui.graphics.Color.White,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            maxLines = 2
        ) else Text(if (checking) "در حال بررسی…" else if (availableUpdate != null) "نسخه جدید آماده است" else "بررسی به‌روزرسانی")
    }

    update?.let { available ->
        AlertDialog(
            onDismissRequest = { if (!available.required && !downloading) update = null },
            title = { Text("نسخه جدید پلاک آماده است") },
            text = { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("نسخه ${available.label}\n${available.notes}\nفایل در فضای موقت پلاک ذخیره می‌شود. نصب فقط با تأیید شما انجام می‌شود.")
                if (downloading) {
                    LinearProgressIndicator(Modifier.fillMaxWidth())
                    Text(progress?.let { "دریافت فایل: $it٪" } ?: "در حال بررسی و دریافت فایل…")
                }
            } },
            confirmButton = {
                Button(enabled = !downloading, onClick = {
                    if (!downloading) {
                        downloading = true; progress = null
                        scope.launch {
                            try {
                                val apk = PelakUpdateFiles.download(context, available.code, available.apkUrl) { progress = it }
                                if (PelakUpdateFiles.install(context, apk)) {
                                    update = null
                                } else message = "اجازه نصب از پلاک را در تنظیمات اندروید فعال کن، سپس دوباره دریافت به‌روزرسانی را بزن. فایل سالم دوباره دانلود نمی‌شود."
                            } catch (cancel: CancellationException) { throw cancel }
                            catch (_: ActivityNotFoundException) { message = "نصب‌کننده اندروید در دسترس نیست." }
                            catch (e: IllegalStateException) { message = e.message ?: "دریافت فایل ناموفق بود." }
                            catch (_: Exception) { message = "دریافت یا نصب فایل ناموفق بود. اینترنت را بررسی کن و دوباره تلاش کن." }
                            finally { downloading = false; progress = null }
                        }
                    }
                }) { Text(if (downloading) "در حال دریافت…" else "دریافت و نصب") }
            },
            dismissButton = {
                if (!available.required) TextButton(enabled = !downloading, onClick = { update = null }) { Text("بعداً") }
            }
        )
    }
    message?.let { msg ->
        AlertDialog(onDismissRequest = { message = null }, title = { Text("وضعیت به‌روزرسانی") },
            text = { Text(msg) }, confirmButton = { TextButton(onClick = { message = null }) { Text("متوجه شدم") } })
    }
}

