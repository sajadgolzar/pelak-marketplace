package com.pelakauto.nativeapp

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class RadarPartReadTest {
    @Test fun brokenInboxDoesNotClearAvailableRulesAndCanBeRetriedAlone() = runBlocking {
        var rules = listOf<String>()
        var alerts = listOf<String>()
        var ruleReads = 0
        var alertError = false
        readRadarPart({ ruleReads++; listOf("rule") }, { rules = it }, { fail("unexpected rule error") })
        readRadarPart<List<String>>({ error("independent network failure") }, { alerts = it }, { alertError = true })
        assertEquals(listOf("rule"), rules)
        assertTrue(alertError)
        assertTrue(alerts.isEmpty())
        readRadarPart({ listOf("alert") }, { alerts = it; alertError = false }, { fail("unexpected alert error") })
        assertEquals(listOf("alert"), alerts)
        assertFalse(alertError)
        assertEquals(1, ruleReads)
    }

    @Test fun cancellationIsNotReportedAsAnInboxError() = runBlocking {
        var failed = false
        val error = runCatching { readRadarPart<Unit>({ throw CancellationException() }, {}, { failed = true }) }.exceptionOrNull()
        assertTrue(error is CancellationException)
        assertFalse(failed)
    }
}
