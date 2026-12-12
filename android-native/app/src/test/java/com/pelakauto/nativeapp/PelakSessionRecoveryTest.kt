package com.pelakauto.nativeapp

import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test

class PelakSessionRecoveryTest {
    private fun session(token: String, expiry: Long = 900000L, user: String = "owner") =
        PelakSession(token, user, "test@example.invalid", "refresh-$token", expiry)
    @Test fun expiredSessionRefreshesBeforeRead() = runBlocking {
        var current = session("old", 0)
        var calls = 0
        val gate = PelakSessionRecovery({current}, {calls++; session("new")}, {current=it}, {0L})
        assertEquals("new", gate.read("owner") { it.accessToken })
        assertEquals(1, calls)
    }
    @Test fun rejectedTokenRefreshesOnceAndRetries() = runBlocking {
        var current = session("old")
        var refreshes = 0
        var reads = 0
        val gate = PelakSessionRecovery({current}, {refreshes++; session("new")}, {current=it}, {0L})
        assertEquals("new", gate.read("owner") { reads++; if(it.accessToken=="old") throw PelakHttpException(401); it.accessToken })
        assertEquals(2, reads); assertEquals(1, refreshes)
    }
    @Test fun concurrentRefreshUsesLatestSession() = runBlocking {
        var current = session("old", 0)
        var refreshes = 0
        val gate = PelakSessionRecovery({current}, {refreshes++; delay(10); session("new")}, {current=it}, {0L})
        val a = async {gate.fresh("owner")}
        val b = async {gate.fresh("owner")}
        assertEquals("new", a.await().accessToken); assertEquals("new", b.await().accessToken); assertEquals(1, refreshes)
    }
    @Test fun nonAuthErrorsAreNotRetried() = runBlocking {
        var reads = 0
        val gate = PelakSessionRecovery({session("old")}, {error("unexpected refresh")}, {}, {0L})
        try {gate.read("owner"){reads++;throw PelakHttpException(503)}; fail("expected error")}
        catch(e: PelakHttpException){assertEquals(503,e.status)}
        assertEquals(1,reads)
    }
    @Test fun logoutDuringRefreshNeverRestoresSession() = runBlocking {
        var current: PelakSession? = session("old",0)
        val gate = PelakSessionRecovery({current}, {current=null;session("new")}, {current=it}, {0L})
        try {gate.fresh("owner"); fail("expected error")} catch(e: PelakHttpException){assertEquals(401,e.status)}
        assertNull(current)
    }

    @Test fun revokedRefreshStopsRepeatedNetworkCallsUntilNewLogin() = runBlocking {
        var current = session("old", 0)
        var calls = 0
        var prompts = 0
        val gate = PelakSessionRecovery({current}, {calls++; throw PelakReauthRequired()}, {current=it}, {0L}, {prompts++})
        repeat(5) {
            try {gate.fresh("owner"); fail("expected reauth")} catch (_: PelakReauthRequired) {}
        }
        assertEquals(1,calls); assertEquals(1,prompts)
        current=session("new")
        assertEquals("new",gate.read("owner"){it.accessToken})
    }
    @Test fun transientRefreshErrorBacksOffWithoutLoginPrompt() = runBlocking {
        var current=session("old",0)
        var now=0L
        var calls=0
        var prompts=0
        val gate=PelakSessionRecovery({current},{calls++; if(calls==1) throw PelakHttpException(503);session("new")},{current=it},{now},{prompts++})
        repeat(4) {try {gate.fresh("owner");fail("expected failure")} catch(e:PelakHttpException){assertEquals(503,e.status)}}
        assertEquals(1,calls);assertEquals(0,prompts)
        now=31000
        assertEquals("new",gate.fresh("owner").accessToken);assertEquals(2,calls)
    }
    @Test fun onlyKnownInvalidRefreshCodesRequireReauth() {
        assertTrue(invalidRefreshSession(400,"refresh_token_not_found",""))
        assertTrue(invalidRefreshSession(400,"refresh_token_already_used",""))
        assertTrue(invalidRefreshSession(400,"","Invalid Refresh Token: Refresh Token Not Found"))
        assertFalse(invalidRefreshSession(400,"bad_json",""))
        assertFalse(invalidRefreshSession(429,"refresh_token_not_found",""))
        assertFalse(invalidRefreshSession(503,"",""))
    }
}
