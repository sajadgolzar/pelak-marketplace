package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test

class ListingVisibilityTest {
    private fun car(condition: VehicleCondition = VehicleCondition(), mileage: Int? = null, year: Int = 0) = Car(
        id = "test", userId = "test", title = "test", make = "", model = "", trim = "", year = year,
        mileageKm = mileage, price = null, priceNegotiable = false, currency = "IRR", country = "", city = "",
        description = "", vehicleStatus = "", listingStatus = "published", imagePaths = emptyList(),
        sellerPhone = "", condition = condition
    )
    @Test fun missingFieldsDoNotRender() {
        assertTrue(visibleListingSpecs(car()).isEmpty())
        assertTrue(visibleListingSpecs(car(VehicleCondition(body = "unknown", technical = "unknown", comprehensive = "unknown"))).isEmpty())
        listOf(null, "", " ", "—", "نامشخص", "ثبت نشده", "unknown").forEach { assertFalse(listingHasValue(it)) }
    }
    @Test fun actualValuesArePreserved() {
        val fields = visibleListingSpecs(car(VehicleCondition(engineCc = 2500, body = "minor_paint", thirdParty = "none"), 0, 2021)).toMap()
        assertEquals(5, fields.size)
        assertEquals("ندارد", fields["بیمه شخص ثالث"])
        assertTrue(fields.getValue("کارکرد").startsWith("0 "))
        assertTrue(listingHasValue("قیمت توافقی"))
        assertTrue(listingHasValue("0"))
    }
}
