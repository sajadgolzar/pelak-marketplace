package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test
import java.net.URI

class MarketplaceDestinationTest {
    @Test fun allDestinationsUseOfficialHttpsWithoutTokens() {
        MarketplaceDestination.entries.forEach {
            val url = URI(it.url)
            assertEquals("https", url.scheme)
            assertEquals("pelakauto.ir", url.host)
            assertNull(url.userInfo)
            assertFalse(it.url.contains("token", ignoreCase = true))
        }
        assertEquals(marketplaceCategories.size, marketplaceCategories.distinct().size)
        assertTrue(MarketplaceDestination.GARAGE.url.endsWith("/?pelakView=garage"))
        assertTrue(MarketplaceDestination.REGISTER.url.endsWith("/?pelakCategoryNav=register"))
    }
}
