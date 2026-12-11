package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.json.JSONObject

internal fun canonicalAuthPhone(value: String): String? =
    value.trim().removePrefix("+").takeIf { it.matches(Regex("[1-9][0-9]{7,14}")) }?.let { "+$it" }

internal fun confirmedListingPhone(user: JSONObject, owner: String): String? {
    if (owner.isBlank() || user.optString("id") != owner || user.isNull("phone_confirmed_at")) return null
    if (user.optString("phone_confirmed_at").isBlank()) return null
    return canonicalAuthPhone(user.optString("phone"))
}

internal fun pendingAccountPhone(user: JSONObject, owner: String): String? =
    canonicalAuthPhone(user.optString("new_phone")).takeIf {
        owner.isNotBlank() && user.optString("id") == owner && !user.isNull("phone_change_sent_at") &&
            user.optString("phone_change_sent_at").isNotBlank()
    }

internal fun listingConsentFor(confirmed: String?, accepted: String?): String? =
    confirmed?.takeIf { it == accepted && canonicalAuthPhone(it) == it }

internal fun JSONObject.listingContactAssertion(assertion: String?): JSONObject {
    require(assertion == null || canonicalAuthPhone(assertion) == assertion)
    return put("seller_contact_consent", assertion != null)
        .apply { if (assertion != null) put("seller_phone", assertion) }
}

@Composable
internal fun ListingAccountContact(
    phone: String?, consent: Boolean, loading: Boolean, error: Boolean, enabled: Boolean,
    onConsent: (Boolean) -> Unit, onRetry: () -> Unit, onVerify: () -> Unit
) {
    when {
        loading -> Text("در حال بررسی شمارهٔ حساب…", style = MaterialTheme.typography.bodySmall)
        error -> {
            Text("بررسی شمارهٔ حساب انجام نشد. پیش‌نویس هنوز قابل ذخیره است.", style = MaterialTheme.typography.bodySmall)
            TextButton(onClick = onRetry, enabled = enabled) { Text("بررسی دوبارهٔ شمارهٔ حساب") }
        }
        phone == null -> {
            Text("برای ارسال آگهی، شمارهٔ همین حساب را تأیید کن.", style = MaterialTheme.typography.bodySmall)
            OutlinedButton(onClick = onVerify, enabled = enabled) { Text("تأیید شمارهٔ حساب") }
        }
        else -> Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked = consent, onCheckedChange = onConsent, enabled = enabled)
            Text("موافقم شمارهٔ تأییدشدهٔ حسابم (\u2066$phone\u2069) پس از انتشار عمومی باشد.",
                style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
internal fun AccountPhoneDialog(
    api: PelakApi, session: PelakSession, onDismiss: () -> Unit,
    onVerified: (PelakSession) -> Boolean
) {
    val scope = rememberCoroutineScope()
    var input by remember { mutableStateOf("") }
    var requested by remember { mutableStateOf<String?>(null) }
    var otp by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    val normalized = ListingPhone.normalize(input, "IR")
    val pending = requested
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("تأیید شمارهٔ همین حساب") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (pending == null) {
                    Text("برای افزودن شماره به همین حساب، یک کد پیامکی می‌فرستیم. شماره بدون موافقتت در آگهی نمایش داده نمی‌شود.")
                    OutlinedTextField(input, { input = it.take(35) }, label = { Text("شمارهٔ حساب") },
                        placeholder = { Text("۰۹۱۲… یا ‎+۹۸…") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        singleLine = true, enabled = !busy)
                } else {
                    Text("کد پیامک‌شده به \u2066$pending\u2069 را وارد کن.")
                    OutlinedTextField(otp, { value ->
                        otp = value.mapNotNull { it.digitToIntOrNull()?.digitToChar() }.take(6).joinToString("")
                    }, label = { Text("کد ۶ رقمی") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                        singleLine = true, enabled = !busy)
                    TextButton(onClick = { requested = null; otp = ""; message = "" }, enabled = !busy) {
                        Text("تغییر شماره یا دریافت دوبارهٔ کد")
                    }
                }
                if (message.isNotBlank()) Text(message, color = MaterialTheme.colorScheme.error)
            }
        },
        confirmButton = {
            Button(enabled = !busy && (if (pending == null) normalized != null else otp.length == 6),
                onClick = {
                    val number = pending ?: normalized ?: return@Button
                    message = ""
                    busy = true
                    scope.launch {
                        try {
                            if (pending == null) {
                                api.requestAccountPhoneCode(session, number)
                                requested = number
                            } else {
                                val renewed = api.verifyAccountPhoneCode(session, number, otp)
                                if (!onVerified(renewed)) message = "حساب فعال تغییر کرده است. دوباره شمارهٔ حساب را بررسی کن."
                            }
                        } catch (cancel: CancellationException) { throw cancel }
                        catch (_: Exception) {
                            message = if (pending == null) "ارسال کد انجام نشد. شماره و اتصال اینترنت را بررسی کن."
                                else "تأیید انجام نشد. کد، شماره و حساب فعال را بررسی کن."
                        } finally { busy = false }
                    }
                }) { Text(if (busy) "در حال انجام…" else if (pending == null) "ارسال کد" else "تأیید کد") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !busy) { Text("انصراف") } }
    )
}

