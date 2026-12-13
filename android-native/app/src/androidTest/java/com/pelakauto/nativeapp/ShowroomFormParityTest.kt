package com.pelakauto.nativeapp

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.LayoutDirection
import org.junit.Rule
import org.junit.Test

class ShowroomFormParityTest {
    @get:Rule val compose = createComposeRule()

    @Test fun registrationHasWebFieldsWithIndependentOptionalImagePickers() {
        var saved: ShowroomProfile? = null
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme {
                    ShowroomProfileForm("fixture", loadProfile = { null }, saveProfile = { saved = it },
                        uploadImage = { _, _ -> error("no image was selected") },
                        attachImages = { _, _ -> error("untouched images must not be changed") })
                }
            }
        }
        compose.onNodeWithText("نام نمایشی").performTextInput("نمایشگاه نمونه")
        compose.onNodeWithText("شهر فعالیت").performTextInput("رشت")
        compose.onNodeWithText("شماره کاری (اختیاری، عمومی)").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("درباره نمایشگاه (اختیاری)").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("لوگو / عکس پروفایل").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("عکس کاور نمایشگاه").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("ثبت رایگان نمایشگاه").performScrollTo().performClick()
        compose.runOnIdle { check(saved?.name == "نمایشگاه نمونه" && saved?.city == "رشت") }
        compose.onNodeWithText("نمایشگاه مجازی ساخته شد.").performScrollTo().assertIsDisplayed()
    }

    @Test fun editingOnlyTextPreservesBothStoredMediaPaths() {
        val existing = ShowroomProfile(name = "نمایشگاه نمونه", city = "رشت",
            avatarPath = "fixture/avatar-existing.jpg", coverPath = "fixture/cover-existing.jpg")
        var saved: ShowroomProfile? = null
        compose.setContent {
            MaterialTheme {
                ShowroomProfileForm("fixture", loadProfile = { existing }, saveProfile = { saved = it },
                    destination = ShowroomDestination.MANAGE,
                    uploadImage = { _, _ -> error("no image was selected") },
                    attachImages = { _, _ -> error("untouched images must not be changed") })
            }
        }
        compose.onNodeWithText("رشت").performScrollTo().performTextReplacement("انزلی")
        compose.onNodeWithText("ذخیره تغییرات").performScrollTo().performClick()
        compose.runOnIdle {
            check(saved?.city == "انزلی")
            check(saved?.avatarPath == existing.avatarPath && saved?.coverPath == existing.coverPath)
        }
    }
}
