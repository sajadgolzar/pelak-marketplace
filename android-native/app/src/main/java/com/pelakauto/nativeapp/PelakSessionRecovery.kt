package com.pelakauto.nativeapp

import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

internal class PelakHttpException(val status: Int) : IllegalStateException("خطای سرور ($status)")
internal class PelakReauthRequired : IllegalStateException("اعتبار ورود پایان یافته؛ ورود دوباره لازم است.")
internal fun invalidRefreshSession(status: Int, code: String, message: String): Boolean {
    if (status !in listOf(400, 401, 403, 422)) return false
    return code in setOf("refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired", "user_not_found", "user_banned") ||
        (code.isBlank() && message.startsWith("Invalid Refresh Token", ignoreCase = true))
}

// All refresh requests share one lock. A rotating refresh token is saved before cancellation.
internal class PelakSessionRecovery(
    private val current: () -> PelakSession?,
    private val refresh: suspend (PelakSession) -> PelakSession,
    private val save: (PelakSession) -> Unit,
    private val now: () -> Long = System::currentTimeMillis,
    private val onReauth: (PelakSession) -> Unit = {}
) {
    private val lock = Mutex()
    private var invalidRefreshToken: String? = null
    private var failedRefreshToken: String? = null
    private var retryAfter = 0L
    private var recentFailure: Exception? = null
    private fun active(userId: String): PelakSession =
        current()?.takeIf { it.userId == userId } ?: throw PelakHttpException(401)

    suspend fun fresh(userId: String, rejectedToken: String? = null): PelakSession = lock.withLock {
        val before = active(userId)
        if (invalidRefreshToken == before.refreshToken) throw PelakReauthRequired()
        if (before.expiresAtMs - now() > 180000L && rejectedToken != before.accessToken) return@withLock before
        if (failedRefreshToken == before.refreshToken && now() < retryAfter)
            throw (recentFailure ?: PelakHttpException(503))
        withContext(NonCancellable) {
            val renewed = try { refresh(before) }
            catch (e: PelakReauthRequired) {
                val latest = active(userId)
                if (latest.refreshToken != before.refreshToken) return@withContext latest
                invalidRefreshToken = before.refreshToken
                onReauth(before)
                throw e
            } catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (e: Exception) {
                failedRefreshToken = before.refreshToken
                retryAfter = now() + 30000L
                recentFailure = e
                throw e
            }
            val latest = active(userId)
            if (latest.refreshToken != before.refreshToken) return@withContext latest
            if (renewed.userId != userId) throw PelakHttpException(401)
            save(renewed)
            invalidRefreshToken = null; failedRefreshToken = null; recentFailure = null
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
