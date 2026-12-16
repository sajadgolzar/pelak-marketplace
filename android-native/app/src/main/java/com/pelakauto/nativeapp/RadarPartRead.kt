package com.pelakauto.nativeapp

import kotlinx.coroutines.CancellationException

internal suspend fun <T> readRadarPart(fetch: suspend () -> T, onSuccess: (T) -> Unit, onFailure: () -> Unit) {
    val result = try { fetch() }
    catch (cancel: CancellationException) { throw cancel }
    catch (_: Exception) { onFailure(); return }
    onSuccess(result)
}
