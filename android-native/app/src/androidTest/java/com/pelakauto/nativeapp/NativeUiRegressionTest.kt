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
import coil.imageLoader
import coil.memory.MemoryCache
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
    @Test fun publishedRevisionUsesSameFormFromStepOneAndRequiresModeration() {
        val listing = car(43).copy(userId = session.userId, description = "متن فعلی آگهی")
        val revision = PublishedListingRevision("fixture-revision", "editing", listing)
        check(canOpenPublishedEdit(listing, session.userId))
        check(!canOpenPublishedEdit(listing, "other-owner"))
        check(!canOpenPublishedEdit(listing.copy(listingStatus = "draft"), session.userId))
        check(!revision.copy(status = "pending").editable)
        compose.setContent {
            MaterialTheme {
                DraftPanel(PelakApi(), session, listing, false, onSaved = {}, revision = revision,
                    loadVerifiedPhone = { error("Published edit must not access account phone") })
            }
        }
        compose.onNodeWithText(listing.title).assertIsDisplayed()
        val form = compose.onNodeWithTag("listing-editor")
        form.performScrollToNode(hasText("مرحله بعد"))
        compose.onNodeWithText("مرحله بعد").performClick()
        form.performScrollToNode(hasText("مرحله بعد"))
        compose.onNodeWithText("مرحله بعد").performClick()
        form.performScrollToNode(hasText(listing.description))
        compose.onNodeWithText(listing.description).assertIsDisplayed().performTextReplacement("ویرایش پیشنهادی")
        form.performScrollToNode(hasText("ارسال تغییرات برای بررسی"))
        compose.onNodeWithText("ارسال تغییرات برای بررسی").assertIsDisplayed()
        compose.onNodeWithText("ذخیره پیش‌نویس و عکس‌ها").assertDoesNotExist()
    }

    @Test fun draftEditStartsAtStepOneEvenWithCheckpointAndSwitchesToTheOtherListingsValues() {
        val first = car(41).copy(userId = session.userId, listingStatus = "draft", description = "توضیحات آگهی اول")
        val second = car(42).copy(userId = session.userId, listingStatus = "draft", description = "توضیحات آگهی دوم")
        var entry by mutableStateOf(first)
        val context = androidx.test.platform.app.InstrumentationRegistry.getInstrumentation().targetContext
        val checkpoint = DraftPhotoCheckpoint(context, session.userId)
        checkpoint.save(first.id, emptyList(), emptyList())
        try {
            compose.setContent {
                MaterialTheme {
                    key(entry.id) { DraftPanel(PelakApi(), session, entry, false, onSaved = {}, loadVerifiedPhone = { null }) }
                }
            }
            compose.onNodeWithText(first.title).assertIsDisplayed()
            val form = compose.onNodeWithTag("listing-editor")
            form.performScrollToNode(hasText("مرحله بعد"))
            compose.onNodeWithText("مرحله بعد").performClick()
            form.performScrollToNode(hasText("مرحله بعد"))
            compose.onNodeWithText("مرحله بعد").performClick()
            form.performScrollToNode(hasText(first.description))
            compose.onNodeWithText(first.description).assertIsDisplayed()
            compose.runOnIdle { entry = second }
            compose.onNodeWithText(second.title).assertIsDisplayed()
            compose.onNodeWithText(first.title).assertDoesNotExist()
        } finally { checkpoint.clear(first.id) }
    }

    @Test fun managingShowroomWithoutProfileOffersAllListingsWithoutOpeningRegistration() {
        var route = 0
        compose.setContent {
            MaterialTheme {
                ShowroomProfileForm("fixture-owner", loadProfile = { null }, saveProfile = { error("must not save") },
                    destination = ShowroomDestination.MANAGE,
                    onOtherShowroom = { check(it == ShowroomDestination.REGISTER); route = 1 },
                    onMyListings = { route = 2 })
            }
        }
        compose.onNodeWithText("مدیریت همهٔ آگهی‌ها").assertIsDisplayed().performClick()
        compose.runOnIdle { check(route == 2) }
        compose.onNodeWithText("نام نمایشی").assertDoesNotExist()
        compose.onNodeWithText("ثبت رایگان نمایشگاه").assertIsDisplayed().performClick()
        compose.runOnIdle { check(route == 1) }
    }

    @Test fun registrationDoesNotOverwriteAnExistingShowroom() {
        var manage = false
        compose.setContent {
            MaterialTheme {
                ShowroomProfileForm("fixture-owner", loadProfile = { ShowroomProfile("نمونه", "رشت") },
                    saveProfile = { error("must not overwrite") }, destination = ShowroomDestination.REGISTER,
                    onOtherShowroom = { manage = it == ShowroomDestination.MANAGE })
            }
        }
        compose.onNodeWithText("این حساب قبلاً نمایشگاه دارد.").assertIsDisplayed()
        compose.onNodeWithText("نام نمایشی").assertDoesNotExist()
        compose.onNodeWithText("رفتن به مدیریت نمایشگاه").performClick()
        compose.runOnIdle { check(manage) }
    }

    @Test fun guestBusinessIntentReachesUnifiedAccount() {
        var active by mutableStateOf<ShowroomDestination?>(null)
        compose.setContent { MaterialTheme { GuestShowroomAuth(active, { active = it }) { androidx.compose.material3.Text("fixture-auth") } } }
        compose.onNodeWithText("کسب‌وکارهای من").performClick()
        compose.onNodeWithText("ورود برای مدیریت کسب‌وکارهای من").assertIsDisplayed()
        compose.runOnIdle {check(active==ShowroomDestination.MANAGE)}
        compose.onNodeWithText("بازگشت").performClick()
        compose.onNodeWithText("کسب‌وکارهای من").assertIsDisplayed()
        compose.onNodeWithText("ثبت نمایشگاه").assertDoesNotExist()
        compose.onNodeWithText("مدیریت نمایشگاه").assertDoesNotExist()
    }

    @Test fun ownerCategoriesIncludeOlderPagesAndRejectMixedOwners() {
        val owner = session.userId
        val records = (205 downTo 1).map { number ->
            car(number).copy(userId = owner, createdAt = "2026-12-12T00:00:00Z",
                listingStatus = when (number) { 1 -> "sold"; 2,3 -> "draft"; else -> "published" },
                submitted = number == 2 || number == 3,
                review = if (number == 3) PelakApi.RevisionNotice("fixture", null, "needs_revision") else null)
        }
        var cursor: OwnerListingCursor? = null
        val actual = mutableListOf<Car>()
        var pages = 0
        do {
            val start = cursor?.let { previous -> records.indexOfFirst { it.id == previous.id } + 1 } ?: 0
            val window = ownerListingWindow(owner, records.drop(start).take(21), 20)
            cursor = window.next
            actual += window.rows
            pages++
        } while (cursor != null && pages <= 11)
        check(pages == 11 && actual.size == 205)
        check(ownerListingCategory(actual.last()) == OwnerListingCategory.ARCHIVED)
        check(ownerListingCategory(actual[203]) == OwnerListingCategory.PENDING)
        check(ownerListingCategory(actual[202]) == OwnerListingCategory.NEEDS_REVISION)
        check(ownerListingCategory(records[202].copy(listingStatus = "published")) == OwnerListingCategory.PUBLISHED)
        check(runCatching { ownerListingWindow(owner, listOf(car()), 20) }.isFailure)
        val firstArchived = ownerListingWindow(owner, records.take(21), 20, OwnerListingCategory.ARCHIVED)
        check(firstArchived.rows.isEmpty() && firstArchived.next != null)
    }

    @Test fun compactAccountUnifiesBusinessesAndOpensNotificationsOnlyByTap() {
        val recovery = PelakSessionRecovery(current = { session }, refresh = { it }, save = {})
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                Box(Modifier.width(320.dp).height(540.dp)) {
                    MaterialTheme {
                        PelakAccountMenu(PelakApi(), session, recovery, onNavigate = {}, onLogout = {})
                    }
                }
            }
        }
        val menu = compose.onNodeWithTag("pelak-account-menu")
        compose.onNodeWithText("پروفایل اجتماعی").assertIsDisplayed()
        menu.performScrollToNode(hasText("کسب‌وکارهای من"))
        compose.onNodeWithText("کسب‌وکارهای من").assertIsDisplayed().performClick()
        compose.onNodeWithTag("business-owner-chooser").assertIsDisplayed()
        compose.onNodeWithTag("business-owner-showroom").assertIsDisplayed()
        compose.onNodeWithTag("business-owner-storefront").assertIsDisplayed()
        compose.onNodeWithContentDescription("بازگشت").performClick()
        menu.assertExists()
        menu.performScrollToNode(hasText("اعلان‌های پلاک"))
        compose.onNodeWithTag("pelak-device-notifications-toggle").assertDoesNotExist()
        compose.onNodeWithText("اعلان‌های پلاک").performClick()
        compose.onNodeWithTag("pelak-device-notifications-toggle").assertIsDisplayed()
        compose.onNodeWithContentDescription("بازگشت").performClick()
        menu.assertExists()
        compose.onNodeWithTag("pelak-device-notifications-toggle").assertDoesNotExist()
    }

    @Test fun notificationSwitchCanTurnOffAndOn() {
        var enabled by mutableStateOf(true)
        compose.setContent {
            MaterialTheme { PelakNotificationSwitch(checked = enabled, enabled = true, onChange = { enabled = it }) }
        }
        val toggle = compose.onNodeWithTag("pelak-device-notifications-toggle")
        toggle.assertIsOn().performClick()
        toggle.assertIsOff().performClick()
        toggle.assertIsOn()
    }

    @Test fun compactProfileOpensOnePanelAndCanCloseItAgain() {
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme {
                    NativeSocialProfilePanels(
                        activities = { androidx.compose.material3.Text("فعالیت نمونه") },
                        blocks = { androidx.compose.material3.Text("کاربر نمونهٔ مسدودشده") }
                    )
                }
            }
        }
        compose.onNodeWithText("فعالیت نمونه").assertDoesNotExist()
        compose.onNodeWithText("کاربر نمونهٔ مسدودشده").assertDoesNotExist()
        compose.onNodeWithText("فعالیت‌های اجتماعی").performClick()
        compose.onNodeWithText("فعالیت نمونه").assertIsDisplayed()
        compose.onNodeWithText("کاربران مسدودشده").performClick()
        compose.onNodeWithText("کاربر نمونهٔ مسدودشده").assertIsDisplayed()
        compose.onNodeWithText("فعالیت نمونه").assertDoesNotExist()
        compose.onNodeWithText("کاربران مسدودشده").performClick()
        compose.onNodeWithText("کاربر نمونهٔ مسدودشده").assertDoesNotExist()
    }

    @Test fun showroomShortcutOpensCreateFormAndSupportIsVisible() {
        var open by mutableStateOf(false)
        var saved: ShowroomProfile? = null
        compose.setContent {
            MaterialTheme {
                if (open) ShowroomProfileForm("fixture-owner", loadProfile = { null }, saveProfile = { saved = it })
                else AccountQuickActions(onShowroom = { open = true }, onSupport = {})
            }
        }
        compose.onNodeWithText("پشتیبانی پلاک").assertIsDisplayed()
        compose.onNodeWithText("کسب‌وکارهای من").assertIsDisplayed().performClick()
        compose.onNodeWithText("نام نمایشی").performTextInput("نمایشگاه نمونه")
        compose.onNodeWithText("شهر فعالیت").performTextInput("رشت")
        compose.onNodeWithText("ثبت رایگان نمایشگاه").performScrollTo().performClick()
        compose.runOnIdle { check(saved?.name == "نمایشگاه نمونه" && saved?.city == "رشت") }
        compose.onNodeWithText("نمایشگاه مجازی ساخته شد.").performScrollTo().assertIsDisplayed()
    }

    @Test fun contactNoticeCoversEmailOnlyAndVerifiedPhoneWithoutCheckboxOrManualField() {
        var phone by mutableStateOf<String?>(null)
        compose.setContent {
            MaterialTheme {
                ListingAccountContact(phone, false, false, emailAvailable = true, enabled = true, onRetry = {})
            }
        }
        compose.onNodeWithText("حساب دارای شمارهٔ تأییدشده لازم است", substring = true).assertIsDisplayed()
        compose.onNodeWithText("تأیید شمارهٔ حساب").assertDoesNotExist()
        compose.runOnIdle { phone = "+989121234567" }
        compose.onNodeWithText("شماره تماس فروشنده").assertDoesNotExist()
        compose.onNodeWithText("پس از انتشار برای همه نمایش داده می‌شود", substring = true).assertIsDisplayed()
        compose.onNode(isToggleable()).assertDoesNotExist()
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
    @Test fun listingDetailsReuseCardActionOrderAndOnlyOneShare() {
        var opened by mutableStateOf(false)
        var shares by mutableIntStateOf(0)
        val state = NativeSocialState(PelakApi()) { action,_,_ ->
            when (action) {
                "stats" -> JSONObject().put("likes", 0).put("dislikes", 0).put("comments", 1)
                else -> error("unexpected " + action)
            }
        }.apply { enabled = true }
        val listing = car()
        compose.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme {
                    Box(Modifier.width(320.dp)) {
                        if (opened) ListingDetailGalleryActions(listing, null, state, null, {}, {},
                            { shares++ }, {}, saved = false, favoriteBusy = false, onPhoto = {})
                        else NativeFeedCard(listing, null, false, false, false, {}, state, {}, {}, { opened = true })
                    }
                }
            }
        }
        val actions = listOf("لایک", "دیسلایک", "دیدگاه‌ها", "اشتراک‌گذاری", "نشان")
        fun positions() = actions.map { label ->
            compose.onNodeWithContentDescription(label).fetchSemanticsNode().boundsInRoot.left
        }
        val cardPositions = positions()
        check(cardPositions.zipWithNext().all { (left, right) -> left < right })
        compose.onNodeWithTag("open-listing-fixture-0").performClick()
        val detailPositions = positions()
        check(detailPositions.zipWithNext().all { (left, right) -> left < right })
        compose.onAllNodesWithContentDescription("اشتراک‌گذاری").assertCountEquals(1)
        compose.onNodeWithContentDescription("اشتراک‌گذاری").assertIsDisplayed().performClick()
        compose.runOnIdle { check(shares == 1) }
    }
    @Test fun warmFirstAndNextPhotoRenderWithoutWaitingForSigning() {
        val context = androidx.test.core.app.ApplicationProvider.getApplicationContext<android.content.Context>()
        val paths = listOf("fixture/green", "fixture/orange")
        val memory = checkNotNull(context.imageLoader.memoryCache)
        val keys = paths.map { MemoryCache.Key(listingPhotoMemoryKey(it, null, ListingPhotoSize.CARD)) }
        keys.zip(listOf(android.graphics.Color.GREEN, android.graphics.Color.YELLOW)).forEach { (key, color) ->
            val bitmap = android.graphics.Bitmap.createBitmap(64, 64, android.graphics.Bitmap.Config.ARGB_8888)
            bitmap.eraseColor(color)
            memory[key] = MemoryCache.Value(bitmap)
        }
        try {
            val listing = car().copy(imagePaths = paths)
            compose.setContent {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    MaterialTheme {
                        Box(Modifier.width(320.dp)) {
                            NativeFeedCard(listing, null, false, false, false, null, null, {}, {}, {})
                        }
                    }
                }
            }
            val gallery = compose.onNodeWithTag("feed-gallery-fixture-0")
            compose.onNodeWithTag("gallery-dot-0").assertIsSelected().assertIsDisplayed()
            compose.onAllNodesWithContentDescription(listing.title).assertCountEquals(1)
            compose.onNodeWithContentDescription(listing.title).assertIsDisplayed()
            gallery.performTouchInput { swipeRight() }
            compose.onNodeWithTag("gallery-dot-1").assertIsSelected().assertIsDisplayed()
            compose.onAllNodesWithContentDescription(listing.title).assertCountEquals(1)
            compose.onNodeWithContentDescription(listing.title).assertIsDisplayed()
            compose.onNodeWithText("دریافت دوبارهٔ عکس").assertDoesNotExist()
        } finally { keys.forEach { memory.remove(it) } }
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

    @Test fun actualVehicleFeedEmitsOnlyMockVisibleCardAfterGateAndNeverDuplicates() {
        val visitor=java.util.UUID.randomUUID().toString()
        val first=car(100).copy(id=java.util.UUID.randomUUID().toString(),userId=java.util.UUID.randomUUID().toString())
        val rows=listOf(first)+(101..115).map { car(it).copy(id=java.util.UUID.randomUUID().toString(),userId=java.util.UUID.randomUUID().toString()) }
        val received=java.util.concurrent.CopyOnWriteArrayList<Map<String,Any>>()
        var uncovered by mutableStateOf(false)
        val probe=NativeV3QaProbe(visitor,null,true,foregroundOverride={true}){path,payload->
            check(path==NATIVE_METRICS_V3_RPC);received.add(payload)
        }
        compose.setContent {
            CompositionLocalProvider(LocalNativeV3QaProbe provides probe){
                MaterialTheme { ListingsPanel(rows,false,null,"",false,
                    onSearchChange={},onRefresh={},onSelect={},onPost={},fullWidth=true,metricsVisible=uncovered) }
            }
        }
        val feed=compose.onNodeWithTag("native-vehicle-feed")
        feed.performScrollToKey(first.id)
        compose.runOnIdle{check(received.isEmpty());uncovered=true}
        compose.waitUntil(8000){received.any{it.toString().contains(first.id)}}
        compose.runOnIdle{
            check(received.count{it.toString().contains(first.id)}==1)
            check(received.none{it.toString().contains(rows.last().id)})
            check(received.all{it["p_visitor"]==visitor && it["p_source"]=="android"})
            uncovered=false
        }
        compose.runOnIdle{uncovered=true}
        feed.performScrollToKey(rows.last().id)
        compose.waitUntil(8000){received.any{it.toString().contains(rows.last().id)}}
        feed.performScrollToKey(first.id)
        compose.runOnIdle{check(received.count{it.toString().contains(first.id)}==1)}
    }
    @Test fun actualMixedCatalogueGuestUsesCategoryIdentifierWithMockDataOnly() {
        val visitor=java.util.UUID.randomUUID().toString()
        val ad=NativeMarketAd(java.util.UUID.randomUUID().toString(),"services","نمونه آزمایشی نمایش آگهی","رشت",emptyMap(),null,"offer",emptyList(),null)
        val received=java.util.concurrent.CopyOnWriteArrayList<Map<String,Any>>()
        val api=PelakApi()
        val category=categorySocialState(api){action,_,_->
            when(action){
                "status"->JSONObject().put("enabled",false)
                "stats"->JSONObject().put("likes",0).put("dislikes",0).put("comments",0).put("my_vote",0).put("bookmarked",false).put("is_owner",false)
                else->error("no live action")
            }
        }
        val probe=NativeV3QaProbe(visitor,null,true,foregroundOverride={true}){path,payload->
            check(path==NATIVE_METRICS_V3_RPC);received.add(payload)
        }
        compose.setContent {
            CompositionLocalProvider(LocalNativeV3QaProbe provides probe) {
                MaterialTheme {
                    NativeCategoryBrowse(MarketplaceDestination.MARKET,api,null,NativeSocialState(api),emptySet(),false,
                        {},{},{},{},{},category,{},{},{},{},metricsVisible=true,
                        loadPage={_,_,_,_->listOf(NativeMarketRow(ad=ad))})
                }
            }
        }
        val feed=compose.onNodeWithTag("native-market-catalogue")
        feed.performScrollToKey("ad:"+ad.id)
        compose.waitUntil(8000){received.any{it.toString().contains(ad.id)}}
        compose.runOnIdle{check(received.size==1 && received.single().toString().contains("kind=category"))}
    }
}
