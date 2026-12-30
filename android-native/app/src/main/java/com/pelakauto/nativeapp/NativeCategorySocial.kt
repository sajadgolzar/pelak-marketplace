package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

internal fun validateCategorySocialRequest(action:String,data:JSONObject,session:PelakSession?) {
    require(action in setOf("status","stats","comments","vote","bookmark","my_bookmarks","post","like",
        "report","delete_own","owner_hide","owner_block"))
    if(action !in setOf("status","stats","comments"))requireNotNull(session)
    if(action in setOf("stats","comments","vote","bookmark","post"))require(marketUuid.matches(data.optString("listing_id")))
    if(action in setOf("like","report","delete_own","owner_hide","owner_block"))require(marketUuid.matches(data.optString("comment_id")))
    for(key in listOf("parent_id","reply_to_id","before_id"))if(data.has(key)&&!data.isNull(key))
        require(marketUuid.matches(data.optString(key)))
}

internal fun validCategorySocialStats(value:JSONObject):Boolean =
    listOf("likes","dislikes","comments").all{value.has(it)&&value.optLong(it,-1)>=0} &&
        value.optInt("my_vote",99) in -1..1 && value.opt("bookmarked") is Boolean && value.opt("is_owner") is Boolean

internal fun validateCategorySocialResponse(action:String,data:JSONObject,value:Any):Any {
    when(action) {
        "status" -> require(value is JSONObject && value.opt("enabled") is Boolean)
        "stats" -> require(value is JSONObject && (value.length()==0||validCategorySocialStats(value)))
        "comments","my_bookmarks" -> require(value is JSONArray)
        "vote" -> require(value is JSONObject && value.optInt("vote",99)==data.optInt("vote",98))
        "bookmark" -> require(value is JSONObject && value.opt("saved") is Boolean && value.opt("saved")==data.opt("saved"))
        "post" -> require(value is JSONObject && marketUuid.matches(value.optString("id")))
        "like" -> require(value is JSONObject && value.opt("liked") is Boolean && value.opt("liked")==data.opt("liked"))
        "owner_block" -> require(value is JSONObject && value.opt("blocked") is Boolean && value.opt("blocked")==data.opt("block"))
        "report","delete_own","owner_hide" -> require(value is JSONObject && value.opt("ok")==true)
    }
    return value
}
internal fun categorySocialState(api:PelakApi,transport:suspend (String,JSONObject,PelakSession?)->Any =
    {action,data,session->api.categorySocial(action,data,session)}):NativeSocialState =
    NativeSocialState(api,category=true){action,data,session->
        validateCategorySocialRequest(action,data,session)
        validateCategorySocialResponse(action,data,transport(action,data,session))
    }

@Composable
internal fun NativeCategorySocialActions(ad:NativeMarketAd,state:NativeSocialState,session:PelakSession?,
    onLogin:()->Unit,onComments:()->Unit,onShare:()->Unit,onBookmarkChanged:()->Unit={},showFallbackShare:Boolean=true) {
    val scope=rememberCoroutineScope()
    var error by remember(state,ad.id,session?.userId){mutableStateOf(false)}
    val stats=state.stats[ad.id]
    LaunchedEffect(state,state.enabled,ad.id,session?.userId) {
        if(state.enabled) try {state.refresh(ad.id,session);error=false}
        catch(c:CancellationException){throw c}catch(_:Exception){error=true}
    }
    if(showFallbackShare || (state.enabled && stats!=null && validCategorySocialStats(stats))) {
        NativeSocialBar(state,ad.cardPresentation(),session,onLogin,onComments,onShare,
            onFavorite={
                if(session==null)onLogin()
                else scope.launch(start=CoroutineStart.UNDISPATCHED){
                    try{state.categoryBookmark(ad.id,session);error=false;onBookmarkChanged()}
                    catch(c:CancellationException){throw c}catch(_:Exception){error=true;onBookmarkChanged()}
                }
            },saved=stats?.optBoolean("bookmarked")==true,favoriteBusy=state.votePending(ad.id)||!state.enabled||stats==null,refreshOnMount=false)
    } else if(showFallbackShare) Row(Modifier.fillMaxWidth().padding(horizontal=10.dp),verticalAlignment=Alignment.CenterVertically) {
        PelakFeedAction("share","اشتراک‌گذاری",onClick=onShare)
        Spacer(Modifier.weight(1f))
    }
    if(error)TextButton(onClick={scope.launch{try{state.refresh(ad.id,session);error=false}catch(c:CancellationException){throw c}catch(_:Exception){}}}){Text("تلاش مجدد برای تعاملات")}
}

@Composable
internal fun NativeCategoryReportDialog(ad:NativeMarketAd,session:PelakSession,api:PelakApi,onClose:()->Unit,
    report:suspend (String)->Boolean={reason->api.reportCategoryListing(session,ad.id,reason)}) {
    var reason by remember(ad.id){mutableStateOf("")}
    var busy by remember(ad.id){mutableStateOf(false)}
    var status by remember(ad.id){mutableStateOf("")}
    var done by remember(ad.id){mutableStateOf(false)}
    val scope=rememberCoroutineScope()
    AlertDialog(onDismissRequest={if(!busy)onClose()},title={Text("گزارش آگهی")},text={
        Column(verticalArrangement=Arrangement.spacedBy(8.dp)){
            Text("فقط دلیل مرتبط را بنویس؛ اطلاعات خصوصی دیگران را وارد نکن.")
            if(!done)OutlinedTextField(reason,{reason=it.take(500)},label={Text("دلیل گزارش")},enabled=!busy,
                modifier=Modifier.fillMaxWidth().testTag("category-report-reason"))
            if(status.isNotBlank())Text(status)
        }
    },confirmButton={TextButton(enabled=if(done)true else !busy && reason.trim().length in 8..500,onClick={
        if(done)onClose() else {
            busy=true
            scope.launch{
                try {status=if(report(reason.trim()))"گزارش ثبت شد." else "قبلاً این آگهی را گزارش کرده‌ای.";done=true}
                catch(c:CancellationException){throw c}catch(_:Exception){status="ثبت گزارش ناموفق بود. دوباره تلاش کن."}
                finally{busy=false}
            }
        }
    },modifier=Modifier.testTag("category-report-send")){Text(if(done)"بستن" else "ثبت گزارش")}},
        dismissButton={TextButton(enabled=!busy,onClick=onClose){Text("انصراف")}})
}

@Composable
internal fun NativeCategoryCard(ad:NativeMarketAd,api:PelakApi,state:NativeSocialState,session:PelakSession?,
    onOpen:()->Unit,onLogin:()->Unit,onComments:()->Unit,onBookmarkChanged:()->Unit={}) {
    val context=LocalContext.current
    NativeFeedCard(ad.cardPresentation(),null,false,false,false,null,null,{}, {},onOpen,
        marketMedia={NativeCategoryGallery(ad,api,onOpen=onOpen)},
        marketShare={openOfficialMarketAd(context,ad,true)},
        marketActions={NativeCategorySocialActions(ad,state,session,onLogin,onComments,
            {openOfficialMarketAd(context,ad,true)},onBookmarkChanged)})
}
internal data class CategoryBookmarkRef(val id:String,val category:String,val at:String)
internal fun parseCategoryBookmarkRefs(data:JSONArray):List<CategoryBookmarkRef> =
    (0 until data.length()).mapNotNull{ i ->
        val row=data.optJSONObject(i)?:return@mapNotNull null
        val id=row.optString("id");val category=row.optString("category");val at=row.optString("created_at")
        if(marketUuid.matches(id)&&category in publicMarketCategories&&at.isNotBlank())CategoryBookmarkRef(id,category,at)else null
    }.distinctBy{it.id}.take(20)

@Composable
internal fun NativeCategoryBookmarks(api:PelakApi,state:NativeSocialState,session:PelakSession,
    onOpen:(NativeMarketAd)->Unit,onComments:(NativeMarketAd)->Unit,
    projection:suspend (List<String>)->List<NativeMarketAd> = {api.publicMarketByIds(it)}) {
    val launchMarketplace=rememberMarketplaceLauncher()
    var rows by remember(session.userId){mutableStateOf<List<NativeMarketAd>>(emptyList())}
    var cursor by remember(session.userId){mutableStateOf<CategoryBookmarkRef?>(null)}
    var more by remember(session.userId){mutableStateOf(false)}
    var unavailable by remember(session.userId){mutableIntStateOf(0)}
    var loading by remember(session.userId){mutableStateOf(false)}
    var error by remember(session.userId){mutableStateOf(false)}
    var retry by remember(session.userId){mutableIntStateOf(0)}
    var page by remember(session.userId){mutableIntStateOf(0)}
    LaunchedEffect(state,state.enabled,session.userId,retry,page) {
        if(!state.enabled)return@LaunchedEffect
        loading=true;error=false
        try{
            if(page==0){rows=emptyList();cursor=null;unavailable=0}
            val data=JSONObject()
            cursor?.let{data.put("before",it.at).put("before_id",it.id)}
            val refs=parseCategoryBookmarkRefs(state.call("my_bookmarks",data,session) as JSONArray)
            val ads=projection(refs.map{it.id}).associateBy{it.id}
            val valid=refs.mapNotNull{ref->ads[ref.id]?.takeIf{it.category==ref.category}}
            rows=(rows+valid).distinctBy{it.id}
            unavailable+=refs.size-valid.size
            more=refs.size==20
            cursor=refs.lastOrNull()?:cursor
        }catch(c:CancellationException){throw c}catch(_:Exception){error=true}
        finally{loading=false}
    }
    LazyColumn(Modifier.fillMaxSize().testTag("category-bookmarks"),contentPadding=PaddingValues(10.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
        if(!state.enabled && !state.availabilityChecked)item{LinearProgressIndicator(Modifier.fillMaxWidth())}
        else if(!state.enabled)item{Text("نشان‌های سایر دسته‌ها فعلاً در دسترس نیستند.");TextButton(onClick={launchMarketplace(MarketplaceDestination.CATEGORY_FAVORITES)}){Text("ادامه در وب پلاک")}}
        items(rows,key={it.id}){ad->NativeCategoryCard(ad,api,state,session,{onOpen(ad)},{},{onComments(ad)},{page=0;retry++})}
        if(loading)item{LinearProgressIndicator(Modifier.fillMaxWidth())}
        else if(error)item{Text("دریافت نشان‌ها ناموفق بود.");TextButton(onClick={page=0;retry++}){Text("تلاش مجدد")}}
        else if(state.enabled&&rows.isEmpty()&&unavailable==0)item{Text("هنوز آگهی دیگری نشان نکرده‌ای.")}
        if(unavailable>0)item{Text("برخی آگهی‌های نشان‌شده دیگر در فهرست عمومی نیستند.",fontSize=12.sp)}
        if(more&&!loading&&!error)item{TextButton(onClick={page++}){Text("نشان‌های بیشتر")}}
    }
}
