package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import org.junit.Rule
import org.junit.Test

class Phase4GalleryNavigationTest {
    @get:Rule val compose = createComposeRule()

    @Test fun nextAndPreviousNavigateWithinBoundsInRtl() {
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme {
                    val pager = rememberPagerState(pageCount = { 3 })
                    Box(Modifier.size(320.dp, 200.dp)) {
                        HorizontalPager(pager) { i -> Text("page-$i") }
                        ListingGalleryNavigation(pager, Modifier.align(Alignment.Center))
                        ListingPhotoCount(pager.currentPage, 3, Modifier.align(Alignment.BottomEnd))
                    }
                }
            }
        }
        val prev = compose.onNodeWithContentDescription("عکس قبلی")
        val next = compose.onNodeWithContentDescription("عکس بعدی")
        prev.assertIsNotEnabled()
        next.performClick()
        compose.waitForIdle()
        compose.onNodeWithText("\u20662/3\u2069").assertExists()
        next.performClick()
        compose.waitForIdle()
        next.assertIsNotEnabled()
        prev.performClick()
        compose.waitForIdle()
        compose.onNodeWithText("\u20662/3\u2069").assertExists()
    }
}
