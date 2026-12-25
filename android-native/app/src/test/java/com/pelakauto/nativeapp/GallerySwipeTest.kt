package com.pelakauto.nativeapp
import org.junit.Assert.*
import org.junit.Test
class GallerySwipeTest {
 @Test fun swipeAndBounds() {
   assertEquals(2, swipePhotoPage(1,7,90f,10f,50f))
   assertEquals(0, swipePhotoPage(1,7,-90f,10f,50f))
   assertEquals(6, swipePhotoPage(0,7,-90f,0f,50f))
   assertEquals(0, swipePhotoPage(6,7,90f,0f,50f))
   assertEquals(1, swipePhotoPage(1,7,20f,0f,50f))
   assertEquals(1, swipePhotoPage(1,7,-90f,100f,50f))
   assertEquals(0, galleryLogicalIndex(galleryCycleInitial(6),6))
   assertEquals(5, galleryLogicalIndex(galleryCycleInitial(6)-1,6))
   assertEquals(1, galleryLogicalIndex(galleryCycleInitial(6)+1,6))
   assertEquals(1, galleryCyclePages(1))
 }
}
