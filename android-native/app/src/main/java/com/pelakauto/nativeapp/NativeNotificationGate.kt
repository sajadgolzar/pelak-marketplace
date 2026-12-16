package com.pelakauto.nativeapp

/** UI-only gate: a pending notification can survive sign-in, but a consumed
 * or explicitly discarded event must not reopen on another account. */
internal class NativeNotificationGate {
    private var lastHandled: Long? = null

    fun claim(event: Long, signedIn: Boolean): Boolean {
        if (!signedIn || lastHandled == event) return false
        lastHandled = event
        return true
    }

    fun discard(event: Long) {
        lastHandled = event
    }
}

/** A manually chosen conversation or draft outranks a pending push lookup. */
internal class NativeSupportLinkGate {
    var acceptsResult: Boolean = true
        private set

    fun dismiss() {
        acceptsResult = false
    }
}
