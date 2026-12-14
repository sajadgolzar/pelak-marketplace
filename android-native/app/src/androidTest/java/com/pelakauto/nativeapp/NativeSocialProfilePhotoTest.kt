package com.pelakauto.nativeapp

import android.net.Uri
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.*
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import org.junit.Rule
import org.junit.Test

class NativeSocialProfilePhotoTest {
    @get:Rule val compose = createComposeRule()

    @Test fun canSelectBeforeSavingNameAndCanThenSaveBoth() {
        var picks = 0
        var saves = 0
        compose.setContent {
            var name by remember { mutableStateOf("") }
            var photo by remember { mutableStateOf<Uri?>(null) }
            MaterialTheme {
                Column {
                    NativeSocialIdentityEditor(
                    name, { name = it }, null, photo, pickerEnabled = true, formEnabled = true,
                    nameChanged = name.isNotBlank(),
                    onPick = { picks++; photo = Uri.parse("android.resource://android/drawable/ic_menu_gallery") },
                    onClearSelection = { photo = null }, onDelete = { error("No photo to delete") },
                        onSave = { saves++ }
                    )
                }
            }
        }
        compose.onNodeWithText("انتخاب عکس").assertIsEnabled().performClick()
        compose.runOnIdle { check(picks == 1 && saves == 0) }
        compose.onNodeWithText("لغو انتخاب").assertExists()
        compose.onNodeWithContentDescription("پیش‌نمایش عکس انتخاب‌شده", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("ذخیرهٔ عکس").assertIsNotEnabled()
        compose.onNodeWithText("نام نمایشی").performTextInput("کاربر نمونه")
        compose.onNodeWithText("ذخیرهٔ نام و عکس").assertIsEnabled().performClick()
        compose.runOnIdle { check(saves == 1) }
        compose.onNodeWithText("لغو انتخاب").performClick()
        compose.onNodeWithContentDescription("پیش‌نمایش عکس انتخاب‌شده", useUnmergedTree = true).assertDoesNotExist()
    }
}
