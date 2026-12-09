package com.pelakauto.nativeapp
import org.junit.Assert.assertEquals
import org.junit.Test
class ListingPresentationTest {
    @Test fun statusesAreLocalized() {
        assertEquals("پیش‌نویس", listingStatusLabel("draft"))
        assertEquals("نیازمند اصلاح", listingStatusLabel("draft", true))
        assertEquals("در انتظار بررسی", listingStatusLabel("pending_review"))
        assertEquals("وضعیت نامشخص", listingStatusLabel("unexpected"))
    }
    @Test fun galleryOnlyWarmsAnExistingImmediateNeighbor() {
        assertEquals(null, listingPhotoNeighbor(0, 0))
        assertEquals(null, listingPhotoNeighbor(0, 1))
        assertEquals(null, listingPhotoNeighbor(-1, 7))
        assertEquals(null, listingPhotoNeighbor(7, 7))
        assertEquals(1, listingPhotoNeighbor(0, 7))
        assertEquals(4, listingPhotoNeighbor(3, 7))
        assertEquals(5, listingPhotoNeighbor(6, 7))
    }
    @Test fun photoFallbacksNeverCrossAccountOrReuseLargerTiers() {
        val path = "fixture/photo.jpg"
        assertEquals(emptyList<ListingPhotoSize>(), listingPhotoFallbacks(ListingPhotoSize.CARD))
        assertEquals(listOf(ListingPhotoSize.CARD), listingPhotoFallbacks(ListingPhotoSize.GALLERY))
        assertEquals(listOf(ListingPhotoSize.GALLERY, ListingPhotoSize.CARD), listingPhotoFallbacks(ListingPhotoSize.FULL))
        check(listingPhotoMemoryKey(path, "seller-token", ListingPhotoSize.CARD) !=
            listingPhotoMemoryKey(path, null, ListingPhotoSize.CARD))
        check(listingPhotoMemoryKey(path, "seller-token", ListingPhotoSize.CARD) !=
            listingPhotoMemoryKey(path, "another-token", ListingPhotoSize.CARD))
    }
    @Test fun mileageUsesConsistentLatinGrouping() {
        assertEquals("12,000 کیلومتر", listingMileageLabel(12000))
        assertEquals("0 کیلومتر", listingMileageLabel(0))
    }
}
