package com.pelakauto.nativeapp

import android.graphics.Bitmap
import android.os.SystemClock
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.util.UUID

class CategoryGalleryLatencyTest {
    @get:Rule val compose=createComposeRule()

    @Test fun detailGalleryJoinsSlowAdjacentTransferAndBackSwipeReusesDecodedPhoto() {
        val context=ApplicationProvider.getApplicationContext<android.content.Context>()
        val id=UUID.randomUUID().toString()
        val photos=(0..3).map{"$id/${UUID.randomUUID()}.jpg"}
        val files=photos.mapIndexed{i,path->
            val file=File(context.cacheDir,"gallery-$id-$i.jpg")
            file.outputStream().use {stream->
                Bitmap.createBitmap(320,240,Bitmap.Config.ARGB_8888).apply{eraseColor(0xFF003030.toInt()+i*0x00002000)}
                    .compress(Bitmap.CompressFormat.JPEG,90,stream)
            }
            path to file
        }.toMap()
        val requests=java.util.concurrent.ConcurrentHashMap<String,Int>()
        val secondGate=CompletableDeferred<Unit>()
        val thirdGate=CompletableDeferred<Unit>()
        val thirdCancelled=CompletableDeferred<Unit>()
        val ad=NativeMarketAd(id,"services","گالری آزمایشی کند","رشت",emptyMap(),null,"offer",photos,null)
        try {
            compose.setContent{
                MaterialTheme { Box(Modifier.size(320.dp,260.dp)){
                    NativeCategoryGallery(ad,PelakApi(),photoLoader={path->
                        requests.merge(path,1){a,b->a+b}
                        when(path){
                            photos[1]->secondGate.await()
                            photos[2]->try{thirdGate.await()}catch(c:kotlinx.coroutines.CancellationException){thirdCancelled.complete(Unit);throw c}
                            else->delay(350)
                        }
                        files.getValue(path).toURI().toString()
                    },full=true){}
                }}
            }
            compose.waitUntil(10_000){ requests[photos[1]]==1 }
            check(requests[photos[0]]==1 && requests[photos[2]]==null && requests[photos[3]]==null)
            val gallery=compose.onNodeWithTag("category-gallery-$id")
            val start=SystemClock.elapsedRealtime()
            gallery.performTouchInput{swipeRight()}
            compose.onNodeWithTag("gallery-dot-1").assertIsSelected()
            compose.waitUntil(3000){runCatching{compose.onNodeWithTag("gallery-photo-wait").assertIsDisplayed();true}.getOrDefault(false)}
            check(requests[photos[1]]==1)
            compose.runOnIdle{secondGate.complete(Unit)}
            compose.waitUntil(8_000){requests[photos[2]]==1}
            // The next transfer may start before Coil has decoded the selected image.
            // Assert actual display within the bounded decode window, not resolver completion.
            compose.waitUntil(3000){runCatching{compose.onNodeWithContentDescription(ad.title).assertIsDisplayed();true}.getOrDefault(false)}
            val elapsed=SystemClock.elapsedRealtime()-start
            check(requests[photos[1]]==1 && requests[photos[3]]==null)
            gallery.performTouchInput{swipeLeft()}
            compose.onNodeWithTag("gallery-dot-0").assertIsSelected()
            // The next transfer may start before Coil has decoded the selected image.
            // Assert actual display within the bounded decode window, not resolver completion.
            compose.waitUntil(3000){runCatching{compose.onNodeWithContentDescription(ad.title).assertIsDisplayed();true}.getOrDefault(false)}
            compose.waitUntil(8_000){thirdCancelled.isCompleted}
            check(requests[photos[0]]==1)
            android.util.Log.i("GalleryLatencyQA","Controlled slow adjacent transfer and decoded back-swipe passed; total swipe plus release elapsed ms=$elapsed; no fourth transfer")
        } finally {
            secondGate.complete(Unit);thirdGate.complete(Unit)
            files.values.forEach{it.delete()}
        }
    }
}
