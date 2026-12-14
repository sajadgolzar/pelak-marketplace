package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test

class SmsSignInTest {
    @Test fun normalizesSupportedIranianMobileFormats() {
        for (input in listOf("۰۹۱۲۱۲۳۴۵۶۷", "٠٩١٢١٢٣٤٥٦٧", "+98 912-123-4567", "00989121234567", "9121234567"))
            assertEquals("+989121234567", normalizeSmsSignInPhone(input))
    }

    @Test fun rejectsLettersOtherCountriesAndLandlines() {
        for (input in listOf("a09121234567", "+971501234567", "02112345678", "0912123456", ""))
            assertNull(normalizeSmsSignInPhone(input))
    }

    @Test fun codeNormalizesPersianAndArabicDigits() {
        assertEquals("123456", normalizeSmsSignInCode("۱۲٣ ۴ ٥۶۷"))
    }

    @Test fun reportEmailIsOptionalAndFitsMessageLimit() {
        assertEquals("خطا", supportReportText("خطا", ""))
        assertEquals("تصویر پیوست\n\nایمیل پاسخ: owner@example.test", supportReportText("", " owner@example.test "))
        val capped = supportReportText("x".repeat(3000), "owner@example.test")
        assertEquals(3000, capped.length)
        assertTrue(capped.endsWith("owner@example.test"))
    }
}
