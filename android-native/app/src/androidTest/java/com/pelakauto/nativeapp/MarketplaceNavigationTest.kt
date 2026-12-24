package com.pelakauto.nativeapp

import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.hasTestTag
import org.junit.Rule
import org.junit.Test

class MarketplaceNavigationTest {
    @get:Rule val compose = createComposeRule()

    @Test fun categoriesAreVisibleAndSelectRealDestination() {
        var selected: MarketplaceDestination? = null
        compose.setContent { MaterialTheme { MarketplaceCategoryGrid { selected = it } } }
        marketplaceCategories.forEach { destination ->
            compose.onNodeWithTag("market-" + destination.name).assertIsDisplayed()
        }
        compose.onNodeWithTag("market-PROPERTY").performClick()
        compose.runOnIdle { check(selected == MarketplaceDestination.PROPERTY) }
    }

    @Test fun toolsAreGroupedAndRouteToActualFeatures() {
        var destination: MarketplaceDestination? = null
        var native = false
        compose.setContent { MaterialTheme {
            MarketplaceDiscoverHub({ native = true }, {}, { destination = it })
        } }
        compose.onNodeWithTag("discover-native").performClick()
        compose.runOnIdle { check(native) }
        compose.onNodeWithTag("market-discover-hub").performScrollToNode(hasTestTag("discover-GARAGE"))
        compose.onNodeWithTag("discover-GARAGE").performClick()
        compose.runOnIdle { check(destination == MarketplaceDestination.GARAGE) }
    }

    @Test fun registrationDoesNotConfuseVehicleAndOtherForms() {
        var route = 0
        compose.setContent { MaterialTheme { MarketplaceRegistrationChooser({ route = 1 }, { route = 2 }) } }
        compose.onNodeWithTag("register-native-vehicle").performClick()
        compose.runOnIdle { check(route == 1) }
        compose.onNodeWithTag("register-web-categories").performClick()
        compose.runOnIdle { check(route == 2) }
    }
    @Test fun categoryCardReusesReferenceCardWithoutVehicleOnlyActions() {
        val listing = NativeMarketAd("12345678-1234-4234-8234-123456789abc","services","نقاشی سیاه قلم",
            "رشت",emptyMap(),null,"offer",emptyList(),null)
        var opened = false
        compose.setContent { MaterialTheme {
            NativeFeedCard(listing.cardPresentation(),null,false,false,false,null,null,{}, {},{opened=true},
                marketMedia = { NativeCategoryGallery(listing,PelakApi()) {opened=true} },
                marketShare = {}, marketDetailLabel = "مشاهده آگهی کامل · وب")
        } }
        compose.onNodeWithTag("feed-card-"+listing.id).assertIsDisplayed()
        compose.onNodeWithTag("open-listing-"+listing.id).performClick()
        compose.runOnIdle {check(opened)}
    }
    @Test fun categoryNativeDetailUsesOnlyValidatedPublicContact() {
        val listing=NativeMarketAd("12345678-1234-4234-8234-123456789abc","property","ملک آزمایشی",
            "رشت",mapOf("نوع ملک" to "آپارتمان","private_number" to "do-not-show"),"1500000000","offer",emptyList(),null)
        var contact:Pair<String,Boolean>?=null
        compose.setContent { MaterialTheme {NativeMarketDetail(listing,PelakApi(),{},contactLoader={"+989000000001"},onDial={phone,sms->contact=phone to sms})} }
        compose.onNodeWithTag("market-native-detail").assertIsDisplayed()
        compose.onNodeWithTag("market-contact-dial").performClick()
        compose.runOnIdle {check(contact==("+989000000001" to false)); check(marketDetailFacts(listing).single().first=="نوع ملک")}
        compose.onNodeWithTag("market-contact-sms").performClick()
        compose.runOnIdle {check(contact==("+989000000001" to true))}
    }

}
