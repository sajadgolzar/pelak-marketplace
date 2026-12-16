package com.pelakauto.nativeapp

import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Coalesce callers for the same auth-scoped photo, never for a different file.
 * Entries exist only while they are held or waited on, including cancellation.
 */
internal class ListingPhotoLocks {
    private class Entry(val mutex: Mutex = Mutex(), var users: Int = 0)
    private val entries = mutableMapOf<String, Entry>()

    internal val activeKeys: Int get() = synchronized(entries) { entries.size }

    suspend fun <T> withKey(key: String, load: suspend () -> T): T {
        val entry = synchronized(entries) {
            entries.getOrPut(key) { Entry() }.also { it.users++ }
        }
        return try {
            entry.mutex.withLock { load() }
        } finally {
            synchronized(entries) {
                if (--entry.users == 0) entries.remove(key)
            }
        }
    }
}
