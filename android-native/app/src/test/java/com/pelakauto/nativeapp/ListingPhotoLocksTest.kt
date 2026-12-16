package com.pelakauto.nativeapp

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.*
import org.junit.Test

class ListingPhotoLocksTest {
    @Test fun stalledPhotoDoesNotBlockAnotherEvenWithSameHash() = runBlocking {
        val locks = ListingPhotoLocks()
        val unblock = CompletableDeferred<Unit>()
        val first = async(start = CoroutineStart.UNDISPATCHED) { locks.withKey("Aa") { unblock.await() } }
        try {
            assertEquals("Aa".hashCode(), "BB".hashCode())
            assertEquals("ready", withTimeout(1_000) { locks.withKey("BB") { "ready" } })
            assertFalse(first.isCompleted)
        } finally { unblock.complete(Unit); first.await() }
        assertEquals(0, locks.activeKeys)
    }

    @Test fun samePhotoQueuesAndCancelledWaiterDoesNotLeakOrUnlock() = runBlocking {
        val locks = ListingPhotoLocks()
        val unblock = CompletableDeferred<Unit>()
        val first = async(start = CoroutineStart.UNDISPATCHED) { locks.withKey("same") { unblock.await() } }
        val cancelled = async(start = CoroutineStart.UNDISPATCHED) { locks.withKey("same") { fail("unexpected load") } }
        val next = async(start = CoroutineStart.UNDISPATCHED) { locks.withKey("same") { 42 } }
        try {
            cancelled.cancelAndJoin()
            assertFalse(next.isCompleted)
            assertEquals(1, locks.activeKeys)
        } finally { unblock.complete(Unit); first.await() }
        assertEquals(42, withTimeout(1_000) { next.await() })
        assertEquals(0, locks.activeKeys)
    }

    @Test fun failedOrCancelledOwnerReleasesKey() = runBlocking {
        val locks = ListingPhotoLocks()
        val first = async(start = CoroutineStart.UNDISPATCHED) {
            locks.withKey("same") { CompletableDeferred<Unit>().await() }
        }
        first.cancelAndJoin()
        assertTrue(runCatching { locks.withKey("same") { error("simulated failure") } }.isFailure)
        assertEquals("ready", withTimeout(1_000) { locks.withKey("same") { "ready" } })
        assertEquals(0, locks.activeKeys)
    }
}
