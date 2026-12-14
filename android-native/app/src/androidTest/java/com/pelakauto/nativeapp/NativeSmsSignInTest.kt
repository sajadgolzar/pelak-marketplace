package com.pelakauto.nativeapp

import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import org.junit.Rule
import org.junit.Test

class NativeSmsSignInTest {
    @get:Rule val compose = createComposeRule()

    @Test fun defaultsToSmsAndPersistsOnlyVerifiedSession() {
        var sent: String? = null
        var signedIn: PelakSession? = null
        val fixture = PelakSession("mock-access", "mock-owner", "", "mock-refresh", 0L)
        compose.setContent {
            MaterialTheme {
                PelakSmsLogin(requestCode = { sent = it }, verifyCode = { phone, code ->
                    check(phone == "+989121234567" && code == "123456")
                    fixture
                }, onLogin = { signedIn = it })
            }
        }
        compose.onNodeWithText("ایمیل").assertDoesNotExist()
        compose.onNodeWithText("شماره موبایل").performTextInput("۰۹۱۲۱۲۳۴۵۶۷")
        compose.onNodeWithText("دریافت کد پیامکی").performScrollTo().performClick()
        compose.onNodeWithText("کد ۶ رقمی").assertExists()
        compose.runOnIdle { check(sent == "+989121234567" && signedIn == null) }
        compose.onNodeWithText("کد ۶ رقمی").performTextInput("۱۲۳۴۵۶")
        compose.onNodeWithText("تأیید و ورود").performScrollTo().performClick()
        compose.runOnIdle { check(signedIn == fixture) }
    }
}
