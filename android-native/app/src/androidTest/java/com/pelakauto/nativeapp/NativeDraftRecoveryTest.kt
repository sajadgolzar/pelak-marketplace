package com.pelakauto.nativeapp

import android.graphics.Bitmap
import android.net.Uri
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.util.UUID

class NativeDraftRecoveryTest {
    @get:Rule val compose=createComposeRule()
    private val context get()=ApplicationProvider.getApplicationContext<android.content.Context>()
    private fun fixture():File = File(context.cacheDir,"qa-draft-"+UUID.randomUUID()+".png").apply {
        val b=Bitmap.createBitmap(480,360,Bitmap.Config.ARGB_8888)
        b.eraseColor(0xff136c52.toInt())
        outputStream().use{check(b.compress(Bitmap.CompressFormat.PNG,100,it))}
        b.recycle()
    }
    @Test fun durableFormAndImagePreparationRestoreWithoutSendingAnyNetworkRequest() {
        val owner="qa-owner-"+UUID.randomUUID()
        val key=UUID.randomUUID().toString()
        val file=fixture()
        val photo=DraftPhoto(uri=Uri.fromFile(file))
        val fields=mapOf("title" to "خودروی نمونه آزمایشی","make" to "پژو","model" to "۲۰۷",
            "year" to "2024","country" to "ایران","province" to "گیلان","city" to "رشت",
            "description" to "توضیح آزمایشی محفوظ","price" to "100000000")
        val store=LocalVehicleDraftStore(context,owner)
        val checkpoint=DraftPhotoCheckpoint(context,owner)
        store.save(LocalVehicleDraft(key,false,null,fields,2))
        checkpoint.saveSelection(key,listOf(photo),emptyList())
        val session=PelakSession("invalid-qa-only",owner,"","invalid-qa-only",Long.MAX_VALUE)
        try {
            check(LocalVehicleDraftStore(context,"different-owner").load()==null)
            check(LocalVehicleDraftStore(context,owner).load()?.id==key)
            compose.setContent {MaterialTheme {
                DraftPanel(PelakApi(),session,null,false,onSaved={error("no live writes permitted")},loadVerifiedPhone={"+989000000001"})
            }}
            compose.onNodeWithTag("listing-editor").performScrollToNode(hasText("توضیح آزمایشی محفوظ"))
            compose.onNodeWithText("توضیح آزمایشی محفوظ").assertIsDisplayed()
            val status=hasTestTag("draft-photo-status-"+photo.id)
            compose.onNodeWithTag("listing-editor").performScrollToNode(status)
            compose.waitUntil(15000){compose.onAllNodes(status and hasText("آمادهٔ ارسال")).fetchSemanticsNodes().isNotEmpty()}
            compose.onNodeWithTag("listing-editor").performScrollToNode(status)
            compose.onNode(status and hasText("آمادهٔ ارسال")).assertIsDisplayed()
            check(jpegBytesValid(runBlocking {
                PreparedDraftPhotos(context,owner,key,prepare={error("prepared bytes missing after reported readiness")}).bytes(photo)
            }))
        } finally {
            store.clear(key);checkpoint.clear(key)
            runBlocking{PreparedDraftPhotos(context,owner,key).prune(emptyList())}
            file.delete()
        }
    }

    @Test fun interruptedUploadRestoresSamePreparedBytesAndStableDraftWithoutDuplicateWrite()=runBlocking {
        val owner="qa-owner-"+UUID.randomUUID()
        val key=UUID.randomUUID().toString()
        val file=fixture()
        val photo=DraftPhoto(uri=Uri.fromFile(file))
        val store=LocalVehicleDraftStore(context,owner)
        val checkpoint=DraftPhotoCheckpoint(context,owner)
        try {
            val cache=PreparedDraftPhotos(context,owner,key)
            val first=cache.bytes(photo)
            check(jpegBytesValid(first))
            store.save(LocalVehicleDraft(key,true,null,mapOf("title" to "fixture"),2))
            checkpoint.saveSelection(key,listOf(photo),emptyList())
            // Force a new store/cache object as after a process restart. The prepared bytes
            // are read from app-private cache, not the gallery nor a network endpoint.
            val recreated=PreparedDraftPhotos(context,owner,key,prepare={error("cached bytes should be reused")})
            val restored=DraftPhotoCheckpoint(context,owner).restoreLocal(key)!!.single()
            check(restored.id==photo.id && recreated.bytes(restored).contentEquals(first))
            var inserts=0
            var stored:DraftCreation?=null
            val draft=recoverNativeDraft(false,read={stored},write={
                inserts++;stored=DraftCreation(key,emptyList());throw java.io.IOException("ack lost")
            })
            check(draft.recovered && inserts==1)
            check(LocalVehicleDraftStore(context,owner).load()?.attempted==true)
            val resumed=recoverNativeDraft(true,read={stored},write={inserts++;error("duplicate write")})
            check(resumed.id==key && inserts==1)
            val fixturePath="$owner/${photo.id}.jpg"
            val failed=uploadPhotoPair(listOf(restored),upload={throw java.io.IOException("offline")})
            check(failed.single().second.isFailure)
            val retried=uploadPhotoPair(listOf(restored),upload={p->check(recreated.bytes(p).contentEquals(first));fixturePath})
            check(retried.single().second.getOrThrow()==fixturePath)
            checkpoint.save(key,listOf(restored.copy(path=fixturePath)),emptyList(),listOf(listOf(fixturePath)))
            check(checkpoint.restore(key,listOf(fixturePath))?.single()?.path==fixturePath)
            check(checkpoint.restore(key,listOf("other-device-change.jpg"))==null)
        } finally {
            store.clear(key);checkpoint.clear(key)
            PreparedDraftPhotos(context,owner,key).prune(emptyList())
            file.delete()
        }
    }
    @Test fun freshVehicleFormStartsWithPhotoSelectionWithoutAnyWrite(){
        val owner="qa-fresh-"+java.util.UUID.randomUUID()
        val session=PelakSession("fixture-only",owner,"","fixture-only",Long.MAX_VALUE)
        compose.setContent{MaterialTheme{DraftPanel(PelakApi(),session,null,false,onSaved={error("no live write")},loadVerifiedPhone={null})}}
        compose.onNodeWithTag("draft-first-photo-panel").assertIsDisplayed()
        compose.onNodeWithText("افزودن عکس").assertIsDisplayed()
        compose.onNodeWithTag("listing-editor").performScrollToNode(hasText("عنوان آگهی",substring=true))
        compose.onNodeWithText("عنوان آگهی",substring=true).assertExists()
    }

    @Test fun finalCategoryChangeKeepsVehicleDraftAndPhotoCheckpointWithoutNetworkWrites(){
        val owner="qa-switch-owner-"+UUID.randomUUID()
        val key=UUID.randomUUID().toString()
        val file=fixture()
        val photo=DraftPhoto(uri=Uri.fromFile(file))
        val store=LocalVehicleDraftStore(context,owner)
        val checkpoint=DraftPhotoCheckpoint(context,owner)
        val fields=mapOf("title" to "عنوان محفوظ","make" to "پژو","model" to "۲۰۷","year" to "2024",
            "country" to "ایران","province" to "گیلان","city" to "رشت","description" to "توضیح محفوظ","price" to "100000000")
        store.save(LocalVehicleDraft(key,false,null,fields,2))
        checkpoint.saveSelection(key,listOf(photo),emptyList())
        val session=PelakSession("invalid-qa-only",owner,"","invalid-qa-only",Long.MAX_VALUE)
        var choice:RegistrationCategoryChoice?=null
        try{
            compose.setContent {MaterialTheme {
                DraftPanel(PelakApi(),session,null,false,onSaved={error("no live writes permitted")},
                    onChooseRegistrationCategory={choice=it},loadVerifiedPhone={"+989000000001"})
            }}
            val editor=compose.onNodeWithTag("listing-editor")
            editor.performScrollToNode(hasTestTag("register-category-picker"))
            compose.onNodeWithText("وسایل نقلیه / خودرو").assertIsDisplayed()
            compose.onNodeWithTag("register-category-picker").performClick()
            compose.onNodeWithTag("register-category-group-املاک").performClick()
            compose.onNodeWithTag("register-category-option-property").performClick()
            compose.runOnIdle{
                check(choice?.destination==MarketplaceDestination.REGISTER_PROPERTY)
                val persisted=store.load()!!
                check(persisted.id==key && persisted.step==2 && persisted.fields["title"]=="عنوان محفوظ" &&
                    persisted.fields["description"]=="توضیح محفوظ")
                check(checkpoint.restoreLocal(key)!!.single().id==photo.id)
            }
        }finally{
            store.clear(key);checkpoint.clear(key)
            runBlocking{PreparedDraftPhotos(context,owner,key).prune(emptyList())}
            file.delete()
        }
    }
}
