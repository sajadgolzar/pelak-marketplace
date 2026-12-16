package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test

class ListingSearchEpochTest {
    @Test fun delayedRefreshDoesNotReplaceNewResultsOrLoadingState() {
        val gate = ListingSearchEpoch()
        val refresh = gate.begin()
        val typing = gate.begin()
        var results = "new"
        var loading = true
        if (gate.isCurrent(refresh)) {
            results = "old"
            loading = false
        }
        assertEquals("new", results)
        assertTrue(loading)
        assertTrue(gate.isCurrent(typing))
    }

    @Test fun delayedPageIsInvalidAfterReturningToSameQuery() {
        val gate = ListingSearchEpoch()
        val initial = gate.begin()
        val page = gate.current
        gate.begin() // different inputs or navigation away
        val restored = gate.begin() // original inputs, distinct request
        assertSame(initial, page)
        assertFalse(gate.isCurrent(page))
        assertTrue(gate.isCurrent(restored))
    }
    @Test fun delayedSameAccountFavoritesReloadCannotUndoBookmarkMutation() {
        val gate = ListingSearchEpoch()
        val reload = gate.begin()
        var ids = setOf("fixture-a")
        gate.begin() // user starts a bookmark mutation while the API is still loading
        ids = ids + "fixture-b"
        if (gate.isCurrent(reload)) ids = setOf("fixture-a")
        assertEquals(setOf("fixture-a", "fixture-b"), ids)
    }
}
