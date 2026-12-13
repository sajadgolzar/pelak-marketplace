package com.pelakauto.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ShowroomMediaPathTest {
    @Test fun acceptsOnlyOwnerScopedJpegOfExpectedKind() {
        val owner = "6aaf9651-3750-40ca-9c31-a62efafb0f43"
        val avatar = "$owner/avatar-1768105212-ak72qi.jpg"
        val cover = "$owner/cover-13e9c9b3-2b36-4588-a0f9-36475b26d16c.jpg"
        assertEquals(avatar, checkedShowroomImagePath(owner, ShowroomImageKind.AVATAR, avatar))
        assertEquals(cover, checkedShowroomImagePath(owner, ShowroomImageKind.COVER, cover))
        assertNull(checkedShowroomImagePath(owner, ShowroomImageKind.COVER, avatar))
        assertNull(checkedShowroomImagePath(owner, ShowroomImageKind.AVATAR, "$owner/../avatar-no.jpg"))
        assertNull(checkedShowroomImagePath(owner, ShowroomImageKind.AVATAR, "$owner/avatar-no.jpg?query=1"))
        assertNull(checkedShowroomImagePath(owner, ShowroomImageKind.AVATAR, "other/avatar-no.jpg"))
        assertNull(checkedShowroomImagePath("other", ShowroomImageKind.AVATAR, "other/avatar-no.jpg"))
    }
}
