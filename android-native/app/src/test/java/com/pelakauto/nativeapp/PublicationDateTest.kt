package com.pelakauto.nativeapp
import org.junit.Assert.*
import org.junit.Test
class PublicationDateTest {
 @Test fun realPublicationOnly() {
   assertNull(listingPublishedDate(null))
   assertNull(listingPublishedDate(""))
   assertNull(listingPublishedDate("unknown"))
   assertEquals(listingPublishedDate("2026-11-30T09:00:00Z"), listingPublishedDate("2026-11-30T12:30:00+03:30"))
   assertNotNull(listingPublishedDate("2026-11-30T09:00:00.123456+00:00"))
 }
}
