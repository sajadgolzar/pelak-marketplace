package com.pelakauto.nativeapp

import android.graphics.Bitmap
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import coil.imageLoader
import coil.memory.MemoryCache
import org.junit.Rule
import org.junit.Test
import java.io.File

class RedesignGalleryParityTest {
    @get:Rule val compose=createComposeRule()
    private val context get()=ApplicationProvider.getApplicationContext<android.content.Context>()
    private fun capture(name:String) {
        val file=File(context.filesDir,name)
        compose.onRoot().captureToImage().asAndroidBitmap().let { bitmap ->
            file.outputStream().use {check(bitmap.compress(Bitmap.CompressFormat.PNG,100,it))}
        }
    }
    private fun car(paths:List<String>)=Car("vehicle-fixture","","خودرو نمونه آزمایشی","پژو","۲۰۷","",1403,15000,"5500000000",false,"IRR","ایران","رشت","","ready","published",paths,"")
    @Test fun vehicleWrapsBothWaysInActualRtlAppAndRetainsControls() {
        val paths=listOf("fixture/purple","fixture/green","fixture/blue")
        val cache=checkNotNull(context.imageLoader.memoryCache)
        val keys=paths.map{MemoryCache.Key(listingPhotoMemoryKey(it,null,ListingPhotoSize.CARD))}
        keys.zip(listOf(android.graphics.Color.rgb(49,92,136),android.graphics.Color.rgb(20,130,80),android.graphics.Color.BLUE)).forEach{(key,color)->
            cache[key]=MemoryCache.Value(Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888).apply {eraseColor(color)})
        }
        try {
            compose.setContent {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                    MaterialTheme { Column(Modifier.width(330.dp)) {
                        NativeFeedCard(car(paths),null,false,false,false,{},null,{}, {}, {})
                    } }
                }
            }
            val gallery=compose.onNodeWithTag("feed-gallery-vehicle-fixture")
            compose.onNodeWithTag("gallery-dot-0").assertIsSelected().assertIsDisplayed()
            check(compose.onNodeWithTag("gallery-dot-0").fetchSemanticsNode().boundsInRoot.left > compose.onNodeWithTag("gallery-dot-1").fetchSemanticsNode().boundsInRoot.left)
            gallery.performTouchInput {swipeRight()}
            compose.onNodeWithTag("gallery-dot-1").assertIsSelected().assertIsDisplayed()
            gallery.performTouchInput {swipeRight()}
            compose.onNodeWithTag("gallery-dot-2").assertIsSelected().assertIsDisplayed()
            gallery.performTouchInput {swipeRight()}
            compose.onNodeWithTag("gallery-dot-0").assertIsSelected().assertIsDisplayed()
            gallery.performTouchInput {swipeLeft()}
            compose.onNodeWithTag("gallery-dot-2").assertIsSelected().assertIsDisplayed()
            compose.onNodeWithContentDescription("اشتراک‌گذاری").assertExists()
            compose.onNodeWithTag("open-listing-vehicle-fixture").assertIsDisplayed()
            capture("redesign-vehicle-card.png")
        } finally {keys.forEach{cache.remove(it)}}
    }
    @Test fun sameCategoryCardSwipesSameDirectionAndWraps(){
        val id="12345678-1234-4234-8234-123456789abc"
        val photos=listOf("$id/22345678-1234-4234-8234-123456789abc.jpg","$id/32345678-1234-4234-8234-123456789abc.jpg")
        val paths=photos.mapIndexed{ i,path ->
            val file=File(context.cacheDir,"redesign-gallery-fixture-$i.png")
            file.outputStream().use {Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888).apply{eraseColor(if(i==0) android.graphics.Color.DKGRAY else android.graphics.Color.BLUE)}.compress(Bitmap.CompressFormat.PNG,100,it)}
            path to file.toURI().toString()
        }.toMap()
        val ad=NativeMarketAd(id,"services","نقاشی نمونه آزمایشی","رشت",emptyMap(),null,"offer",photos,null)
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme { Column(Modifier.width(330.dp)) {
                    NativeFeedCard(ad.cardPresentation(),null,false,false,false,null,null,{}, {}, {},
                        marketMedia={NativeCategoryGallery(ad,PelakApi(),photoLoader={paths[it]}){}},marketShare={})
                } }
            }
        }
        val gallery=compose.onNodeWithTag("category-gallery-$id")
        compose.onNodeWithTag("gallery-dot-0").assertIsSelected().assertIsDisplayed()
        gallery.performTouchInput {swipeRight()}
        compose.onNodeWithTag("gallery-dot-1").assertIsSelected().assertIsDisplayed()
        gallery.performTouchInput {swipeRight()}
        compose.onNodeWithTag("gallery-dot-0").assertIsSelected().assertIsDisplayed()
        gallery.performTouchInput {swipeLeft()}
        compose.onNodeWithTag("gallery-dot-1").assertIsSelected().assertIsDisplayed()
        compose.waitUntil(7_000){compose.onAllNodesWithContentDescription(ad.title).fetchSemanticsNodes().isNotEmpty()}
        compose.onAllNodesWithContentDescription(ad.title).assertCountEquals(1)
        compose.onNodeWithContentDescription(ad.title).assertIsDisplayed()
        capture("redesign-category-card.png")
    }
    @Test fun singleImageDoesNotPretendThereAreMorePhotos(){
        compose.setContent {MaterialTheme { ListingPhotoCount(0,1) }}
        compose.onNodeWithTag("gallery-dots").assertDoesNotExist()
    }
    @Test fun categoryAndDiscoverScreensAreCapturedAsRealComposeFixtures(){
        var showDiscover by mutableStateOf(false)
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl){
                MaterialTheme {
                    if(showDiscover) MarketplaceDiscoverHub({}, {}, {})
                    else Column { MarketplaceCategoryGrid{} }
                }
            }
        }
        compose.onNodeWithTag("market-category-grid").assertIsDisplayed()
        capture("redesign-category-grid.png")
        compose.runOnIdle{showDiscover=true}
        compose.onNodeWithTag("market-discover-hub").assertIsDisplayed()
        capture("redesign-discover.png")
    }
}
