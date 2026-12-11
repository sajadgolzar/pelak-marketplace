package com.pelakauto.nativeapp

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28], manifest = Config.NONE)
class AccountPhoneTest {
    private val phone = "+989121234567"

    @Test fun onlyConfirmedPhoneOfExpectedOwnerCanBeDisclosed() {
        val user = JSONObject().put("id", "active").put("phone", "989121234567")
        assertNull(confirmedListingPhone(user, "active"))
        user.put("phone_confirmed_at", "2026-12-10T00:00:00Z")
        assertNull(confirmedListingPhone(user, "different"))
        assertEquals(phone, confirmedListingPhone(user, "active"))
    }

    @Test fun verifyPreflightRequiresSameOwnerAndPendingSms() {
        val user = JSONObject().put("id", "active").put("new_phone", "989121234567")
        assertNull(pendingAccountPhone(user, "active"))
        user.put("phone_change_sent_at", "2026-12-10T00:00:00Z")
        assertNull(pendingAccountPhone(user, "different"))
        assertEquals(phone, pendingAccountPhone(user, "active"))
    }

    @Test fun onlyInformedSubmissionSendsAnAssertion() {
        val privateDraft = JSONObject().listingContactAssertion(listingContactForSubmission(false, phone))
        assertFalse(privateDraft.getBoolean("seller_contact_consent"))
        assertFalse(privateDraft.has("seller_phone"))
        assertNull(listingContactForSubmission(true, null))
        assertNull(listingContactForSubmission(true, "09121234567"))
        val optedIn = JSONObject().listingContactAssertion(listingContactForSubmission(true, phone))
        assertTrue(optedIn.getBoolean("seller_contact_consent"))
        assertEquals(phone, optedIn.getString("seller_phone"))
    }
}
