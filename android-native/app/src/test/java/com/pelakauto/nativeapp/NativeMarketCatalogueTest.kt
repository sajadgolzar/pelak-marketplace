package com.pelakauto.nativeapp
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.json.JSONArray
import org.json.JSONObject

@RunWith(RobolectricTestRunner::class)
class NativeMarketCatalogueTest {
    private val id="12345678-1234-4234-8234-123456789abc"
    private val other="22345678-1234-4234-8234-123456789abc"
    private val filename="32345678-1234-4234-8234-123456789abc.jpg"
    @Test fun publicProjectionEnforcesPhotoScopeAndDoesNotInventPrice() {
        val raw=JSONArray().put(JSONObject().put("id",id).put("category","services").put("title","نقاشی")
            .put("city","رشت").put("details",JSONObject().put("نوع معامله","فروش").toString())
            .put("amount_toman",JSONObject.NULL).put("intent","offer").put("published_at","2026-12-24T20:01:00+00:00")
            .put("photo_paths",JSONArray(listOf("$id/$filename","$other/$filename","$id/../$filename","https://example.com/image.jpg"))))
        val row=parsePublicMarketAds(raw.toString()).single()
        assertEquals(listOf("$id/$filename"),row.photos)
        assertEquals(listOf(0),row.photoRelayIndices)
        assertNull(row.cardPresentation().price)
        assertTrue(row.cardPresentation().sellerPhone.isEmpty())
        assertTrue(row.officialUrl.startsWith("https://pelakauto.ir/services/?ad="))
        assertTrue(row.shareUrl.startsWith("https://pelakauto.ir/all/?focus=ad:"))
        assertFalse(marketPhotoPath(id,"$other/$filename"))
    }
    @Test fun crossCategoryFeedSortsByExactPublicationAndNoDuplicates() {
        val first=NativeMarketAd(id,"property","ملک","رشت",emptyMap(),null,"offer",emptyList(),"2026-12-24T20:01:00.123456+00:00")
        val second=NativeMarketAd(other,"services","نقاشی","رشت",emptyMap(),null,"offer",emptyList(),"2026-12-24T20:01:00.123455+00:00")
        val car=Car("42345678-1234-4234-8234-123456789abc","","خودرو","","","",0,null,null,false,"IRR","","","","","published",emptyList(),"",
            publishedAt="2026-12-24T20:00:59+00:00")
        assertEquals(listOf(id,other,car.id),mergeMarketRows(listOf(car), listOf(second,first,first)).map {it.id})
        assertTrue(marketCategoryFilter(MarketplaceDestination.ALL).containsAll(setOf("property","motor","services","parts")))
        assertEquals(setOf("services","parts"),marketCategoryFilter(MarketplaceDestination.MARKET))
        assertFalse(marketSearchTerm("foo,(a)%").contains(","))
    }
}
