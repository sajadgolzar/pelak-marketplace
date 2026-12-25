package com.pelakauto.nativeapp

import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28], manifest = Config.NONE)
class DraftCreationLocationTest {
    @Test fun exactWebLocationDatasetAndDependentSelection() {
        val catalog=parseIranLocationData(File("src/main/assets/iran-provinces-cities.json").readText())
        assertEquals(31,catalog.size)
        assertEquals(1478,catalog.values.sumOf { it.size })
        assertTrue(validListingLocation("ایران","گیلان","رشت",catalog))
        assertFalse(validListingLocation("ایران","تهران","رشت",catalog))
        assertFalse(validListingLocation("ایران","","رشت",catalog))
        assertFalse(validListingLocation("ایران","گیلان","شهر خیالی",catalog))
        assertEquals("گیلان",inferredProvince("رشت",catalog))
        assertTrue(validListingLocation("امارات","","دبی",catalog))
        val duplicated=catalog.values.flatten().groupingBy { it }.eachCount().entries.first { it.value>1 }.key
        assertEquals("",inferredProvince(duplicated,catalog))
    }
    @Test fun lostAcknowledgementNeverCreatesSecondDraft()= runBlocking {
        var row:DraftCreation?=null
        var inserts=0
        val first=recoverNativeDraft(false,read={row},write={
            inserts++; row=DraftCreation("fixture-id",emptyList()); throw java.io.IOException("lost acknowledgement")
        })
        assertTrue(first.recovered)
        val again=recoverNativeDraft(true,read={row},write={inserts++;error("duplicate insert")})
        assertEquals(first,again)
        assertEquals(1,inserts)
    }
    @Test fun unavailableLookupDoesNotCreateAnotherDraft()=runBlocking {
        var writes=0
        val failure=runCatching { recoverNativeDraft(true,read={throw java.io.IOException("offline")},write={writes++;error("must not write")}) }
        assertTrue(failure.isFailure)
        assertEquals(0,writes)
    }
    @Test fun rejectOtherOwnerOrNonDraft() {
        val row=JSONObject().put("id","id").put("user_id","owner").put("listing_status","draft")
        assertEquals("id",parseOwnedDraftCreation(row,"owner","id").id)
        assertTrue(runCatching{parseOwnedDraftCreation(row,"different","id")}.isFailure)
        row.put("listing_status","published")
        assertTrue(runCatching{parseOwnedDraftCreation(row,"owner","id")}.isFailure)
    }
}
