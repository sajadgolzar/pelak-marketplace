package com.pelakauto.nativeapp

import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class PublicShowroomTickerUiTest {
    @get:Rule val compose = createComposeRule()

    @Test fun approvedCardOpensExactlyItsPublicProfile() {
        var opened: String? = null
        compose.setContent {
            MaterialTheme {
                PublicShowroomTicker(listOf(PublicShowroomCard("one-approved", "نمایشگاه نمونه", "رشت"))) {
                    opened = publicShowroomPage(it.slug)
                }
            }
        }
        // Missing or failed photo does not remove the fixed space or break the card.
        compose.onNodeWithTag("showroom-avatar-slot", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("نمایشگاه نمونه · رشت").performClick()
        compose.runOnIdle { assertEquals("https://pelakauto.ir/?showroom=one-approved", opened) }
        compose.onNodeWithText("توقف حرکت").assertDoesNotExist()
    }

    @Test fun populatedStripHasNoSideControls() {
        compose.setContent {
            MaterialTheme {
                PublicShowroomTicker(listOf(
                    PublicShowroomCard("one-approved", "نمایشگاه اول"),
                    PublicShowroomCard("two-approved", "نمایشگاه دوم")
                )) {}
            }
        }
        compose.onNodeWithText("نمایشگاه‌ها").assertDoesNotExist()
        compose.onNodeWithText("توقف حرکت").assertDoesNotExist()
        compose.onNodeWithText("ادامه حرکت").assertDoesNotExist()
    }

    @Test fun noBackgroundOrLabelWhenDirectoryIsEmpty() {
        compose.setContent { MaterialTheme { PublicShowroomTicker(emptyList()) {} } }
        compose.onNodeWithText("نمایشگاه‌ها").assertDoesNotExist()
    }
}
