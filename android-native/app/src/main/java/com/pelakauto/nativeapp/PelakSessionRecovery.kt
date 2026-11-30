package com.pelakauto.nativeapp

import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

internal class PelakHttpException(val status: Int) : IllegalStateException("خطای سرور ($status)")

// All refresh requests share one lock. A rotating refresh token is saved before cancellation.
internal class PelakSessionRecovery(
    private val current: () -> PelakSession?,
    private val refresh: suspend (PelakSession) -> PelakSession,
    private val save: (PelakSession) -> Unit,
    private val now: () -> Long = System::currentTimeMillis
) {
    private val lock = Mutex()
    private fun active(userId: String): PelakSession =
        current()?.takeIf { it.userId == userId } ?: throw PelakHttpException(401)

    suspend fun fresh(userId: String, rejectedToken: String? = null): PelakSession = lock.withLock {
        val before = active(userId)
        if (before.expiresAtMs - now() > 180000L && rejectedToken != before.accessToken) return@withLock before
        withContext(NonCancellable) {
            val renewed = refresh(before)
            val latest = active(userId)
            if (latest.refreshToken != before.refreshToken) return@withContext latest
            if (renewed.userId != userId) throw PelakHttpException(401)
            save(renewed)
            renewed
        }
    }

    // Only read-only operations may be automatically replayed after an authorization failure.
    suspend fun <T> read(userId: String, operation: suspend (PelakSession) -> T): T {
        val initial = fresh(userId)
        val result = try { operation(initial) }
        catch (e: PelakHttpException) {
            if (e.status != 401) throw e
            operation(fresh(userId, initial.accessToken))
        }
        active(userId)
        return result
    }
}
