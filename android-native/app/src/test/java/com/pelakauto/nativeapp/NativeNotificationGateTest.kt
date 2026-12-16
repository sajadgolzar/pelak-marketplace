package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test

class NativeNotificationGateTest {
    @Test fun signedOutTapWaitsForLoginAndIsHandledOnlyOnce() {
        val gate = NativeNotificationGate()
        assertFalse(gate.claim(17, false))
        assertTrue(gate.claim(17, true))
        assertFalse(gate.claim(17, true))
    }

    @Test fun explicitLogoutDiscardsEvenAnUnconsumedEvent() {
        val gate = NativeNotificationGate()
        gate.discard(24)
        assertFalse(gate.claim(24, true))
        assertTrue(gate.claim(25, true))
    }

    @Test fun manualConversationOrDraftIgnoresLatePushLookup() {
        val link = NativeSupportLinkGate()
        assertTrue(link.acceptsResult)
        link.dismiss()
        assertFalse(link.acceptsResult)
        assertTrue(NativeSupportLinkGate().acceptsResult)
    }
}