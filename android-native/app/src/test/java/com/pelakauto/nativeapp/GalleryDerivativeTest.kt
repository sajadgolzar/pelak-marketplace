package com.pelakauto.nativeapp
import org.junit.Assert.*
import org.junit.Test
class GalleryDerivativeTest {
    @Test fun previewUsesExactIndexAndOriginalRemainsUntransformed() {
        val id="12345678-1234-4234-8234-123456789abc"
        for(category in listOf(false,true)){
            val full=publicListingPhotoRelay(id,category,3,false)!!
            val preview=publicListingPhotoRelay(id,category,3,false,640)!!
            assertTrue(full.endsWith("?relay=1&photo=4"))
            assertEquals(full+"&preview=640&card=1",preview)
        }
        val path="$id/photo.jpg"
        assertNotEquals(listingPhotoDiskKey(path,null,ListingPhotoSize.GALLERY),listingPhotoDiskKey(path,null,ListingPhotoSize.FULL))
        assertNotEquals(listingPhotoDiskKey(path,null,ListingPhotoSize.GALLERY,"category"),listingPhotoDiskKey(path,null,ListingPhotoSize.GALLERY))
        assertNotEquals(listingPhotoDiskKey(path,"owner",ListingPhotoSize.GALLERY),listingPhotoDiskKey(path,null,ListingPhotoSize.GALLERY))
    }
}
