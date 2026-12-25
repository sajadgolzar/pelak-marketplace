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
    @Test fun onlyAccountSpecificBridgeRoutesNeedAccountNotice() {
        assertEquals(setOf(MarketplaceDestination.REGISTER,MarketplaceDestination.MANAGE,MarketplaceDestination.GARAGE,MarketplaceDestination.CATEGORY_FAVORITES),
            MarketplaceDestination.entries.filter(::marketplaceWebAccountRequired).toSet())
        assertEquals("/?pelakCategoryNav=account",MarketplaceDestination.MANAGE.path)
        assertEquals("/#pelakPaymentServices",MarketplaceDestination.PAYMENT.path)
        assertEquals("/businesses/",MarketplaceDestination.BUSINESSES.path)
    }

}
