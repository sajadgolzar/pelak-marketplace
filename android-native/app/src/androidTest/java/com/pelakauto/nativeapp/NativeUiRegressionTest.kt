package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test

class NativeUiRegressionTest {
    @get:Rule val compose = createComposeRule()
    private fun car(i: Int = 0) = Car("fixture-$i","seller","آگهی نمونه $i","Toyota","Camry","",2020,45000,"18500000000",false,"IRR","ایران","رشت","نمونه آزمایشی","ready","published",emptyList(),"")
    private val session = PelakSession("fixture-token","fixture-user","fixture@example.invalid","fixture-refresh",Long.MAX_VALUE)
    private fun comment(id: String, body: String, replies: Int = 0) = JSONObject().put("id",id).put("body",body)
        .put("display_name","کاربر نمونه").put("created_at","2026-12-05T12:00:00Z").put("likes",0).put("replies",replies)
    @Test fun ownedListingCardHasDetailsButNoBookmark() {
        var opened = false
        compose.setContent {
            MaterialTheme {
                CarRow(car = car(), session = session, ownerList = true,
                    onFavorite = { error("Own listing must not offer a bookmark") }, onClick = { opened = true })
            }
        }
        compose.onNodeWithText("☆ نشان").assertDoesNotExist()
        compose.onNodeWithText("مشاهده جزئیات").assertIsDisplayed().performClick()
        compose.runOnIdle { check(opened) }
    }

    @Test fun photoRetryAppearsOnlyAfterFailureAndDisappearsWhenTapped() {
        val one = DraftPhoto(uri = android.net.Uri.parse("content://fixture/photo-one"))
        val two = DraftPhoto(uri = android.net.Uri.parse("content://fixture/photo-two"))
        var active by mutableStateOf(setOf(two.id))
        var errors by mutableStateOf(mapOf(two.id to "ارسال ناموفق"))
        var retried = ""
        compose.setContent {
            MaterialTheme {
                DraftPhotoEditor(listOf(one, two), errors, "fixture", true, active, onRetry = {
                    retried = it
                    errors = errors - it
                    active = active + it
                }) {}
            }
        }
        compose.onNodeWithText("تلاش مجدد").assertDoesNotExist()
        compose.runOnIdle { active = emptySet() }
        compose.onAllNodesWithText("تلاش مجدد").assertCountEquals(1)
        compose.onNodeWithText("تلاش مجدد").performClick()
        compose.onNodeWithText("تلاش مجدد").assertDoesNotExist()
        compose.runOnIdle { check(retried == two.id) }
    }
    @Test fun feedScrollAndActionLayoutOnNarrowScreen() {
        var opened by mutableStateOf(false)
        val savedIds = mutableStateListOf<String>()
        val state = NativeSocialState(PelakApi()) { action,_,_ ->
            when(action) {
                "status" -> JSONObject().put("enabled",true)
                "stats" -> JSONObject().put("likes",0).put("dislikes",0).put("comments",1)
                else -> error("unexpected "+action)
            }
        }.apply { enabled = true }
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme {
                    Box(Modifier.width(320.dp).fillMaxHeight()) {
                        LazyColumn(Modifier.fillMaxSize().testTag("feed-list")) {
                            item { androidx.compose.material3.Text("فیلترهای آگهی") }
                            items((0..5).map(::car),key={it.id}) { c ->
                                NativeFeedCard(c,null,false,c.id in savedIds,false,{if(c.id in savedIds) savedIds.remove(c.id) else savedIds.add(c.id)},state,{}, {},{opened=true})
                            }
                        }
                    }
                }
            }
        }
        compose.onNodeWithTag("feed-list").performScrollToNode(hasTestTag("open-listing-fixture-0"))
        compose.onNodeWithTag("open-listing-fixture-0").performClick()
        compose.runOnIdle { check(opened) }
        val firstCard = hasAnyAncestor(hasTestTag("feed-card-fixture-0"))
        val firstBookmark = hasContentDescription("نشان") and firstCard
        compose.onNodeWithTag("feed-list").performScrollToNode(firstBookmark)
        compose.onNode(firstBookmark).assertIsDisplayed().performClick()
        compose.onNode(hasContentDescription("حذف نشان") and firstCard).assertExists()
        compose.runOnIdle { check(savedIds.toList() == listOf("fixture-0")) }
        compose.onNodeWithTag("feed-list").performScrollToIndex(6)
        compose.onNodeWithTag("feed-card-fixture-5").assertIsDisplayed()
    }
    @Test fun commentsRetryReplyPostAndClose() {
        var shown by mutableStateOf(true)
        var failOnce = true
        val rows = mutableListOf(comment("parent","دیدگاه نمونه",1))
        val state = NativeSocialState(PelakApi()) { action,data,_ ->
            when(action) {
                "status" -> JSONObject().put("enabled",true)
                "comments" -> {
                    if(failOnce) { failOnce=false; error("fixture connection interruption") }
                    if(data.optString("parent_id")=="parent") JSONArray().put(comment("child","پاسخ نمونه"))
                    else JSONArray().also { a -> rows.forEach { a.put(it) } }
                }
                "stats" -> JSONObject().put("likes",0).put("dislikes",0).put("comments",rows.size)
                "post" -> { rows.add(comment("new",data.optString("body"))); JSONObject() }
                else -> error("unexpected "+action)
            }
        }
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme { if(shown) NativeCommentsDialog(state,car(),session,{}, {shown=false}) }
            }
        }
        fun awaitText(value:String) { compose.waitUntil(15000) { compose.onAllNodesWithText(value).fetchSemanticsNodes().isNotEmpty() } }
        awaitText("تلاش مجدد")
        compose.onNodeWithText("تلاش مجدد").performClick()
        awaitText("دیدگاه نمونه")
        compose.onNodeWithText("پاسخ‌ها ۱").performClick()
        awaitText("پاسخ نمونه")
        compose.onNodeWithText("بازگشت به دیدگاه‌ها").performClick()
        awaitText("دیدگاه نمونه")
        compose.onNode(hasSetTextAction()).performTextInput("دیدگاه تازه")
        compose.onNodeWithText("ارسال").performClick()
        awaitText("دیدگاه تازه")
        compose.onNodeWithText("دیدگاه تازه").assertIsDisplayed()
        compose.onNodeWithContentDescription("بستن دیدگاه‌ها").performClick()
        compose.runOnIdle { check(!shown) }
    }
}
