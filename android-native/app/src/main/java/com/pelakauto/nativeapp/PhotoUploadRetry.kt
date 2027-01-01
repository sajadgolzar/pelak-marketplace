package com.pelakauto.nativeapp

import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.delay

private val temporaryPhotoStatus = setOf(500, 502, 503, 504)

/**
 * A caller supplies a single immutable object key, the same JPEG and x-upsert=false.
 * Only a definite transient server response permits another POST; an ambiguous
 * connection failure or duplicate is reconciled by owner-scoped reads only.
 */
internal suspend fun ensureUploadedPhoto(
    post: suspend () -> PelakHttpReply,
    exists: suspend () -> Boolean,
    backoff: suspend (Long) -> Unit = { delay(it) }
): Boolean {
    suspend fun present(retryRead: Boolean): Boolean {
        currentCoroutineContext().ensureActive()
        if (exists()) return true
        if (!retryRead) return false
        backoff(400L)
        currentCoroutineContext().ensureActive()
        return exists()
    }
    repeat(3) { attempt ->
        currentCoroutineContext().ensureActive()
        val reply = try { post() }
            catch (cancel: CancellationException) { throw cancel }
            catch (_: IOException) { return present(true) }
        if (reply.code in 200..299) return true
        if (reply.code == 409 || (reply.code == 400 &&
                Regex("duplicate|already.?exists", RegexOption.IGNORE_CASE).containsMatchIn(reply.body))) {
            return present(true)
        }
        if (reply.code !in temporaryPhotoStatus) throw PelakHttpException(reply.code)
        if (present(attempt == 2)) return true
        if (attempt < 2) {
            backoff(if (attempt == 0) 300L else 700L)
            currentCoroutineContext().ensureActive()
        }
    }
    return false
}
