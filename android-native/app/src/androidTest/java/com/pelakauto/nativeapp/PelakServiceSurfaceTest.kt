package com.pelakauto.nativeapp
import androidx.compose.runtime.*
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import org.junit.Rule
import org.junit.Test
class PelakServiceSurfaceTest {
    @get:Rule val compose=createComposeRule()
    @Test fun tabsAreStableAndOnlyExposeVerifiedSurface(){
        var selected by mutableStateOf(PelakServiceTab.MARKET);var opened=0
        compose.setContent{MaterialTheme{Column{PelakServiceTabs(selected,{selected=it},{opened++});if(selected!=PelakServiceTab.MARKET)PelakServicePanel(selected,{selected=PelakServiceTab.MARKET},{opened++})}}}
        compose.onNodeWithTag("pelak-service-MARKET").assertIsSelected()
        compose.onNodeWithTag("pelak-service-TAXI").performClick().assertIsSelected()
        compose.onNodeWithText("درخواست سفر و پرداخت واقعی هنوز فعال نیست",substring=true).assertIsDisplayed()
        compose.onNodeWithTag("pelak-service-FOOD").performClick().assertIsSelected()
        compose.onNodeWithText("ثبت سفارش و پرداخت واقعی هنوز فعال نیست",substring=true).assertIsDisplayed()
        compose.onNodeWithTag("pelak-service-MAP").performClick().assertIsSelected()
        compose.runOnIdle{check(opened==1)} // Direct on first tab tap; button remains a fallback.
        compose.onNodeWithText("بازگشت به آگهی‌ها").performClick();compose.onNodeWithTag("pelak-service-MARKET").assertIsSelected()
    }
}
