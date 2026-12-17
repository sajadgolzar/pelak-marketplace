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

    @Test fun onlySmallServerRenderedAvatarUrlsAreBuilt() {
        val owner = "ae62bda6-1217-4af4-9b80-40eb6370efb9"
        val blob = "2b225589-d074-4d4c-b95f-82a5a62c22cd"
        for (path in listOf("$owner/avatar-1766000000000-abc123.jpg", "$owner/avatar-$blob.jpg")) {
            val expected = PelakConfig.API_ROOT + "/storage/v1/render/image/public/pelak-showrooms/" + path +
                "?width=64&height=64&resize=cover&quality=55"
            assertEquals(expected, publicShowroomThumbnailUrl(path))
        }
        for (path in listOf(null, "", "https://test.invalid/x.jpg", "$owner/cover-$blob.jpg",
            "$owner/../avatar-$blob.jpg", "$owner/avatar-$blob.jpg?width=2000", "private/avatar-$blob.jpg")) {
            assertNull(path, publicShowroomThumbnailUrl(path))
        }
    }

    @Test fun publicPhotoCannotMakeAPendingShowroomAppearAndHasNoLogoFallback() {
        val avatar = "ae62bda6-1217-4af4-9b80-40eb6370efb9/avatar-1766000000000-abc123.jpg"
        val parsed = parsePublicShowroomTicker("""[
          {"slug":"pending","name":"Pending","verified":false,"avatar_path":"$avatar"},
          {"slug":"approved","name":"Approved","verified":true,"avatar_path":"$avatar"},
          {"slug":"only-logo","name":"Only logo","verified":true,"logo":"https://test.invalid/logo.png"}
        ]""")
        assertEquals(listOf("approved", "only-logo"), parsed.map { it.slug })
        assertEquals(publicShowroomThumbnailUrl(avatar), parsed.first().thumbnailUrl)
        assertNull(parsed.last().thumbnailUrl)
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
