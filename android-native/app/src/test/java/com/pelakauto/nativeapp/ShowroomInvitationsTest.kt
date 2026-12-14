package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28], manifest = Config.NONE)
class ShowroomInvitationsTest {
    @Test fun emptyResponseIsAnEmptyList() {
        assertTrue(parseShowroomInvitations("[]").isEmpty())
    }

    @Test fun readsIdentityAndDeduplicatesInvites() {
        val invite = """{"dealer_id":"ae62bda6-1217-4af4-9b80-40eb6370efb9","business_name":"نمایشگاه نمونه","role":"staff"}"""
        val result = parseShowroomInvitations("[$invite,$invite]")
        assertEquals(1, result.size)
        assertEquals("نمایشگاه نمونه", result.single().name)
        assertEquals("staff", result.single().role)
    }

    @Test(expected = IllegalArgumentException::class)
    fun invalidIdentifierFailsClosed() {
        parseShowroomInvitations("""[{"dealer_id":"not-an-id","business_name":"نمونه","role":"staff"}]""")
    }
}
