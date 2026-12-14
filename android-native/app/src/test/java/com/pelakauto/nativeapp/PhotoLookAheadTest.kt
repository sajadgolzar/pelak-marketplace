package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test

class PhotoLookAheadTest {
    @Test fun oneCoverPastLastVisibleAfterAVisibleCoverIsReady() {
        val ids = listOf("honda", "runna", "mazda", "next")
        val photos = ids.associateWith { "$it/1.jpg" }
        assertNull(nextFeedCover(ids, listOf("header", "honda", "runna"), emptySet(), photos))
        assertEquals("mazda/1.jpg", nextFeedCover(ids, listOf("header", "honda", "runna"), setOf("runna"), photos))
        assertEquals("next/1.jpg", nextFeedCover(ids, listOf("runna", "mazda"), setOf("runna"), photos))
        assertNull(nextFeedCover(ids, listOf("next", "footer"), setOf("next"), photos))
        assertNull(nextFeedCover(ids, listOf("header"), setOf("runna"), photos))
        assertNull(nextFeedCover(ids, listOf("honda"), setOf("honda"), photos - "runna"))
    }

    @Test fun validatesBatchUrlAgainstExpectedStorageObjectAndOrigin() {
        val root = "https://storage.example"
        val path = "owner/one photo.jpg"
        val short = "/object/sign/car-images/owner/one%20photo.jpg?token=abc"
        val exact = "$root/storage/v1$short"
        assertEquals(exact, publicBatchPhotoUrl(root, path, short))
        assertEquals(exact, publicBatchPhotoUrl(root, path, "/storage/v1$short"))
        assertEquals(exact, publicBatchPhotoUrl(root, path, exact))
        assertNull(publicBatchPhotoUrl(root, "owner/wrong.jpg", exact))
        assertNull(publicBatchPhotoUrl(root, path, exact.replace("storage.example", "other.example")))
        assertNull(publicBatchPhotoUrl(root, path, exact.replace("token=", "other=")))
        assertNull(publicBatchPhotoUrl(root, "owner/../private.jpg", "$root/storage/v1/object/sign/car-images/owner/../private.jpg?token=abc"))
        assertNull(publicBatchPhotoUrl(root, path, exact + "#fragment"))
    }
}
