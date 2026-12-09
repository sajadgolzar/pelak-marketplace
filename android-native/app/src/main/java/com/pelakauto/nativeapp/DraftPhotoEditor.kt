package com.pelakauto.nativeapp

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.clickable
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import coil.compose.AsyncImage

@Composable
internal fun DraftPhotoEditor(
    photos: List<DraftPhoto>, errors: Map<String, String>, jwt: String, enabled: Boolean,
    uploading: Set<String> = emptySet(),
    onRetry: (String) -> Unit = {},
    onChange: (List<DraftPhoto>) -> Unit
) {
    val context = LocalContext.current
    var replacing by rememberSaveable { mutableStateOf<String?>(null) }
    var preview by remember { mutableStateOf<DraftPhoto?>(null) }
    var notice by remember { mutableStateOf("") }
    fun retain(uri: Uri) {
        runCatching { context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
    }
    val add = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(8)) { selected ->
        val unique = selected.distinct().filterNot { uri -> photos.any { it.uri == uri } }
        val room = (8 - photos.size).coerceAtLeast(0)
        val accepted = unique.take(room)
        accepted.forEach(::retain)
        onChange(photos + accepted.map { DraftPhoto(uri = it) })
        notice = if (unique.size > room) "حداکثر ۸ عکس؛ ${unique.size - room} عکس اضافه نشد. برای تغییر انتخاب، حذف یا جایگزینی را بزن." else ""
    }
    val replace = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val id = replacing
        replacing = null
        if (uri != null && id != null) {
            retain(uri)
            onChange(photos.map {
                if (it.id != id) it else DraftPhoto(uri = uri,
                    fallbackPath = it.fallbackPath ?: it.path?.takeIf { _ -> it.uri == null })
            })
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("عکس‌ها: \u2066${photos.size}\u2069 از \u20668\u2069")
        OutlinedButton(enabled = enabled && photos.size < 8, onClick = { add.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }) {
            Text("انتخاب عکس از گالری")
        }
        if (notice.isNotBlank()) Text(notice, style = MaterialTheme.typography.bodySmall)
        photos.chunked(2).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { photo -> key(photo.id) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    var previewFailed by remember(photo.uri) { mutableStateOf(false) }
                    Box(Modifier.height(112.dp).fillMaxWidth().clickable { preview = photo },
                        contentAlignment = androidx.compose.ui.Alignment.Center) {
                        if (photo.uri != null) {
                            AsyncImage(photo.uri, "پیش‌نمایش عکس",
                                Modifier.fillMaxSize().graphicsLayer { rotationZ = photo.rotation.toFloat() },
                                contentScale = androidx.compose.ui.layout.ContentScale.Fit,
                                onSuccess = { previewFailed = false },
                                onError = { previewFailed = true })
                            if (previewFailed) Text("پیش‌نمایش در دسترس نیست", style = MaterialTheme.typography.bodySmall)
                        } else CarPhoto(photo.path, "عکس ذخیره‌شده", jwt, Modifier.fillMaxSize())
                    }
                    val active = photo.id in uploading
                    val error = errors[photo.id]
                    Text(when {
                        photo.path != null -> "بارگذاری‌شده"
                        active -> "در حال ارسال…"
                        error != null -> error
                        previewFailed -> "عکس نیاز به بررسی یا جایگزینی دارد"
                        else -> "در صف ارسال"
                    }, style = MaterialTheme.typography.bodySmall)
                    if (canRetryDraftPhoto(enabled, photo.uri != null, photo.path != null, active, error != null)) {
                        TextButton(onClick = { onRetry(photo.id) }) { Text("تلاش مجدد") }
                    }
                    Row {
                        TextButton(enabled = enabled, onClick = { onChange(photos.filterNot { it.id == photo.id }) }) { Text("× حذف") }
                        TextButton(enabled = enabled, onClick = {
                            replacing = photo.id
                            replace.launch(arrayOf("image/*"))
                        }) { Text("جایگزینی") }
                    }
                    if (photo.path == null && photo.fallbackPath != null) {
                        TextButton(enabled = enabled, onClick = {
                            onChange(photos.map {
                                if (it.id == photo.id) DraftPhoto(path = photo.fallbackPath) else it
                            })
                        }) { Text("حفظ عکس قبلی") }
                    }
                    if (photo.uri != null && photo.path == null) TextButton(enabled = enabled && photo.id !in uploading, onClick = {
                        onChange(photos.map { if (it.id == photo.id) DraftPhoto(uri = it.uri, rotation = (it.rotation + 90) % 360, fallbackPath = it.fallbackPath) else it })
                    }) { Text("چرخش ۹۰ درجه") }
                }
                } }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
        if (preview != null) Dialog(onDismissRequest = { preview = null }) {
            val photo = preview!!
            Surface {
                Column(Modifier.padding(12.dp)) {
                    if (photo.uri != null) AsyncImage(photo.uri, "پیش‌نمایش",
                        Modifier.fillMaxWidth().height(380.dp).graphicsLayer { rotationZ = photo.rotation.toFloat() },
                        contentScale = androidx.compose.ui.layout.ContentScale.Fit)
                    else CarPhoto(photo.path, "پیش‌نمایش", jwt, Modifier.fillMaxWidth().height(380.dp),
                        androidx.compose.ui.layout.ContentScale.Fit)
                    TextButton(onClick = { preview = null }) { Text("بستن") }
                }
            }
        }
    }
}
