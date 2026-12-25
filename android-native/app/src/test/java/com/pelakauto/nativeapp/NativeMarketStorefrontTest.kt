package com.pelakauto.nativeapp
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.json.JSONArray
import org.json.JSONObject

@RunWith(RobolectricTestRunner::class)
class NativeMarketStorefrontTest {
    @Test fun brokerIsShownOnlyInPropertyAndAvatarScopedToItsOwnId(){
        val broker="12345678-1234-4234-8234-123456789abc"
        val shop="22345678-1234-4234-8234-123456789abc"
        val photo="32345678-1234-4234-8234-123456789abc.jpg"
        val raw=JSONArray()
            .put(JSONObject().put("id",broker).put("category","business").put("trade_key","realestate").put("name","مشاور نمونه").put("city","رشت").put("avatar_path","$broker/$photo"))
            .put(JSONObject().put("id",shop).put("category","business").put("trade_key","art").put("name","فروشگاه نمونه").put("city","رشت").put("avatar_path","$broker/$photo"))
        val property=parsePublicMarketStorefronts(raw.toString(),marketStorefrontScope(MarketplaceDestination.PROPERTY))
        val market=parsePublicMarketStorefronts(raw.toString(),marketStorefrontScope(MarketplaceDestination.MARKET))
        assertEquals(listOf(broker),property.map{it.slug})
        assertEquals(listOf(shop),market.map{it.slug})
        assertEquals("$broker/$photo",property.single().avatarPath)
        assertNull(market.single().avatarPath)
        assertTrue(marketStorefrontUrl(property.single())!!.contains("/property/?store="))
        assertTrue(marketStorefrontUrl(market.single())!!.contains("/businesses/?store="))
    }
}
