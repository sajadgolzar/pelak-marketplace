package com.pelakauto.nativeapp

import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.isDisplayed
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
                PublicShowroomTicker(listOf(PublicShowroomCard("one-approved", "نمایشگاه نمونه", "رشت")), motionAllowedForTest = true) {
                    opened = publicShowroomPage(it.slug)
                }
            }
        }
        // Missing or failed photo does not remove the fixed space or break the card.
        compose.onNodeWithTag("showroom-avatar-slot", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("نمایشگاه نمونه · رشت").performClick()
        compose.runOnIdle { assertEquals("https://pelakauto.ir/?showroom=one-approved", opened) }
        compose.onNodeWithContentDescription("توقف حرکت").assertExists()
        compose.onNodeWithContentDescription("توقف حرکت").performClick()
        compose.onNodeWithContentDescription("ادامه حرکت").assertExists()
    }

    @Test fun populatedStripDoesNotHaveLegacySideLabels() {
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

    @Test fun rotatesPastIntroWrapsAndRespectsPause() {
        compose.setContent {
            MaterialTheme {
                PublicShowroomTicker(listOf(
                    PublicShowroomCard("one-approved", "نمایشگاه اول"),
                    PublicShowroomCard("two-approved", "نمایشگاه دوم"),
                    PublicShowroomCard("three-approved", "نمایشگاه سوم")
                ), motionAllowedForTest = true) {}
            }
        }
        fun waitFor(name: String) {
            compose.waitUntil(10_000) { compose.onNodeWithText(name).isDisplayed() }
        }
        waitFor("نمایشگاه اول")
        waitFor("نمایشگاه دوم")
        waitFor("نمایشگاه سوم")
        waitFor("نمایشگاه اول")
        compose.onNodeWithContentDescription("توقف حرکت").performClick()
        compose.onNodeWithContentDescription("ادامه حرکت").assertExists()
        // Stay paused for a full rotation interval, not just for a single animation frame.
        Thread.sleep(6_000)
        check(compose.onNodeWithText("نمایشگاه اول").isDisplayed())
        compose.onNodeWithContentDescription("ادامه حرکت").performClick()
        waitFor("نمایشگاه دوم")
    }

    @Test fun noBackgroundOrLabelWhenDirectoryIsEmpty() {
        compose.setContent { MaterialTheme { PublicShowroomTicker(emptyList()) {} } }
        compose.onNodeWithText("نمایشگاه‌ها").assertDoesNotExist()
    }
}
