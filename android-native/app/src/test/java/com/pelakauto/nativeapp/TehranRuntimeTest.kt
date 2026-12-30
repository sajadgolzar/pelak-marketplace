package com.pelakauto.nativeapp
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.json.JSONObject
import android.util.Base64
@RunWith(RobolectricTestRunner::class)
class TehranRuntimeTest {
    private val now=1_798_602_228L
    private fun token(role:String="anon",issuer:String="pelak-private",expires:Long=now+86400,alg:String="HS256"):String {
        fun b(j:JSONObject)=Base64.encodeToString(j.toString().toByteArray(),Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        return b(JSONObject().put("alg",alg))+"."+b(JSONObject().put("role",role).put("iss",issuer).put("iat",now).put("exp",expires))+".synthetic-signature-not-valid"
    }
    private fun html(value:String)="<script id=\"pelak-private-domestic-runtime\">const o={apiRoot:root,publishableKey:'$value'};/*foreign backend*/</script>"
    @Test fun onlyCurrentAnonymousRuntimeIsAccepted(){
        val key=token();assertTrue(validTehranPublicKey(key,now));assertEquals(key,runtimePublicKey(html(key),now));assertEquals("https://pelakauto.ir",PelakConfig.API_ROOT)
        assertFalse(validTehranPublicKey(token("service_role"),now));assertFalse(validTehranPublicKey(token("authenticated"),now));assertFalse(validTehranPublicKey(token(issuer="wrong"),now));assertFalse(validTehranPublicKey(token(expires=now+30),now));assertFalse(validTehranPublicKey(token(alg="none"),now));assertNull(runtimePublicKey("<script>publishableKey:'$key'</script>",now));assertNull(runtimePublicKey(html(key)+html(key),now))
    }
    @Test fun exactStorageObjectAndPublishedRelay(){
        val root=PelakConfig.API_ROOT;val bucket="pelak-category-photos";val path="owner/photo.jpg";val exact="$root/storage/v1/render/image/sign/$bucket/$path?token=abc"
        assertEquals(exact,trustedSignedStorageUrl(root,bucket,path,exact));assertNull(trustedSignedStorageUrl(root,bucket,"owner/another.jpg",exact));assertNull(trustedSignedStorageUrl(root,bucket,path,exact.replace("pelakauto.ir","foreign.example")));assertNull(trustedSignedStorageUrl(root,bucket,path,exact+"#bad"));assertNull(trustedSignedStorageUrl(root,bucket,path,exact.replace("token=","other=")))
        val id="12345678-1234-4234-8234-123456789abc";assertEquals("$root/ads/$id/cover?relay=1&photo=2&preview=400&card=1",publicListingPhotoRelay(id,false,1,true));assertEquals("$root/market/ad/$id/cover?relay=1",publicListingPhotoRelay(id,true,0,false));assertNull(publicListingPhotoRelay("../private",false,0,true));assertNull(publicListingPhotoRelay(id,true,8,false))
    }
    @Test fun cacheTiersAndPrivateSessionsAreDistinct(){
        val p="owner/photo.jpg";assertNotEquals(listingPhotoMemoryKey(p,null,ListingPhotoSize.CARD),listingPhotoMemoryKey(p,null,ListingPhotoSize.FULL));assertNotEquals(photoCacheKey(p,"a"),photoCacheKey(p,"b"));assertNotEquals(photoCacheKey(p,null),photoCacheKey(p,"a"));assertTrue(photoCacheKey(p,null).startsWith("tehran-v1:"))
    }
    @Test fun otherListingDoesNotBreakAllFeed(){
        val row=JSONObject().put("id","12345678-1234-4234-8234-123456789abc").put("category","other").put("title","نمونه")
        val data=org.json.JSONArray().put(JSONObject().put("category","unknown")).put(row)
        val result=parsePublicMarketAds(data.toString()).single();assertEquals("سایر",result.label);assertTrue(result.officialUrl.contains("/all/?focus=ad:"));assertEquals(setOf("motor","car_wanted"),marketCategoryFilter(MarketplaceDestination.VEHICLES));assertTrue(marketCategoryFilter(MarketplaceDestination.ALL).contains("other"))
    }
    @Test fun fastFeedRejectsStalePrivateMalformedAndUnknownRows(){
        val nowMs=1_798_602_228_000L;val stamp="2026-12-30T03:43:48Z"
        val row=JSONObject().put("id","12345678-1234-4234-8234-123456789abc").put("category","other").put("title","نمونه").put("published_at",stamp).put("expires_at",JSONObject.NULL)
        val payload=JSONObject().put("v",1).put("propertyReady",true).put("snapshot",stamp).put("car",org.json.JSONArray()).put("catalog",org.json.JSONArray().put(row))
        assertNotNull(validNativeMixedFeed(payload.toString(),nowMs))
        assertNull(validNativeMixedFeed(payload.toString(),nowMs+300_000))
        row.put("category","private");assertNull(validNativeMixedFeed(payload.toString(),nowMs))
        row.put("category","other").put("photo_paths",org.json.JSONArray().put("https://foreign.example/secret"));assertNull(validNativeMixedFeed(payload.toString(),nowMs))
        row.remove("photo_paths");row.put("expires_at","2026-12-30T01:00:00Z");assertNull(validNativeMixedFeed(payload.toString(),nowMs))
        assertEquals(12,FAST_MARKET_PAGE)
    }
}
