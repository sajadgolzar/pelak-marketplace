package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test

class Phase4ListingShareTest {
    @Test fun shareUsesCanonicalDetailAndKeepsUsefulListingFacts() {
        val listing = Car("9D17D1AA-D6FB-4546-B116-A9E14013EA60", "seller",
            "آگهی نمونه", "Toyota", "Camry", "", 2020, 1000, "1000",
            false, "IRR", "ایران", "رشت", "", "ready",
            "published", emptyList(), "")
        val text = nativeListingShareText(listing)
        assertTrue(text.contains("آگهی نمونه"))
        assertTrue(text.contains("Toyota Camry"))
        assertTrue(text.contains("سال ساخت: 2020"))
        assertTrue(text.contains("کارکرد: 1,000"))
        assertTrue(text.contains("موقعیت: رشت، ایران"))
        assertTrue(text.endsWith("https://pelakauto.ir/ads/9d17d1aa-d6fb-4546-b116-a9e14013ea60/"))
        assertFalse(text.contains("src=share"))
    }
}
