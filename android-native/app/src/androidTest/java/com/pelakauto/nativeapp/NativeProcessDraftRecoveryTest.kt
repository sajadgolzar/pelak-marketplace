package com.pelakauto.nativeapp

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Process
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.exifinterface.media.ExifInterface
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test
import org.junit.Assume.assumeTrue
import java.io.File
import java.security.MessageDigest
import java.util.UUID

/**
 * CI runs seedUntilForceStopped in its own instrumentation process, waits for the
 * committed marker and kills the app using adb am force-stop. The verify phase
 * runs in a newly launched process. Never creates a real account or writes to API.
 */
class NativeProcessDraftRecoveryTest {
    @get:Rule val compose=createComposeRule()
    private val context get()=ApplicationProvider.getApplicationContext<android.content.Context>()
    private val owner="qa-force-stop-owner"
    private val marker get()=File(context.filesDir,"qa-force-stop-draft.json")
    private val source get()=File(context.filesDir,"qa-force-stop-original.jpg")
    private fun sha(bytes:ByteArray)=MessageDigest.getInstance("SHA-256").digest(bytes).joinToString(""){"%02x".format(it)}
    private val fields=mapOf("title" to "خودروی آزمایشی بازیابی", "make" to "پژو", "model" to "۲۰۷",
        "year" to "2024","country" to "ایران","province" to "گیلان","city" to "رشت",
        "description" to "فرم محفوظ پس از توقف فرایند","price" to "100000000")

    @Test fun seedUntilForceStopped() {
        marker.delete()
        val key=UUID.randomUUID().toString()
        val b=Bitmap.createBitmap(480,360,Bitmap.Config.ARGB_8888)
        b.eraseColor(0xff136c52.toInt())
        source.outputStream().use{check(b.compress(Bitmap.CompressFormat.JPEG,95,it))}
        b.recycle()
        val photo=DraftPhoto(uri=Uri.fromFile(source),rotation=90)
        val store=LocalVehicleDraftStore(context,owner)
        store.load()?.let{store.clear(it.id)}
        store.save(LocalVehicleDraft(key,true,null,fields,2))
        DraftPhotoCheckpoint(context,owner).saveSelection(key,listOf(photo),emptyList())
        val bytes=runBlocking{PreparedDraftPhotos(context,owner,key).bytes(photo)}
        check(jpegBytesValid(bytes))
        val data=JSONObject().put("pid",Process.myPid()).put("draft",key).put("photo",photo.id).put("sha",sha(bytes))
        val temp=File(context.filesDir,"qa-force-stop-draft.tmp")
        temp.writeText(data.toString());check(temp.renameTo(marker))
        // Do not finish instrumentation; adb verifies this PID exists and kills it.
        Thread.sleep(120000)
        error("QA host did not force-stop the seeded process")
    }

    @Test fun restoreAfterForceStop() {
        val data=JSONObject(marker.readText())
        val key=data.getString("draft")
        check(Process.myPid()!=data.getInt("pid"))
        val store=LocalVehicleDraftStore(context,owner)
        val checkpoint=DraftPhotoCheckpoint(context,owner)
        val session=PelakSession("invalid-qa-only",owner,"","invalid-qa-only",Long.MAX_VALUE)
        try {
            val draft=store.load()!!
            check(draft.id==key && draft.attempted && draft.serverId==null && draft.fields==fields && draft.step==2)
            check(LocalVehicleDraftStore(context,"qa-other-owner").load()==null)
            val photo=checkpoint.restoreLocal(key)!!.single()
            check(photo.id==data.getString("photo") && photo.rotation==90)
            check(DraftPhotoCheckpoint(context,"qa-other-owner").restoreLocal(key)==null)
            val bytes=runBlocking{PreparedDraftPhotos(context,owner,key,prepare={error("prepared cache missing after kill")}).bytes(photo)}
            check(sha(bytes)==data.getString("sha"))
            val decoded=BitmapFactory.decodeByteArray(bytes,0,bytes.size)!!
            check(decoded.width==360 && decoded.height==480);decoded.recycle()
            compose.setContent {MaterialTheme {
                DraftPanel(PelakApi(),session,null,false,onSaved={error("no live writes permitted")},loadVerifiedPhone={"+989000000001"})
            }}
            compose.onNodeWithTag("listing-editor").performScrollToNode(hasText(fields.getValue("description")))
            compose.onNodeWithText(fields.getValue("description")).assertIsDisplayed()
            val status=hasTestTag("draft-photo-status-"+photo.id)
            compose.onNodeWithTag("listing-editor").performScrollToNode(status)
            compose.waitUntil(15000){compose.onAllNodes(status and hasText("آمادهٔ ارسال")).fetchSemanticsNodes().isNotEmpty()}
            compose.onNodeWithTag("listing-editor").performScrollToNode(status)
            compose.onNode(status and hasText("آمادهٔ ارسال")).assertIsDisplayed()
            check(jpegBytesValid(runBlocking {
                PreparedDraftPhotos(context,owner,key,prepare={error("prepared bytes missing after reported readiness")}).bytes(photo)
            }))
            android.util.Log.i("PELAK_QA_DRAFT","FORCE_STOP_RECOVERY_OK old="+data.getInt("pid")+" new="+Process.myPid())
        } finally {
            store.clear(key);checkpoint.clear(key)
            runBlocking{PreparedDraftPhotos(context,owner,key).prune(emptyList())}
            source.delete();marker.delete()
        }
    }

    @Test fun realExifJpegRoundTripAndInvalidPhoto()=runBlocking {
        val file=File(context.cacheDir,"qa-exif-orientation.jpg")
        val invalid=File(context.cacheDir,"qa-invalid-input.jpg")
        val b=Bitmap.createBitmap(120,80,Bitmap.Config.ARGB_8888)
        b.eraseColor(0xff336699.toInt())
        file.outputStream().use{check(b.compress(Bitmap.CompressFormat.JPEG,95,it))};b.recycle()
        try {
            for(orientation in 1..8){
                ExifInterface(file.absolutePath).apply{
                    setAttribute(ExifInterface.TAG_ORIENTATION,orientation.toString())
                    setAttribute(ExifInterface.TAG_GPS_LATITUDE,"10/1,20/1,30/1")
                    setAttribute(ExifInterface.TAG_GPS_LATITUDE_REF,"N")
                    saveAttributes()
                }
                val bytes=preparePhotoBounded(context.contentResolver,Uri.fromFile(file),0,512*1024)
                check(jpegBytesValid(bytes) && bytes.size<=512*1024)
                val image=BitmapFactory.decodeByteArray(bytes,0,bytes.size)!!
                check(image.width==(if(orientation in 5..8)80 else 120))
                check(image.height==(if(orientation in 5..8)120 else 80))
                image.recycle()
                val metadata=ExifInterface(bytes.inputStream())
                check(metadata.rotationDegrees==0 && metadata.latLong==null)
            }
            invalid.writeText("not an image")
            check(runCatching{preparePhotoBounded(context.contentResolver,Uri.fromFile(invalid),0)}.isFailure)
            invalid.delete()
            check(runCatching{preparePhotoBounded(context.contentResolver,Uri.fromFile(invalid),0)}.isFailure)
        }finally{file.delete();invalid.delete()}
    }

    @Test fun realHeicFixtureDecodesToJpeg()=runBlocking {
        val file=File(context.filesDir,"qa-generated-fixture.heic")
        assumeTrue("Host ImageMagick HEIC encoder unavailable; fixture not generated",file.isFile)
        try {
            val raw=file.readBytes()
            check(raw.size>12 && String(raw.copyOfRange(4,8),Charsets.US_ASCII)=="ftyp")
            val bytes=preparePhotoBounded(context.contentResolver,Uri.fromFile(file),0,512*1024)
            check(jpegBytesValid(bytes) && bytes.size<=512*1024)
            val result=BitmapFactory.decodeByteArray(bytes,0,bytes.size)!!
            check(result.width==160 && result.height==120);result.recycle()
            android.util.Log.i("PELAK_QA_DRAFT","HEIC_REAL_FIXTURE_DECODE_OK")
            Unit
        }finally{file.delete()}
    }
}
