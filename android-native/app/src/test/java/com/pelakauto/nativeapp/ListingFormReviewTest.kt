package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test

class ListingFormReviewTest {
    @Test fun onlyEligibleListingsCanBeSent() {
        assertEquals("submit", listingFormReviewAction(null, null, false, null, 100))
        assertEquals("submit", listingFormReviewAction("draft", null, false, null, 100))
        assertNull(listingFormReviewAction("draft", null, true, null, 100))
        assertEquals("resubmit", listingFormReviewAction("draft", "needs_revision", true, 101, 100))
        assertNull(listingFormReviewAction("draft", "needs_revision", true, 100, 100))
        assertNull(listingFormReviewAction("draft", "needs_revision", false, null, 100))
        assertNull(listingFormReviewAction("draft", "resubmitted", true, 101, 100))
        assertNull(listingFormReviewAction("published", null, false, null, 100))
    }
}
