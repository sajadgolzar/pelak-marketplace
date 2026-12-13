package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import org.junit.Rule
import org.junit.Test

class OwnerListingManagementTest {
    @get:Rule val compose = createComposeRule()

    private val car = Car(
        "fixture-listing", "fixture-seller", "هوندا سیویک", "Honda", "Civic", "EX",
        2017, 66000, "80000000000", false, "IRR", "ایران", "رشت", "",
        "ready", "published", emptyList(), "+989120000000"
    )

    @Test fun ownerCardOpensManagementWithoutSellerContactAndKeepsActionsReachable() {
        val session = PelakSession("fixture-token", car.userId, "fixture@example.invalid", "fixture-refresh", Long.MAX_VALUE)
        var details by mutableStateOf(false)
        val operations = mutableListOf<String>()
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                Box(Modifier.width(320.dp)) {
                    MaterialTheme {
                        if (details) {
                            if (showListingSellerContact(car, session.userId)) Text("تماس با فروشنده")
                            OwnerListingManagement(car, session.userId, false, false,
                                { operations += "edit" }, { operations += "renew" }, { operations += "cancel" })
                        } else CarRow(car, session, ownerPreview = true, onClick = { details = true })
                    }
                }
            }
        }
        compose.onNodeWithText("مدیریت آگهی").assertIsDisplayed().performClick()
        compose.onNodeWithText("تماس با فروشنده").assertDoesNotExist()
        compose.onNodeWithText("ویرایش آگهی").assertIsDisplayed().performClick()
        compose.onNodeWithText("تمدید آگهی").assertDoesNotExist()
        compose.onNodeWithText("عملیات").performClick()
        compose.onNodeWithText("تمدید آگهی").assertIsDisplayed().performClick()
        compose.onNodeWithText("عملیات").performClick()
        compose.onNodeWithText("لغو آگهی").assertIsDisplayed().performClick()
        compose.runOnIdle { check(operations == listOf("edit", "renew", "cancel")) }
    }

    @Test fun sellerContactIsUnchangedForVisitorsAndManagementRequiresMatchingAccount() {
        check(showListingSellerContact(car, null))
        check(showListingSellerContact(car, ""))
        check(showListingSellerContact(car, "other-account"))
        check(!showListingSellerContact(car.copy(listingStatus = "draft"), "other-account"))
        check(!showListingSellerContact(car.copy(sellerPhone = ""), "other-account"))
        check(!canManageOwnerListing(car.copy(userId = ""), ""))
        compose.setContent {
            MaterialTheme {
                OwnerListingManagement(car, "other-account", false, false,
                    { error("unexpected edit") }, { error("unexpected renew") }, { error("unexpected cancel") })
            }
        }
        compose.onNodeWithText("عملیات").assertDoesNotExist()
        compose.onNodeWithText("ویرایش آگهی").assertDoesNotExist()
    }
}
