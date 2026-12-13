package com.pelakauto.nativeapp

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.yield
import org.junit.Assert.*
import org.junit.Test

class ListingPhotoWarmupTest {
    @Test fun swipeJoinsTheExistingTransferInsteadOfStartingOver() = runBlocking {
        val started = CompletableDeferred<Unit>()
        val download = CompletableDeferred<String>()
        val slots = Semaphore(1)
        val requests = mutableListOf<String>()
        val gallery = ListingPhotoWarmup(this, slots) { path ->
            requests += path
            started.complete(Unit)
            download.await()
        }
        gallery.begin("second")
        started.await()
        val atSwipe = gallery.pending("second")
        assertNotNull(atSwipe)
        assertFalse(atSwipe!!.isCompleted)
        gallery.begin("second")
        gallery.begin("third")
        assertNull(gallery.pending("third"))
        download.complete("second decoded")
        assertEquals("second decoded", atSwipe.await())
        assertEquals(listOf("second"), requests)
        assertEquals(1, slots.availablePermits)
    }

    @Test fun speculativeFailureLetsVisibleLoaderUseItsNormalFallback() = runBlocking {
        val slots = Semaphore(1)
        val gate = CompletableDeferred<Unit>()
        val gallery = ListingPhotoWarmup<String>(this, slots) {
            gate.await()
            error("simulated network error")
        }
        gallery.begin("second")
        yield()
        val atSwipe = gallery.pending("second")
        gate.complete(Unit)
        assertNotNull(atSwipe)
        assertNull(atSwipe!!.await())
        assertEquals(1, slots.availablePermits)
    }
}
