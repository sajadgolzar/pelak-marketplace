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
        assertEquals(setOf(MarketplaceDestination.REGISTER,MarketplaceDestination.MANAGE,MarketplaceDestination.MY_LISTINGS,MarketplaceDestination.GARAGE,MarketplaceDestination.CATEGORY_FAVORITES) + categoryRegistrationDestinations,
            MarketplaceDestination.entries.filter(::marketplaceWebAccountRequired).toSet())
        assertEquals("/?pelakCategoryNav=account",MarketplaceDestination.MANAGE.path)
        assertEquals("/#pelakPaymentServices",MarketplaceDestination.PAYMENT.path)
        assertEquals("/businesses/",MarketplaceDestination.BUSINESSES.path)
        assertEquals("/pelak-map/",MarketplaceDestination.MAP.path)
        assertEquals("/?pelakGeo=1",MarketplaceDestination.MAP_PICKER.path)
        assertFalse(marketplaceWebAccountRequired(MarketplaceDestination.MAP))
    }

    @Test fun categoryRegistrationUsesExistingExactPublicRoutes() {
        assertEquals(listOf("/property/","/motorcycles/","/parts/","/wanted-cars/","/services/?section=services",
            "/services/?section=goods","/newspaper/","/newspaper/?section=jobs","/newspaper/?section=lost_items",
            "/newspaper/?section=lost_documents","/newspaper/?section=roommates","/businesses/?register=1"),
            categoryRegistrationDestinations.map { it.path })
        assertTrue(categoryRegistrationDestinations.all(::marketplaceWebAccountRequired))
        assertTrue(categoryRegistrationDestinations.filter{it!=MarketplaceDestination.REGISTER_BUSINESS}
            .all { categoryRegistrationPathHint(it)?.contains("دکمهٔ ثبت آگهی")==true })
        assertEquals(MarketplaceDestination.REGISTER_PROPERTY,categoryRegistrationShortcut(MarketplaceDestination.PROPERTY))
        assertEquals(MarketplaceDestination.REGISTER,categoryRegistrationShortcut(MarketplaceDestination.ALL))
    }
}
