package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

internal data class PublishedDescriptionRevision(
    val description: String, val proposedDescription: String?, val status: String, val rejectionReason: String? = null
)

internal fun canRequestPublishedDescription(car: Car, owner: String?): Boolean =
    !owner.isNullOrBlank() && owner == car.userId && car.listingStatus == "published"

@Composable
internal fun PublishedDescriptionAction(
    listingId: String,
    ownerId: String,
    fallbackDescription: String,
    load: suspend () -> PublishedDescriptionRevision,
    submit: suspend (String) -> PublishedDescriptionRevision
) {
    var open by rememberSaveable(listingId, ownerId) { mutableStateOf(false) }
    OutlinedButton(onClick = { open = true }, modifier = Modifier.fillMaxWidth()) { Text("ویرایش توضیحات") }
    if (!open) return
    val scope = rememberCoroutineScope()
    var revision by remember(listingId, ownerId) { mutableStateOf<PublishedDescriptionRevision?>(null) }
    var draft by rememberSaveable(listingId, ownerId) { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var retry by remember { mutableIntStateOf(0) }
    LaunchedEffect(listingId, ownerId, retry) {
        try {
            error = ""
            val fresh = load()
            revision = fresh
            if (draft == null) draft = fresh.description
        } catch (cancel: CancellationException) { throw cancel }
        catch (_: Exception) { error = "دریافت وضعیت ویرایش ممکن نشد. توضیحات قبلی تغییری نکرده است." }
    }
    val loaded = revision
    val previous = loaded?.description ?: fallbackDescription
    val text = draft ?: previous
    val pending = loaded?.status == "pending"
    val editable = loaded?.status in setOf("none", "approved", "rejected", "stale")
    val valid = text.codePointCount(0, text.length) <= 2500
    fun close() { if (!busy) { draft = null; open = false } }
    AlertDialog(
        onDismissRequest = ::close,
        title = { Text("ویرایش توضیحات آگهی") },
        text = {
            Column(Modifier.imePadding().verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("توضیحات فعلی تا تأیید مدیر در آگهی می‌ماند.")
                if (pending) {
                    Text("درخواست ویرایش در انتظار بررسی است.")
                    loaded?.proposedDescription?.takeIf { it.isNotBlank() }?.let { Text(it) }
                }
                if (loaded?.status == "rejected") loaded.rejectionReason?.takeIf { it.isNotBlank() }?.let { Text(it) }
                OutlinedTextField(text, { draft = it }, label = { Text("توضیحات") },
                    enabled = editable && !busy, isError = !valid, minLines = 4,
                    supportingText = { if (!valid) Text("حداکثر ۲۵۰۰ نویسه") })
                if (editable && text.isBlank() && previous.isNotBlank()) Text("با تأیید مدیر، توضیحات فعلی پاک می‌شود.")
                if (error.isNotBlank()) {
                    Text(error, color = MaterialTheme.colorScheme.error)
                    if (loaded == null) TextButton(onClick = { retry++ }) { Text("تلاش دوباره") }
                } else if (loaded == null) LinearProgressIndicator(Modifier.fillMaxWidth())
            }
        },
        confirmButton = {
            Button(enabled = editable && valid && !busy && text.trim() != previous.trim(),
                onClick = {
                    busy = true
                    error = ""
                    scope.launch {
                        try {
                            revision = submit(text)
                        } catch (cancel: CancellationException) { throw cancel }
                        catch (_: Exception) { error = "ارسال تغییرات تأیید نشد. توضیحات فعلی همچنان در آگهی است." }
                        finally { busy = false }
                    }
                }) { Text("ارسال برای بررسی") }
        },
        dismissButton = { TextButton(onClick = ::close, enabled = !busy) { Text("بستن") } }
    )
}
