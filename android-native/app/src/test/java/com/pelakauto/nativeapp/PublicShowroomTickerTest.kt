package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28], manifest = Config.NONE)
class PublicShowroomTickerTest {
    @Test fun onlyApprovedPublicNamesAndCitiesAreAccepted() {
        val raw = """[
          {"slug":"pending","name":"Pending","verified":false},
          {"slug":"unknown","name":"Unknown"},
          {"slug":"string-bool","name":"Not a Boolean","verified":"true"},
          {"slug":"javascript:bad","name":"Invalid route","verified":true},
          {"slug":"bad&x=foo","name":"Invalid query","verified":true},
          {"slug":"nameless","name":"   ","verified":true},
          {"slug":"approved","name":"  نمایشگاه نمونه  ","city":"رشت","verified":true,"private_phone":"ignored"},
          {"slug":"approved","name":"Duplicate","verified":true},
          {"slug":"second","name":"Second","city":null,"verified":true}
        ]""".trimIndent()
        assertEquals(listOf(
            PublicShowroomCard("approved", "نمایشگاه نمونه", "رشت"),
            PublicShowroomCard("second", "Second")
        ), parsePublicShowroomTicker(raw))
    }

    @Test fun emptyResponseAndClosedProfilesAreNotPresented() {
        assertTrue(parsePublicShowroomTicker("[]").isEmpty())
        assertTrue(parsePublicShowroomTicker("""[{"slug":"pending","name":"Pending","verified":false}]""").isEmpty())
    }

    @Test fun automaticTransitionsCycleThroughThreeDistinctEffects() {
        val slide = ShowroomTickerMotion.SLIDE
        assertEquals(ShowroomTickerMotion.FADE, slide.next())
        assertEquals(ShowroomTickerMotion.FLIP, slide.next().next())
        assertEquals(slide, slide.next().next().next())
    }

    @Test fun destinationIsCanonicalAndCannotBeOverriddenByDirectoryRows() {
        assertEquals("https://pelakauto.ir/?showroom=showroom-123", publicShowroomPage("showroom-123"))
        assertNull(publicShowroomPage("https://test.invalid"))
        assertNull(publicShowroomPage("abc&x=1"))
    }
}
