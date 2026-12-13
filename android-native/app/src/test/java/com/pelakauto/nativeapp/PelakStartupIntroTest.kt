package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test

class PelakStartupIntroTest {
    @Test fun coldStartCanShowOnlyOnce() {
        val gate = PelakColdStartGate()
        assertTrue(gate.claim(false, false, true))
        assertFalse(gate.claim(false, false, true))
    }

    @Test fun restoreNotificationAndReducedMotionSkipIntro() {
        assertFalse(PelakColdStartGate().claim(true, false, true))
        assertFalse(PelakColdStartGate().claim(false, true, true))
        assertFalse(PelakColdStartGate().claim(false, false, false))
    }

    @Test fun skippedFirstActivityDoesNotRearmOnNextActivity() {
        val gate = PelakColdStartGate()
        assertFalse(gate.claim(false, true, true))
        assertFalse(gate.claim(false, false, true))
    }

    @Test fun introReleasesNavigationAtItsFixedDurationIndependentOfNetwork() {
        assertTrue(pelakIntroVisible(true, false, 0, false, false))
        assertFalse(pelakIntroVisible(true, true, 0, false, false))
        assertFalse(pelakIntroVisible(false, false, 0, false, false))
        assertFalse(pelakIntroVisible(true, false, 1, false, false))
        assertFalse(pelakIntroVisible(true, false, 0, true, false))
        assertFalse(pelakIntroVisible(true, false, 0, false, true))
    }

    @Test fun minimumAnimationDurationIsTwoAndAHalfSeconds() {
        assertEquals(2500L, PELAK_INTRO_MIN_MS)
    }
}
