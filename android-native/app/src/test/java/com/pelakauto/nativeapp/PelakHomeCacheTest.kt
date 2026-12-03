package com.pelakauto.nativeapp

import android.content.Context
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PelakHomeCacheTest {
    private lateinit var context: Context
    private lateinit var file: File
    @Before fun setup() {
        context = RuntimeEnvironment.getApplication()
        file = File(context.cacheDir, "public_home_cards_v1.json")
        file.delete()
    }
    private fun car(id: String = "one", status: String = "published") = Car(
        id = id, userId = "PRIVATE-OWNER", title = "آگهی تست",
        make = "Mazda", model = "3", trim = "", year = 2024, mileageKm = 2000,
        price = "123456789", priceNegotiable = false, currency = "IRR", country = "ایران",
        city = "رشت", description = "PRIVATE-DESCRIPTION", vehicleStatus = "ready",
        listingStatus = status, imagePaths = listOf("public/one.webp", "public/two.webp"),
        sellerPhone = "PRIVATE-PHONE", publishedAt = "2026-12-03T10:00:00Z")

    @Test fun onlyPublishedCardFieldsPersist() = runBlocking {
        val cache = PelakHomeCache(context)
        cache.write(listOf(car(), car(), car("draft", "draft")))
        val raw = file.readText()
        assertFalse(raw.contains("PRIVATE-OWNER"))
        assertFalse(raw.contains("PRIVATE-PHONE"))
        assertFalse(raw.contains("PRIVATE-DESCRIPTION"))
        assertFalse(raw.contains("public/two.webp"))
        val row = cache.read()!!.single()
        assertEquals("one", row.id)
        assertEquals("123456789", row.price)
        assertEquals(listOf("public/one.webp"), row.imagePaths)
        assertTrue(row.sellerPhone.isEmpty())
    }

    @Test fun emptyResponseReplacesOldCards() = runBlocking {
        val cache = PelakHomeCache(context)
        cache.write(listOf(car()))
        cache.write(emptyList())
        assertEquals(emptyList<Car>(), cache.read())
    }

    @Test fun expiredCorruptAndFutureSnapshotsIgnored() = runBlocking {
        val cache = PelakHomeCache(context)
        val now = System.currentTimeMillis()
        assertTrue(homeCacheFresh(now, now))
        assertFalse(homeCacheFresh(now - HOME_CACHE_TTL_MS - 1, now))
        assertFalse(homeCacheFresh(now + 1, now))
        file.writeText("not json")
        assertNull(cache.read())
        file.writeText("""{"savedAt":1,"cards":[]}""")
        assertNull(cache.read())
    }

    @Test fun snapshotIsBounded() = runBlocking {
        val cache = PelakHomeCache(context)
        cache.write((1..150).map { car(it.toString()) })
        assertEquals(HOME_CACHE_LIMIT, cache.read()!!.size)
    }
}
