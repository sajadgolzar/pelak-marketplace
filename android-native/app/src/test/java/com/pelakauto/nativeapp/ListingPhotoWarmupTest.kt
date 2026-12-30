package com.pelakauto.nativeapp

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.yield
import kotlinx.coroutines.launch
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeout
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

    @Test fun afterCoverTheGalleryLoadsEveryRemainingPhotoEvenWithoutSwiping() = runBlocking {
        withTimeout(3_000) {
            val starts = Channel<String>(Channel.UNLIMITED)
            val gates = (2..4).associate { it.toString() to CompletableDeferred<Unit>() }
            val gallery = ListingPhotoWarmup(this, Semaphore(1)) { path ->
                starts.send(path)
                gates.getValue(path).await()
                path
            }
            val all = listOf("1", "2", "3", "4")
            val driver = launch { gallery.loadInOrder(galleryWarmupOrder(all, 0)) { it == "1" } }
            for (path in all.drop(1)) {
                assertEquals(path, starts.receive())
                assertTrue(starts.tryReceive().isFailure)
                assertFalse(gallery.pending(path)!!.isCompleted)
                gates.getValue(path).complete(Unit)
            }
            driver.join()
            gallery.loadInOrder(galleryWarmupOrder(all, 0)) { it == "1" }
            assertTrue(starts.tryReceive().isFailure)
        }
    }

    @Test fun enteringFullScreenMidwayPrioritizesForwardAndNeverQueuesTheCurrentPhoto() {
        val all = listOf("1", "2", "3", "4")
        assertEquals(listOf("4", "1", "2"), galleryWarmupOrder(all, 2))
        assertEquals(listOf("2", "3"), galleryWarmupOrder(listOf("1", "2", "1", "3"), 0))
        assertTrue(galleryWarmupOrder(all, 4).isEmpty())
    }
    @Test fun staleSpeculativeTransferIsCancelledAndReleasesPermit()=runBlocking {
        val slots=Semaphore(1);val started=CompletableDeferred<Unit>();val gate=CompletableDeferred<Unit>()
        val warm=ListingPhotoWarmup(this,slots){path->if(path=="old"){started.complete(Unit);gate.await()};path}
        val first=warm.begin("old")!!;started.await();warm.retain("current","next");first.join()
        assertTrue(first.isCancelled);assertNull(warm.pending("old"));assertEquals(1,slots.availablePermits)
        assertEquals("next",warm.begin("next")!!.await());assertEquals(1,slots.availablePermits)
    }
}
