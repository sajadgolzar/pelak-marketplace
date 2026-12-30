package com.pelakauto.nativeapp

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.*
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.json.JSONArray
import org.junit.Rule
import org.junit.Test
import java.util.UUID

class NativeCategorySocialTest {
    @get:Rule val compose=createComposeRule()
    private val session=PelakSession("fixture-only","qa-owner","fixture@example.invalid","fixture-only",Long.MAX_VALUE)
    private fun ad(category:String="services",id:String=UUID.randomUUID().toString())=
        NativeMarketAd(id,category,"نمونه آزمایشی "+category,"رشت",emptyMap(),"1000000","offer",emptyList(),null)
    private fun stats(vote:Int=0,saved:Boolean=false,owner:Boolean=false)=JSONObject()
        .put("likes",if(vote==1)1 else 0).put("dislikes",if(vote == -1)1 else 0).put("comments",0)
        .put("my_vote",vote).put("bookmarked",saved).put("is_owner",owner)

    @Test fun allCategoryIdentifiersUseOnlyScopedTransportAndExactAcknowledgements()=runBlocking {
        val records=publicMarketCategories.map{ad(it)}
        val values=mutableMapOf<String,JSONObject>()
        var writes=0
        val state=categorySocialState(PelakApi()){action,data,actor->
            val id=data.optString("listing_id")
            when(action){
                "status"->JSONObject().put("enabled",true)
                "stats"->values[id]?:stats()
                "vote"->{check(actor==session && records.any{it.id==id});writes++
                    val vote=data.getInt("vote");values[id]=stats(vote,values[id]?.optBoolean("bookmarked")?:false)
                    JSONObject().put("vote",vote)}
                "bookmark"->{check(actor==session && records.any{it.id==id});writes++
                    val saved=data.getBoolean("saved");values[id]=stats(values[id]?.optInt("my_vote")?:0,saved)
                    JSONObject().put("saved",saved)}
                else->error("unexpected transport "+action)
            }
        }
        state.activate()
        for(record in records){
            state.refresh(record.id,null)
            check(validCategorySocialStats(state.stats.getValue(record.id)))
            state.vote(record.id,1,session)
            check(state.stats.getValue(record.id).optInt("my_vote")==1)
            state.categoryBookmark(record.id,session)
            check(state.stats.getValue(record.id).optBoolean("bookmarked"))
            state.categoryBookmark(record.id,session)
            check(!state.stats.getValue(record.id).optBoolean("bookmarked"))
        }
        check(writes==records.size*3)
        val publicFacts=marketDetailFacts(ad("property").copy(details=mapOf("پارکینگ" to "دارد","توضیحات ملک" to "توضیح","private_number" to "hidden")))
        check(publicFacts.map{it.first}.toSet()==setOf("پارکینگ","توضیحات ملک"))
        check(marketDetailFacts(ad("services").copy(details=mapOf("رستهٔ شغلی" to "craftshop"))).single().second=="فروشگاه محصولات هنری")
        check(runCatching{state.call("bookmark",JSONObject().put("listing_id",records.first().id).put("saved",true),null)}.isFailure)
        check(runCatching{state.call("vote",JSONObject().put("listing_id","not-an-id").put("vote",1),session)}.isFailure)
        check(runCatching{validateCategorySocialResponse("bookmark",JSONObject().put("saved",true),JSONObject().put("saved",false))}.isFailure)
        val ownerAd=ad()
        values[ownerAd.id]=stats(owner=true)
        state.refresh(ownerAd.id,session)
        val oldWrites=writes
        state.vote(ownerAd.id,1,session)
        check(writes==oldWrites)
    }
    @Test fun guestAndDisabledControlsDoNotPretendToWrite() {
        val listing=ad()
        var enabled by mutableStateOf(false)
        var login=0
        var writes=0
        val state=categorySocialState(PelakApi()){action,_,actor->
            when(action){
                "status"->JSONObject().put("enabled",enabled)
                "stats"->{check(actor==null);stats()}
                else->{writes++;error("guest write")}
            }
        }
        compose.setContent {MaterialTheme {
            LaunchedEffect(enabled){state.activate()}
            NativeCategorySocialActions(listing,state,null,{login++},{},{})
        }}
        compose.onNodeWithContentDescription("نشان").assertIsNotEnabled()
        compose.runOnIdle{enabled=true}
        compose.waitUntil(8000){runCatching{compose.onNodeWithContentDescription("نشان").assertIsEnabled();true}.getOrDefault(false)}
        compose.onNodeWithContentDescription("نشان").performClick()
        compose.runOnIdle{check(login==1 && writes==0)}
    }
    @Test fun bookmarkListUsesPublicProjectionAndOwnAccount() {
        val listing=ad("property")
        var saved=true
        val state=categorySocialState(PelakApi()){action,data,actor->
            when(action){
                "my_bookmarks"->{check(actor==session)
                    if(saved)JSONArray().put(JSONObject().put("id",listing.id).put("category",listing.category).put("created_at","2026-12-25T01:00:00Z")) else JSONArray()}
                "stats"->stats(saved=saved)
                "bookmark"->{check(actor==session && data.optString("listing_id")==listing.id);saved=data.getBoolean("saved");JSONObject().put("saved",saved)}
                else->error("unexpected")
            }
        }.apply{enabled=true}
        compose.setContent{MaterialTheme{NativeCategoryBookmarks(PelakApi(),state,session,{},{},
            projection={ids->check(ids.all{it==listing.id});if(ids.isEmpty())emptyList()else listOf(listing)})}}
        compose.onNodeWithTag("category-bookmarks").assertIsDisplayed()
        compose.waitUntil(8000){compose.onAllNodesWithContentDescription("حذف نشان").fetchSemanticsNodes().isNotEmpty()}
        compose.onNodeWithContentDescription("حذف نشان").performClick()
        compose.waitUntil(8000){compose.onAllNodesWithText("هنوز آگهی دیگری نشان نکرده‌ای.").fetchSemanticsNodes().isNotEmpty()}
        compose.runOnIdle{check(!saved)}
    }
    @Test fun reportsOnlyShowSuccessFromRealAcknowledgementAndAvatarUsesPublicPath() {
        val listing=ad("motor")
        var requests=0
        compose.setContent{MaterialTheme{NativeCategoryReportDialog(listing,session,PelakApi(),{},
            report={reason->check(reason=="گزارش آزمایشی");requests++;false})}}
        compose.onNodeWithTag("category-report-send").assertIsNotEnabled()
        compose.onNodeWithTag("category-report-reason").performTextInput("گزارش آزمایشی")
        compose.onNodeWithTag("category-report-send").performClick()
        compose.onNodeWithText("قبلاً این آگهی را گزارش کرده‌ای.").assertIsDisplayed()
        compose.runOnIdle{check(requests==1)}
        val path=UUID.randomUUID().toString()+"/avatar.jpg"
        val api=PelakApi()
        check(api.socialAvatarUrl(path,"fixture")?.contains("/storage/v1/object/public/pelak-social-avatars/")==true)
        check(api.socialAvatarUrl("../private.jpg","fixture")==null)
    }
    @Test fun categoryCommentsUseExistingPublicCommentGatewayPayload() {
        val listing=ad("jobs")
        val commentId=UUID.randomUUID().toString()
        var posted=false
        val state=categorySocialState(PelakApi()){action,data,actor->
            when(action){
                "comments"->{check(data.optString("listing_id")==listing.id)
                    if(posted)JSONArray().put(JSONObject().put("id",commentId).put("display_name","نمونه").put("body","دیدگاه آزمایشی").put("created_at","2026-12-25T01:00:00Z")) else JSONArray()}
                "post"->{check(actor==session && data.optString("listing_id")==listing.id && data.optBoolean("public_confirmed") && data.optString("body")=="دیدگاه آزمایشی");posted=true;JSONObject().put("id",commentId)}
                "stats"->stats()
                else->error("unexpected")
            }
        }.apply{enabled=true}
        compose.setContent{MaterialTheme{NativeCommentsDialog(state,listing.cardPresentation(),session,{},{})}}
        compose.onNode(hasSetTextAction()).performTextInput("دیدگاه آزمایشی")
        compose.onNodeWithText("ارسال").performClick()
        compose.waitUntil(8000){compose.onAllNodesWithText("دیدگاه آزمایشی").fetchSemanticsNodes().isNotEmpty()}
        compose.runOnIdle{check(posted)}
    }
    @Test fun detailHasOneWorkingShareBothBeforeAndAfterSocialCapability() {
        val listing=ad("property")
        var shares=0
        var reads=0
        var available by mutableStateOf(false)
        val state=categorySocialState(PelakApi()){action,_,_->
            if(action=="stats"){reads++;if(available)stats().put("likes",123456).put("dislikes",9999).put("comments",30) else JSONObject()} else error("unexpected")
        }
        compose.setContent{MaterialTheme{
            LaunchedEffect(available){if(state.enabled)state.refresh(listing.id,null)}
            NativeMarketDetail(listing,PelakApi(),{},contactLoader={null},social=state,onShare={shares++})
        }}
        val labels=listOf("لایک","دیسلایک","دیدگاه‌ها","اشتراک‌گذاری","نشان")
        fun bounds()=labels.map{label->compose.onNodeWithContentDescription(label).assertIsDisplayed().fetchSemanticsNode().boundsInRoot}
        compose.onNodeWithContentDescription("اشتراک‌گذاری").performScrollTo()
        val before=bounds()
        compose.onNodeWithTag("category-standalone-share").assertDoesNotExist()
        compose.onAllNodesWithContentDescription("اشتراک‌گذاری").assertCountEquals(1)
        compose.onNodeWithContentDescription("اشتراک‌گذاری").performClick()
        compose.runOnIdle{check(shares==1);state.enabled=true}
        compose.waitUntil(8000){reads>0}
        check(bounds()==before){"Icon row moved while capability was loading"}
        compose.onNodeWithContentDescription("اشتراک‌گذاری").performClick()
        compose.runOnIdle{check(shares==2);available=true}
        compose.waitUntil(8000){state.stats[listing.id]?.optInt("likes")==123456}
        check(bounds()==before){"Icon row moved after multi-digit counters loaded"}
        compose.onNodeWithTag("category-standalone-share").assertDoesNotExist()
        compose.onAllNodesWithContentDescription("اشتراک‌گذاری").assertCountEquals(1)
        compose.onNodeWithContentDescription("اشتراک‌گذاری").performClick()
        compose.runOnIdle{check(shares==3)}
    }

}
