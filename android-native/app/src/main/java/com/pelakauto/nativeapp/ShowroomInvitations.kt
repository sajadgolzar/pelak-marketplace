package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONArray
import java.util.UUID

internal data class ShowroomInvitation(val dealerId: String, val name: String, val role: String)

internal fun parseShowroomInvitations(raw: String): List<ShowroomInvitation> {
    val items = JSONArray(raw)
    return List(items.length()) { index ->
        val item = items.getJSONObject(index)
        val id = item.getString("dealer_id")
        require(UUID.fromString(id).toString().equals(id, ignoreCase = true))
        ShowroomInvitation(id, item.getString("business_name"), item.getString("role"))
    }.distinctBy { it.dealerId }
}

@Composable
internal fun ShowroomInvitationsPage(api: PelakApi, session: PelakSession) {
    val scope = rememberCoroutineScope()
    val uri = LocalUriHandler.current
    var items by remember(session.userId) { mutableStateOf<List<ShowroomInvitation>>(emptyList()) }
    var loading by remember(session.userId) { mutableStateOf(true) }
    var loadError by remember(session.userId) { mutableStateOf(false) }
    var refresh by remember(session.userId) { mutableIntStateOf(0) }
    var confirmation by remember(session.userId) { mutableStateOf<ShowroomInvitation?>(null) }
    var accepting by remember(session.userId) { mutableStateOf(false) }
    var status by remember(session.userId) { mutableStateOf("") }

    LaunchedEffect(session.userId, session.email, refresh) {
        if (session.email.isBlank()) return@LaunchedEffect
        loading = true
        loadError = false
        try {
            items = api.showroomInvitations(session)
        } catch (cancel: CancellationException) {
            throw cancel
        } catch (_: Exception) {
            loadError = true
        } finally {
            loading = false
        }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (session.email.isBlank()) {
            Text("دعوت‌نامه‌ها به ایمیل تأییدشدهٔ حساب فرستاده می‌شوند. اگر دعوت‌نامه‌ای به ایمیلت رسیده، با همان حساب ایمیلی در سایت پلاک وارد شو و از منو «دعوت به همکاری» را باز کن.")
            OutlinedButton(onClick = { uri.openUri("https://pelakauto.ir/") }) { Text("باز کردن سایت پلاک") }
        } else {
            if (status.isNotBlank()) Text(status)
            when {
                loading -> LinearProgressIndicator(Modifier.fillMaxWidth())
                loadError -> {
                    Text("دعوت‌نامه‌ها بارگذاری نشدند.")
                    OutlinedButton(onClick = { refresh++ }) { Text("تلاش مجدد") }
                }
                items.isEmpty() -> Text("دعوت‌نامهٔ همکاری فعالی برای این حساب نیست.")
                else -> items.forEach { invite ->
                    val role = when (invite.role) {
                        "manager", "admin" -> "مدیر"
                        "editor" -> "ویرایشگر"
                        "staff" -> "همکار"
                        else -> "عضو تیم"
                    }
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(invite.name, style = MaterialTheme.typography.titleMedium)
                            Text(role)
                            OutlinedButton(enabled = !accepting, onClick = { confirmation = invite }) {
                                Text("پذیرش دعوت")
                            }
                        }
                    }
                }
            }
        }
    }
    confirmation?.let { invite ->
        AlertDialog(onDismissRequest = { if (!accepting) confirmation = null },
            title = { Text("پذیرش دعوت همکاری") },
            text = { Text("با پذیرش دعوت، به تیم «${invite.name}» می‌پیوندی.") },
            dismissButton = { TextButton(enabled = !accepting, onClick = { confirmation = null }) { Text("انصراف") } },
            confirmButton = {
                Button(enabled = !accepting, onClick = {
                    if (accepting) return@Button
                    accepting = true
                    status = ""
                    scope.launch {
                        try {
                            api.acceptShowroomInvitation(session, invite.dealerId)
                            items = items.filterNot { it.dealerId == invite.dealerId }
                            status = "دعوت همکاری پذیرفته شد."
                            refresh++
                        } catch (cancel: CancellationException) {
                            throw cancel
                        } catch (_: Exception) {
                            status = "پذیرش تأیید نشد. دعوت‌نامه‌ها را تازه‌سازی کن."
                            refresh++
                        } finally {
                            confirmation = null
                            accepting = false
                        }
                    }
                }) { Text(if (accepting) "در حال پذیرش…" else "پذیرش") }
            })
    }
}
