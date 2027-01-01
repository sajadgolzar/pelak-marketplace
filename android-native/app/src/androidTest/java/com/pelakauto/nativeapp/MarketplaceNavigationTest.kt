package com.pelakauto.nativeapp

import androidx.compose.material3.MaterialTheme
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.*
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.assertDoesNotExist
import androidx.compose.ui.test.onNodeWithText
import androidx.test.core.app.ApplicationProvider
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
        compose.onNodeWithTag("market-discover-hub").performScrollToNode(hasTestTag("discover-BUSINESSES"))
        compose.onNodeWithTag("discover-BUSINESSES").performClick()
        compose.runOnIdle { check(destination == MarketplaceDestination.BUSINESSES) }
    }

    @Test fun registrationDoesNotConfuseVehicleAndOtherForms() {
        var route = 0
        compose.setContent { MaterialTheme { MarketplaceRegistrationChooser({ route = 1 }, { route = 2 }) } }
        compose.onNodeWithTag("register-category-picker").performClick()
        compose.onNodeWithTag("register-category-group-وسایل نقلیه").performClick()
        compose.onNodeWithTag("register-category-option-vehicle").performClick()
        compose.runOnIdle { check(route == 1) }
        compose.onNodeWithTag("register-category-picker").performClick()
        compose.onNodeWithTag("register-category-options").performScrollToNode(hasTestTag("register-category-group-سایر"))
        compose.onNodeWithTag("register-category-group-سایر").performClick()
        compose.onNodeWithTag("register-category-option-other").performClick()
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

    @Test fun locationSelectionIsDependentSearchableAndRequired() {
        val context=ApplicationProvider.getApplicationContext<android.content.Context>()
        val data=context.assets.open("iran-provinces-cities.json").bufferedReader().use{parseIranLocationData(it.readText())}
        var province by mutableStateOf("")
        var city by mutableStateOf("")
        compose.setContent { MaterialTheme { Column {
            RequiredLocationPicker("استان",province,data.keys.toList(),true,"province-test") {province=it;city=""}
            RequiredLocationPicker("شهر",city,data[province].orEmpty(),province.isNotBlank(),"city-test") {city=it}
        } } }
        compose.onNodeWithTag("city-test").assertIsNotEnabled()
        compose.onNodeWithTag("province-test").performClick()
        compose.onNodeWithTag("province-test-search").performTextInput("گیلان")
        compose.waitUntil(6000){province=="گیلان"}
        compose.onNodeWithTag("city-test").performClick()
        compose.onNodeWithTag("city-test-search").performTextInput("رشت")
        compose.waitUntil(6000){city=="رشت"}
        compose.runOnIdle {check(validListingLocation("ایران",province,city,data))}
        compose.onNodeWithTag("province-test").performClick()
        compose.onNodeWithTag("province-test-search").performTextInput("تهران")
        compose.waitUntil(6000){province=="تهران"}
        compose.runOnIdle {check(city=="" && !validListingLocation("ایران",province,city,data))}
    }
    @Test fun verifiedPhoneNoticeDoesNotRequestAnotherCode() {
        var phone by mutableStateOf<String?>(null)
        compose.setContent { MaterialTheme { ListingAccountContact(phone,false,false,true,true,{}) } }
        compose.onNodeWithText("حساب دارای شمارهٔ تأییدشده لازم است",substring=true).assertIsDisplayed()
        compose.runOnIdle {phone="+989000000001"}
        compose.onNodeWithText("پس از انتشار برای همه نمایش داده می‌شود",substring=true).assertIsDisplayed()
    }

    @Test fun webBridgeExplainsIndependentBrowserAccountWithDirectContinue() {
        var continued=false
        compose.setContent { MaterialTheme { MarketplaceBridgeNotice(MarketplaceDestination.GARAGE,{continued=true},{}) } }
        compose.onNodeWithText("حساب مرورگر مستقل است",substring=true).assertIsDisplayed()
        compose.onNodeWithTag("market-web-continue").performClick()
        compose.runOnIdle{check(continued)}
    }

    @Test fun everyCategoryChooserOpensItsOfficialRouteAndRetainsNativeVehicle() {
        var route:MarketplaceDestination?=null
        var vehicle=false
        compose.setContent { MaterialTheme {
            MarketplaceRegistrationChooser({vehicle=true},{route=MarketplaceDestination.REGISTER},{route=it})
        } }
        compose.onNodeWithTag("register-category-picker").performClick()
        compose.onNodeWithTag("register-category-group-وسایل نقلیه").performClick()
        compose.onNodeWithTag("register-category-option-vehicle").performClick()
        compose.runOnIdle{check(vehicle && route==null)}
        nativeRegistrationCategories.filter{it.destination!=null}.forEach { choice ->
            val destination=choice.destination!!
            val picker="register-category-picker"
            compose.onNodeWithTag(picker).performClick()
            // The group-first list is one field; searching across all groups also works.
            compose.onNodeWithTag(picker+"-search").performTextInput(choice.label.dropLast(1))
            val tag="register-category-option-"+choice.key
            compose.onNodeWithTag("register-category-options").performScrollToNode(hasTestTag(tag))
            compose.onNodeWithTag(tag).performClick()
            compose.runOnIdle{check(route==destination&&destination.url.startsWith("https://pelakauto.ir/"))}
        }
        check(nativeRegistrationCategories.none{it.destination==MarketplaceDestination.REGISTER_BUSINESS})
    }

    @Test fun categoryActionsAndNoticeCommunicateBrowserEntryAndAllowCancellation() {
        var route:MarketplaceDestination?=null
        var category by mutableStateOf(MarketplaceDestination.PROPERTY)
        var pending by mutableStateOf(false)
        var continued=false
        compose.setContent { MaterialTheme { Column {
            MarketplaceCategoryWebActions(category){route=it;pending=true}
            if(pending)MarketplaceBridgeNotice(route!!,{continued=true;pending=false},{pending=false})
        } } }
        listOf(MarketplaceDestination.PROPERTY,MarketplaceDestination.MOTOR,MarketplaceDestination.MARKET,
            MarketplaceDestination.NEWS,MarketplaceDestination.ALL).forEach { destination ->
            compose.runOnIdle{category=destination}
            compose.onNodeWithTag("category-register-web").performClick()
            compose.runOnIdle{check(route==categoryRegistrationShortcut(destination))}
            compose.onNodeWithText("بازگشت").performClick()
            compose.runOnIdle{check(!pending && !continued)}
        }
        compose.onNodeWithTag("category-filters-web").performClick()
        compose.runOnIdle{check(route==MarketplaceDestination.ALL)}
        compose.onNodeWithTag("market-web-continue").performClick()
        compose.runOnIdle{check(continued)}
    }

    @Test fun exactPrefixChoiceCanBeCommittedWithKeyboardWithoutSuggestionTap(){
        var selected by mutableStateOf("")
        compose.setContent{MaterialTheme{RequiredLocationPicker("شهر",selected,listOf("رشت","رشتخوار"),true,"exact-prefix"){selected=it}}}
        compose.onNodeWithTag("exact-prefix").performClick()
        compose.onNodeWithTag("exact-prefix-search").performTextInput("رشت")
        compose.runOnIdle{check(selected.isBlank())}
        compose.onNodeWithTag("exact-prefix-search").performImeAction()
        compose.runOnIdle{check(selected=="رشت")}
        compose.onNodeWithTag("exact-prefix-search").assertDoesNotExist()
    }
}
