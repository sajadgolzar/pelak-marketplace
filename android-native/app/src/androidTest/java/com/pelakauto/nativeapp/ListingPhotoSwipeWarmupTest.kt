package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.sync.Semaphore
import org.junit.Rule
import org.junit.Test

class ListingPhotoSwipeWarmupTest {
    @get:Rule val compose = createComposeRule()

    @Test fun pageChangeKeepsSameDownloadAndPaintsTheCorrectPhoto() {
        val release = CompletableDeferred<ImageBitmap>()
        var frame by mutableStateOf(false)
        var requests = 0
        var ready = false
        val path = "fixture/next-photo-with-transfer-in-progress.jpg"
        compose.setContent {
            val scope = rememberCoroutineScope()
            val warm = remember(scope) {
                ListingPhotoWarmup(scope, Semaphore(1)) {
                    check(it == path)
                    requests++
                    release.await()
                }
            }
            LaunchedEffect(warm) { warm.begin(path) }
            MaterialTheme {
                Box(Modifier.size(220.dp)) {
                    if (frame) CarPhoto(path, "عکس بعدی آزمایشی", null, Modifier.size(200.dp),
                        galleryPreview = true, warmup = warm, showWait = true, onPhotoReady = { ready = true })
                }
            }
        }
        compose.runOnIdle { check(requests == 1); frame = true }
        compose.onNodeWithText("دریافت دوبارهٔ عکس").assertDoesNotExist()
        compose.onNodeWithText("در حال دریافت عکس…").assertDoesNotExist()
        compose.onNodeWithTag("gallery-photo-wait").assertIsDisplayed()
        compose.runOnIdle { check(!ready); release.complete(ImageBitmap(32, 32)) }
        compose.onNodeWithContentDescription("عکس بعدی آزمایشی").assertIsDisplayed()
        compose.runOnIdle { check(ready && requests == 1) }
    }
}
