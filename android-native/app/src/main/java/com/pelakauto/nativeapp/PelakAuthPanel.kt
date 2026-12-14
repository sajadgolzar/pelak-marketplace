package com.pelakauto.nativeapp

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
internal fun PelakAuthPanel(api: PelakApi, onLogin: (PelakSession) -> Unit, lockedEmail: String? = null,
    reauth: Boolean = false) {
    // Restore a previously saved email session only; email is not offered for new app entry.
    if (reauth && !lockedEmail.isNullOrBlank()) {
        LegacySessionRecovery(api, onLogin, lockedEmail)
    } else {
        val uri = androidx.compose.ui.platform.LocalUriHandler.current
        PelakSmsLogin(
            requestCode = { api.requestSmsSignIn(it, createUser = !reauth) },
            verifyCode = { phone, code -> api.verifySmsSignIn(phone, code) },
            onLogin = onLogin,
            openLegacySite = if (reauth) null else ({ uri.openUri("https://pelakauto.ir/") })
        )
    }
}

@Composable
internal fun PelakSmsLogin(requestCode: suspend (String) -> Unit,
    verifyCode: suspend (String, String) -> PelakSession, onLogin: (PelakSession) -> Unit,
    openLegacySite: (() -> Unit)? = null) {
    val scope = rememberCoroutineScope()
    var phone by rememberSaveable { mutableStateOf("") }
    var sentTo by remember { mutableStateOf<String?>(null) }
    var token by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var problem by remember { mutableStateOf(false) }
    var resendIn by rememberSaveable { mutableIntStateOf(0) }
    val number = normalizeSmsSignInPhone(phone)
    val pending = sentTo

    LaunchedEffect(resendIn) {
        if (resendIn > 0) {
            delay(1000)
            resendIn--
        }
    }

    fun runAction(error: String, action: suspend () -> Unit) {
        if (busy) return
        busy = true
        message = ""
        problem = false
        scope.launch {
            try { action() }
            catch (cancel: CancellationException) { throw cancel }
            catch (failure: Exception) {
                problem = true
                message = if (failure.message?.contains("(429)") == true)
                    "درخواست‌ها زیاد شده. کمی بعد دوباره تلاش کن." else error
            } finally { busy = false }
        }
    }

    fun editNumber() {
        sentTo = null
        token = ""
        message = ""
        problem = false
    }

    fun send(target: String) {
        runAction("ارسال کد انجام نشد. شماره و اتصال اینترنت را بررسی کن.") {
            requestCode(target)
            sentTo = target
            token = ""
            resendIn = 60
        }
    }

    BackHandler(enabled = pending != null) { if (!busy) editNumber() }
    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("ورود به حساب پلاک", style = MaterialTheme.typography.headlineSmall)
        if (pending == null) {
            Text("شماره موبایل ایرانت رو وارد کن تا کد ورود بفرستیم.")
            OutlinedTextField(phone, { phone = it.take(24) }, enabled = !busy,
                label = { Text("شماره موبایل") }, placeholder = { Text("۰۹۱۲…") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                singleLine = true, modifier = Modifier.fillMaxWidth())
            Button(enabled = !busy && number != null && resendIn == 0,
                onClick = { number?.let { send(it) } }) { Text("دریافت کد پیامکی") }
            if (resendIn > 0) Text("برای درخواست بعدی ${resendIn} ثانیه صبر کن.")
            if (openLegacySite != null) {
                TextButton(enabled = !busy, onClick = {
                    try { openLegacySite() }
                    catch (_: Exception) { problem = true; message = "پلاک را در مرورگر باز کن: pelakauto.ir" }
                }) { Text("دسترسی به حساب قدیمی در وب‌سایت") }
            }
        } else {
            Text("کد ۶ رقمی ارسال‌شده به ‎$pending را وارد کن.")
            OutlinedTextField(token, { token = normalizeSmsSignInCode(it) }, enabled = !busy,
                label = { Text("کد ۶ رقمی") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                singleLine = true, modifier = Modifier.fillMaxWidth())
            Button(enabled = !busy && token.length == 6, onClick = {
                runAction("ورود تأیید نشد. کد یا حساب فعال را بررسی کن.") {
                    val session = verifyCode(pending, token)
                    onLogin(session)
                    token = ""
                }
            }) { Text("تأیید و ورود") }
            TextButton(enabled = !busy, onClick = ::editNumber) { Text("تغییر شماره") }
            TextButton(enabled = !busy && resendIn == 0, onClick = { send(pending) }) {
                Text(if (resendIn > 0) "ارسال دوباره پس از ${resendIn} ثانیه" else "ارسال دوبارهٔ کد")
            }
        }
        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (message.isNotBlank()) Text(message, color = if (problem) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
    }
}

private enum class AuthStep(val title: String) {
    LOGIN("بازیابی نشست همین حساب"), RECOVERY("بازیابی رمز عبور"),
    RECOVERY_CODE("کد بازیابی رمز عبور"), NEW_PASSWORD("تعیین رمز تازه")
}

@Composable
private fun LegacySessionRecovery(api: PelakApi, onLogin: (PelakSession) -> Unit, lockedEmail: String) {
    val scope = rememberCoroutineScope()
    var step by remember { mutableStateOf(AuthStep.LOGIN) }
    val email = lockedEmail
    var password by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var resetSession by remember { mutableStateOf<PelakSession?>(null) }
    var busy by remember { mutableStateOf(false) }
    var info by remember { mutableStateOf("") }
    var resendIn by remember { mutableIntStateOf(0) }
    val address = email.trim().lowercase(java.util.Locale.ROOT)
    val validEmail = android.util.Patterns.EMAIL_ADDRESS.matcher(address).matches()
    val validPassword = password.length in 8..72 && password == confirmation
    val needsCode = step == AuthStep.RECOVERY_CODE

    LaunchedEffect(resendIn) {
        if (resendIn > 0) {
            delay(1000)
            resendIn--
        }
    }

    fun goTo(next: AuthStep) {
        step = next
        password = ""
        confirmation = ""
        code = ""
        info = ""
        resetSession = null
    }

    fun submit(error: String, action: suspend () -> Unit) {
        if (busy) return
        busy = true
        info = ""
        scope.launch {
            try {
                action()
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (failure: Exception) {
                info = if (failure.message?.contains("(429)") == true)
                    "تعداد درخواست‌ها زیاد شده. کمی بعد دوباره تلاش کن." else error
            } finally {
                busy = false
            }
        }
    }

    BackHandler(enabled = step != AuthStep.LOGIN) {
        if (!busy) goTo(AuthStep.LOGIN)
    }

    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(step.title, style = MaterialTheme.typography.headlineSmall)
        if (step in listOf(AuthStep.LOGIN, AuthStep.RECOVERY)) {
            OutlinedTextField(email, {}, enabled = false, label = { Text("ایمیل") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                singleLine = true, modifier = Modifier.fillMaxWidth())
        }
        if (step in listOf(AuthStep.LOGIN, AuthStep.NEW_PASSWORD)) {
            PasswordField(password, { password = it }, "رمز عبور", !busy)
        }
        if (step == AuthStep.NEW_PASSWORD) {
            PasswordField(confirmation, { confirmation = it }, "تکرار رمز عبور", !busy)
            Text("رمز عبور باید دست‌کم ۸ نویسه داشته باشد.", style = MaterialTheme.typography.bodySmall)
        }
        if (needsCode) {
            Text("کد تأیید ایمیل را وارد کن.")
            Text(address, style = MaterialTheme.typography.bodySmall)
            OutlinedTextField(code, { input ->
                code = input.mapNotNull { it.digitToIntOrNull() }.take(6).joinToString("")
            }, enabled = !busy, label = { Text("کد ۶ رقمی") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                singleLine = true, modifier = Modifier.fillMaxWidth())
            TextButton(enabled = !busy && resendIn == 0, onClick = {
                submit("ارسال دوبارهٔ کد ناموفق بود.") {
                    api.requestPasswordReset(address)
                    resendIn = 60
                    info = "اگر درخواست معتبر باشد، کد تازه به ایمیل ارسال می‌شود."
                }
            }) { Text(if (resendIn > 0) "ارسال دوباره پس از ${resendIn} ثانیه" else "ارسال دوبارهٔ کد") }
        }

        when (step) {
            AuthStep.LOGIN -> {
                Button(enabled = !busy && validEmail && password.isNotBlank(), onClick = {
                    submit("ورود انجام نشد. ایمیل، رمز عبور و اتصال اینترنت را بررسی کن.") {
                        onLogin(api.signInWithPassword(address, password))
                    }
                }) { Text("ورود با ایمیل") }
                TextButton(enabled = !busy, onClick = { goTo(AuthStep.RECOVERY) }) { Text("فراموشی رمز عبور") }
            }
            AuthStep.RECOVERY -> Button(enabled = !busy && validEmail, onClick = {
                submit("درخواست بازیابی انجام نشد. دوباره تلاش کن.") {
                    api.requestPasswordReset(address)
                    goTo(AuthStep.RECOVERY_CODE)
                    resendIn = 60
                }
            }) { Text("ارسال کد بازیابی") }
            AuthStep.RECOVERY_CODE ->
                Button(enabled = !busy && code.length == 6, onClick = {
                    submit("کد تأیید پذیرفته نشد. کد تازه را بررسی کن.") {
                        val verified = api.verifyAccountCode(address, code, recovery = true)
                        goTo(AuthStep.NEW_PASSWORD)
                        resetSession = verified
                    }
                }) { Text("تأیید کد") }
            AuthStep.NEW_PASSWORD -> Button(enabled = !busy && validPassword && resetSession != null, onClick = {
                val verified = resetSession ?: return@Button
                submit("رمز تغییر نکرد. رمز متفاوتی وارد کن یا کد تازه بگیر.") {
                    api.updatePassword(verified, password)
                    onLogin(verified)
                }
            }) { Text("ذخیرهٔ رمز تازه") }
        }
        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (info.isNotBlank()) Text(info, color = MaterialTheme.colorScheme.primary)
        if (step != AuthStep.LOGIN) {
            TextButton(enabled = !busy, onClick = { goTo(AuthStep.LOGIN) }) { Text("بازگشت به ورود") }
        }
    }
}

@Composable
private fun PasswordField(value: String, onChange: (String) -> Unit, label: String, enabled: Boolean) {
    OutlinedTextField(value, onChange, enabled = enabled, label = { Text(label) }, singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
        visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
}
