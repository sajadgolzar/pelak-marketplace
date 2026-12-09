package com.pelakauto.nativeapp

import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch

internal fun canRetryDraftPhoto(
    enabled: Boolean, hasSource: Boolean, uploaded: Boolean, uploading: Boolean, failed: Boolean
): Boolean = enabled && hasSource && !uploaded && !uploading && failed

// Each worker immediately takes the next photo, without waiting for the other
// connection. claimNext must remove a job from the queue before it suspends.
internal suspend fun <T> runDraftPhotoWorkers(claimNext: () -> T?, upload: suspend (T) -> Unit) {
    coroutineScope {
        repeat(2) {
            launch {
                while (true) {
                    val photo = claimNext() ?: break
                    upload(photo)
                }
            }
        }
    }
}
