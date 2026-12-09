package com.pelakauto.nativeapp

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.io.FileOutputStream

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28], manifest = Config.NONE)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PhotoFlowTest {
    @Test fun modelYearUsesBrandCalendarAndDigitsWithoutMutatingStoredValue() {
        assertEquals("2021", listingModelYearLabel(2021, "Audi"))
        assertEquals("۱۴۰۰", listingModelYearLabel(2021, "ايران‌خودرو"))
        assertEquals("۱۴۰۵", listingModelYearLabel(2026, " IKCO "))
        assertEquals("1400", listingModelYearLabel(1400, "سایپا"))
    }

    @Test fun onlyConfirmedPhoneFromTheCurrentAuthAccountIsUsed() {
        val user = org.json.JSONObject()
            .put("id", "owner").put("phone", "989121234567")
        assertNull(confirmedListingPhone(user, "owner"))
        user.put("phone_confirmed_at", "2026-12-09T14:00:00Z")
        assertNull(confirmedListingPhone(user, "different"))
        assertEquals("+989121234567", confirmedListingPhone(user, "owner"))
        user.put("phone", "invalid")
        assertNull(confirmedListingPhone(user, "owner"))
    }

    @Test fun phoneAssertionIsOnlySentWhenTheOwnerAccepted() {
        val privateDraft = org.json.JSONObject().contactConsentForListing(null)
        assertFalse(privateDraft.getBoolean("seller_contact_consent"))
        assertFalse(privateDraft.has("seller_phone"))
        val consented = org.json.JSONObject().contactConsentForListing("+989121234567")
        assertTrue(consented.getBoolean("seller_contact_consent"))
        assertEquals("+989121234567", consented.getString("seller_phone"))
    }

    @Test fun aFailedReplacementRetainsSavedSlotAndCheckpoint() {
        val context = RuntimeEnvironment.getApplication() as Context
        val saved = "owner/first.jpg"
        val second = "owner/second.jpg"
        val chosen = DraftPhoto(uri = Uri.parse("content://fixture/replacement"), fallbackPath = saved)
        val photos = listOf(chosen, DraftPhoto(path = second))
        assertEquals(listOf(saved, second), photos.mapNotNull { it.attachmentPath() })
        val checkpoint = DraftPhotoCheckpoint(context, "owner")
        checkpoint.save("replacement-test", photos, listOf(saved, second))
        assertEquals(photos, checkpoint.restore("replacement-test", listOf(saved, second)))
        val successful = chosen.copy(path = "owner/new.jpg")
        assertEquals(listOf("owner/new.jpg", second), listOf(successful, photos[1]).mapNotNull { it.attachmentPath() })
        checkpoint.clear("replacement-test")
    }

    @Test fun retryIsOnlyAvailableForTheFailedUnsentPhoto() {
        assertTrue(canRetryDraftPhoto(true, true, false, false, true))
        assertFalse(canRetryDraftPhoto(true, true, false, false, false))
        assertFalse(canRetryDraftPhoto(true, true, false, true, true))
        assertFalse(canRetryDraftPhoto(true, true, true, false, true))
        assertFalse(canRetryDraftPhoto(true, false, false, false, true))
        assertFalse(canRetryDraftPhoto(false, true, false, false, true))
    }

    @Test fun freeUploadSlotDoesNotWaitForSlowPhoto() = runBlocking {
        val queue = ArrayDeque(listOf(1, 2, 3))
        val slowRelease = kotlinx.coroutines.CompletableDeferred<Unit>()
        var active = 0
        var peak = 0
        val completed = mutableListOf<Int>()
        kotlinx.coroutines.withTimeout(2_000) {
            runDraftPhotoWorkers(claimNext = { queue.removeFirstOrNull() }) { photo ->
                active++
                peak = maxOf(peak, active)
                if (photo == 1) slowRelease.await()
                completed += photo
                active--
                if (photo == 3) slowRelease.complete(Unit)
            }
        }
        assertEquals(2, peak)
        assertEquals(listOf(2, 3, 1), completed)
    }

    @Test fun failedPhotoDoesNotStopTheOtherSevenAndRetryKeepsTheirIds() = runBlocking {
        val photos = List(8) { DraftPhoto() }
        val completed = mutableListOf<String>()
        val failed = mutableListOf<String>()
        uploadPhotoBatch(photos, { _, _ -> }, { photo ->
            if (photo == photos[2]) error("Network timeout")
            completed += photo.id
        }, { failed += it.id })
        assertEquals(7, completed.size)
        assertEquals(listOf(photos[2].id), failed)
        uploadPhotoBatch(photos.filter { it.id in failed }, { _, _ -> }, { completed += it.id }, { fail() })
        assertEquals(8, completed.distinct().size)
        assertEquals(photos.map { it.id }.toSet(), completed.toSet())
    }

    @Test fun pairedUploadsOverlapPreserveOrderAndIsolateFailures() = runBlocking {
        val photos = List(8) { DraftPhoto() }
        var active = 0
        var peak = 0
        val outcomes = photos.chunked(2).flatMap { pair ->
            uploadPhotoPair(pair) { photo ->
                active++
                peak = maxOf(peak, active)
                try {
                    kotlinx.coroutines.delay(if (photo == pair.first()) 20L else 1L)
                    if (photo == photos[2]) error("Simulated network failure")
                    photo.id
                } finally { active-- }
            }
        }
        assertEquals(2, peak)
        assertEquals(photos.map { it.id }, outcomes.map { it.first.id })
        assertEquals(7, outcomes.count { it.second.isSuccess })
        assertTrue(outcomes[2].second.isFailure)
        assertEquals(photos[2].id, uploadPhotoPair(listOf(photos[2])) { it.id }.single().second.getOrThrow())
    }

    @Test fun pairedPhotoUploadUsesFourWavesForEightImages() = runBlocking {
        val photos = List(8) { DraftPhoto() }
        var waves = 0
        val outcomes = photos.chunked(2).flatMap { pair ->
            waves++
            uploadPhotoPair(pair) { kotlinx.coroutines.delay(10); it.id }
        }
        assertEquals(4, waves)
        assertEquals(8, outcomes.count { it.second.isSuccess })
    }

    @Test fun encodingHonorsAllExifOrientationsAndDropsMetadata() {
        val context = RuntimeEnvironment.getApplication() as Context
        val bitmap = Bitmap.createBitmap(120, 80, Bitmap.Config.ARGB_8888)
        bitmap.eraseColor(Color.RED)
        val source = File(context.cacheDir, "orientation-input.jpg")
        FileOutputStream(source).use { bitmap.compress(Bitmap.CompressFormat.JPEG, 95, it) }
        bitmap.recycle()
        for (orientation in 1..8) {
            ExifInterface(source.absolutePath).apply {
                setAttribute(ExifInterface.TAG_ORIENTATION, orientation.toString())
                saveAttributes()
            }
            val bytes = preparePhoto(context.contentResolver, Uri.fromFile(source), 0)
            val result = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            assertNotNull(result)
            assertEquals(if (orientation in 5..8) 80 else 120, result.width)
            assertEquals(if (orientation in 5..8) 120 else 80, result.height)
            result.recycle()
            assertEquals(0, ExifInterface(bytes.inputStream()).rotationDegrees)
        }
        val rotated = preparePhoto(context.contentResolver, Uri.fromFile(source), 90)
        val result = BitmapFactory.decodeByteArray(rotated, 0, rotated.size)
        assertEquals(120, result.width)
        assertEquals(80, result.height)
        result.recycle()
    }

    @Test fun boundedPhotoPreparationReturnsValidJpegAndReportsUnreadableFiles() = runBlocking {
        val context = RuntimeEnvironment.getApplication() as Context
        val bitmap = Bitmap.createBitmap(120, 80, Bitmap.Config.ARGB_8888)
        val file = File(context.cacheDir, "bounded-input.jpg")
        FileOutputStream(file).use { bitmap.compress(Bitmap.CompressFormat.JPEG, 95, it) }
        bitmap.recycle()
        val bytes = preparePhotoBounded(context.contentResolver, Uri.fromFile(file), 90)
        val result = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        assertEquals(80, result.width)
        assertEquals(120, result.height)
        result.recycle()
        val missing = File(context.cacheDir, "missing-upload-test.jpg")
        assertTrue(runCatching { preparePhotoBounded(context.contentResolver, Uri.fromFile(missing), 0) }.isFailure)
    }

    @Test fun listingCompressionTargetPreservesSmallImageAndValidJpeg() {
        val context = RuntimeEnvironment.getApplication() as Context
        val bitmap = Bitmap.createBitmap(240, 180, Bitmap.Config.ARGB_8888)
        bitmap.eraseColor(Color.BLUE)
        val file = File(context.cacheDir, "listing-target.jpg")
        FileOutputStream(file).use { bitmap.compress(Bitmap.CompressFormat.JPEG, 95, it) }
        bitmap.recycle()
        val encoded = preparePhoto(context.contentResolver, Uri.fromFile(file), 0, 512 * 1024)
        assertTrue(encoded.size in 1..(512 * 1024))
        val result = BitmapFactory.decodeByteArray(encoded, 0, encoded.size)
        assertEquals(240, result.width)
        assertEquals(180, result.height)
        result.recycle()
    }

    @Test fun checkpointRestoresPendingPhotosAfterReopeningAndIsolatesAccounts() {
        val context = RuntimeEnvironment.getApplication() as Context
        val owner = "test-owner"
        val draft = "test-draft"
        val previous = "test-owner/previous.jpg"
        val uploaded = "test-owner/uploaded.jpg"
        val photos = listOf(DraftPhoto(path = previous), DraftPhoto(uri = Uri.parse("content://test/a"), path = uploaded),
            DraftPhoto(uri = Uri.parse("content://test/b"), rotation = 90))
        val store = DraftPhotoCheckpoint(context, owner)
        store.save(draft, photos, listOf(previous))
        val reopened = DraftPhotoCheckpoint(context, owner)
        assertEquals(photos, reopened.restore(draft, listOf(previous)))
        assertEquals(photos, reopened.restore(draft, listOf(previous, uploaded)))
        val later = photos + DraftPhoto(path = "test-owner/later.jpg")
        reopened.save(draft, later, listOf(previous), listOf(listOf(previous, uploaded)))
        assertEquals(later, reopened.restore(draft, listOf(previous, uploaded)))
        assertNull(reopened.restore(draft, listOf("other-device.jpg")))
        assertNull(DraftPhotoCheckpoint(context, "different-owner").restore(draft, listOf(previous)))
        assertNull(reopened.restore("different-draft", listOf(previous)))
        reopened.clear(draft)
        assertNull(reopened.restore(draft, listOf(previous)))
    }

    @Test fun threadRequestFiltersBothParticipantsBeforeLatestLimit() {
        val user = "11111111-1111-1111-1111-111111111111"
        val peer = "22222222-2222-2222-2222-222222222222"
        val listing = "33333333-3333-3333-3333-333333333333"
        val path = listingThreadPath(user, listing, peer)
        assertTrue(path.contains("and(sender_id.eq.$user,recipient_id.eq.$peer)"))
        assertTrue(path.contains("and(sender_id.eq.$peer,recipient_id.eq.$user)"))
        assertTrue(path.endsWith("&order=created_at.desc,id.desc&limit=200"))
        assertThrows(IllegalArgumentException::class.java) { listingThreadPath("invalid",listing,peer) }
    }

    @Test fun specFiltersMatchServerAndLocalConditions() {
        val f = VehicleSpecFilters(minCc="۱۶۰۰", maxHp="200", body="clean", thirdParty="valid")
        assertTrue(f.parameters().contains("&engine_cc=gte.1600"))
        assertTrue(f.parameters().contains("&engine_power_hp=lte.200"))
        assertTrue(f.parameters().contains("&body_condition=eq.clean"))
        assertTrue(f.parameters().contains("&third_party_insurance=eq.valid"))
        assertTrue(f.matches(VehicleCondition(1800,"180","clean",null,null,"valid")))
        assertFalse(f.matches(VehicleCondition(null,"180","clean",null,null,"valid")))
        assertFalse(f.matches(VehicleCondition(1800,"220","clean",null,null,"valid")))
        assertTrue(VehicleSpecFilters(body="unknown").matches(VehicleCondition()))
        assertTrue(VehicleSpecFilters(body="unknown").parameters().contains("body_condition.is.null"))
        assertFalse(VehicleSpecFilters(minCc="3000",maxCc="1000").valid())
        assertEquals("&id=is.null",VehicleSpecFilters(minCc="3000",maxCc="1000").parameters())
        assertEquals("",VehicleSpecFilters().parameters())
    }

    @Test fun ownerReviewStatusTakesPrecedenceOverDraftSubmission() {
        assertEquals("پیش‌نویس", ownerListingStatusLabel("draft", null, false))
        assertEquals("در انتظار بررسی", ownerListingStatusLabel("draft", null, true))
        assertEquals("نیازمند اصلاح", ownerListingStatusLabel("draft", "needs_revision", true))
        assertEquals("در انتظار بررسی مجدد", ownerListingStatusLabel("draft", "resubmitted", true))
        assertEquals("منتشرشده", ownerListingStatusLabel("published", "resubmitted", true))
        assertEquals("وضعیت بررسی نامشخص", ownerListingStatusLabel("draft", "unexpected", false))
    }

    @Test fun vehicleSpecsRoundTripAndValidation() {
        val specs = VehicleCondition(2500, "187.5", "minor_paint", "healthy", "valid", "expired")
        val json = specs.applyTo(org.json.JSONObject())
        assertEquals(specs, VehicleCondition.fromJson(json))
        assertTrue(VehicleCondition().applyTo(org.json.JSONObject()).isNull("engine_cc"))
        assertEquals("2500.5", normalizedSpecNumber("۲۵۰۰٫۵"))
        assertTrue(validVehicleNumbers("2500", "187.50"))
        assertTrue(validVehicleNumbers("", ""))
        assertFalse(validVehicleNumbers("-1", "187"))
        assertFalse(validVehicleNumbers("2500", "3001"))
        assertFalse(validVehicleNumbers("2500", "187.555"))
    }

    @Test fun photoRecoveryRequiresExactFilenameAndByteCount() {
        val rows = """[{"name":"photo.jpg","metadata":{"size":200704}},{"name":"other.jpg","metadata":{"size":100}}]"""
        assertTrue(matchesUploadedPhoto(rows, "photo.jpg", 200704))
        assertFalse(matchesUploadedPhoto(rows, "photo.jpg", 200705))
        assertFalse(matchesUploadedPhoto(rows, "other.jpg", 200704))
        assertFalse(matchesUploadedPhoto(rows, "oto.jpg", 200704))
        assertFalse(matchesUploadedPhoto("{}", "photo.jpg", 200704))
        assertFalse(matchesUploadedPhoto("""[{"name":"photo.jpg"}]""", "photo.jpg", 200704))
    }

    @Test fun serverFiltersContainRangesAndStableSortBeforePagination() {
        val query = ListingFilters(minPrice = "۵۰۰۰۰۰۰۰۰", maxYear = "۲۰۲۶",
            currency = "IRR", photos = true, sort = "ارزان‌ترین").parameters()
        assertTrue(query.contains("price=gte.5000000000"))
        assertTrue(query.contains("year=lte.2026"))
        assertTrue(query.contains("currency=eq.IRR"))
        assertTrue(query.contains("order=price.asc.nullslast,id.desc"))
        assertTrue(query.contains("image_paths=neq."))
    }
}
