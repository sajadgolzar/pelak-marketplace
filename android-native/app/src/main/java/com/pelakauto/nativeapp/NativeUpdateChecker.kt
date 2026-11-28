package com.pelakauto.nativeapp

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

// Only our own fixed HTTPS endpoints are trusted. Metadata cannot redirect downloads to arbitrary hosts.
private const val UPDATE_MANIFEST = "https://pelakauto.ir/pelak-release.json"
private const val APK_DOWNLOAD = "https://pelakauto.ir/downloads/PELAK-Android-Latest.apk"
private data class UpdateInfo(val code: Int, val label: String, val notes: String, val required: Boolean)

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
        data.optInt("minimumVersionCode", 0) > BuildConfig.VERSION_CODE)
}

@Composable
internal fun NativeUpdateChecker(modifier: Modifier = Modifier, compactHeader: Boolean = false) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var checking by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    var update by remember { mutableStateOf<UpdateInfo?>(null) }
    var checked by remember { mutableStateOf(false) }

    fun check(manual: Boolean) {
        if (checking) return
        scope.launch {
            checking = true
            try {
                val latest = fetchUpdateInfo()
                update = if (latest.code > BuildConfig.VERSION_CODE) latest else null
                if (manual && update == null) message = "نسخه پلاک به‌روز است (نسخه ${BuildConfig.VERSION_NAME})."
            } catch (_: Exception) {
                if (manual) message = "بررسی نسخه ممکن نشد. اتصال اینترنت را بررسی کن."
            } finally { checking = false }
        }
    }

    LaunchedEffect(Unit) { if (!checked) { checked = true; check(false) } }

    TextButton(onClick = { check(true) }, enabled = !checking, modifier = modifier,
        contentPadding = if (compactHeader) PaddingValues(horizontal = 2.dp, vertical = 4.dp)
            else ButtonDefaults.TextButtonContentPadding) {
        if (compactHeader) Text(
            if (checking) "در حال بررسی…" else "بررسی\nبه‌روزرسانی",
            fontSize = 11.sp,
            color = androidx.compose.ui.graphics.Color.White,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            maxLines = 2
        ) else Text(if (checking) "در حال بررسی…" else "بررسی به‌روزرسانی")
    }

    update?.let { available ->
        AlertDialog(
            onDismissRequest = { if (!available.required) update = null },
            title = { Text("نسخه جدید پلاک آماده است") },
            text = { Text("نسخه ${available.label}\n${available.notes}\nبرای نصب، فایل APK را دریافت کن و نصب را تأیید کن.") },
            confirmButton = {
                Button(onClick = {
                    try {
                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(APK_DOWNLOAD)).addCategory(Intent.CATEGORY_BROWSABLE))
                    } catch (_: ActivityNotFoundException) {
                        message = "مرورگر برای دریافت فایل پیدا نشد."
                    }
                }) { Text("دریافت به‌روزرسانی") }
            },
            dismissButton = {
                if (!available.required) TextButton(onClick = { update = null }) { Text("بعداً") }
            }
        )
    }
    message?.let { msg ->
        AlertDialog(onDismissRequest = { message = null }, title = { Text("وضعیت به‌روزرسانی") },
            text = { Text(msg) }, confirmButton = { TextButton(onClick = { message = null }) { Text("متوجه شدم") } })
    }
}

