package com.pelakauto.nativeapp

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.background
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.CancellationException

internal fun marketContactValid(phone: String): Boolean = Regex("^\\+98[0-9]{10}$").matches(phone)

// Match the existing category form's public fields; never render arbitrary JSON keys.
private val marketDetailsAllowed = mapOf(
    "other" to setOf("متن آگهی"),
    "services" to setOf("رستهٔ شغلی","شرح خدمات","محدودهٔ خدمت","توضیحات"),
    "car_wanted" to setOf("برند و مدل موردنظر","حدود سال ساخت","توضیحات"),
    "motor" to setOf("مدل","مدل موردنظر","سال ساخت","حدود سال ساخت","کارکرد (کیلومتر)","توضیحات"),
    "parts" to setOf("نام قطعه","سازگار با چه خودرویی؟","وضعیت قطعه","وضعیت موردنظر","توضیحات"),
    "property" to setOf("نوع معامله","نوع درخواست خرید یا اجاره","نوع ملک","محله","متراژ (متر مربع)","متراژ موردنظر",
        "تعداد اتاق","سال ساخت","طبقه","پارکینگ","آسانسور","انباری","مبلغ رهن یا ودیعه (تومان)","اجاره ماهانه (تومان)",
        "حداکثر ودیعه (تومان)","حداکثر اجاره ماهانه (تومان)","توضیحات ملک","توضیحات"),
    "newspaper" to setOf("متن آگهی"),
    "jobs" to setOf("نام کارفرما","رستهٔ شغلی","نوع همکاری","شیوهٔ کار","شرح موقعیت"),
    "lost_items" to setOf("وضعیت","نوع وسیله","محدودهٔ تقریبی","توضیحات"),
    "lost_documents" to setOf("وضعیت","نوع مدرک","محدودهٔ تقریبی","توضیحات"),
    "roommates" to setOf("نوع درخواست","محلهٔ تقریبی","سهم ماهانه (تومان)","توضیحات")
)
internal fun marketDetailFacts(ad: NativeMarketAd): List<Pair<String,String>> =
    ad.details.entries.filter { it.key in marketDetailsAllowed[ad.category].orEmpty() && listingHasValue(it.value) }
        .mapNotNull { entry ->
            val value=if(entry.key=="رستهٔ شغلی")marketTradeLabels[entry.value] else entry.value
            value?.let{entry.key to it}
        }

private fun dialMarket(context: Context, phone: String, sms: Boolean = false) {
    if (!marketContactValid(phone)) return
    try {
        context.startActivity(Intent(if (sms) Intent.ACTION_SENDTO else Intent.ACTION_DIAL,
            Uri.parse((if (sms) "smsto:" else "tel:") + phone)))
    } catch (_: android.content.ActivityNotFoundException) {
        Toast.makeText(context,"برنامه مناسب برای تماس یا پیامک پیدا نشد.",Toast.LENGTH_SHORT).show()
    }
}

@Composable
internal fun NativeMarketDetail(ad: NativeMarketAd, api: PelakApi, onClose: () -> Unit,
    contactLoader: suspend () -> String? = { api.publicMarketContact(ad) },
    onDial: ((String, Boolean) -> Unit)? = null,
    social:NativeSocialState?=null,session:PelakSession?=null,onLogin:()->Unit={},onComments:()->Unit={},onBookmarkChanged:()->Unit={},onShare:(()->Unit)?=null) {
    val context=LocalContext.current
    val share={onShare?.invoke() ?: openOfficialMarketAd(context,ad,true)}
    val readySocial=social?.let{it.enabled && it.stats[ad.id]?.let(::validCategorySocialStats)==true}==true
    var expandedPhoto by remember(ad.id){mutableStateOf<Int?>(null)}
    var reporting by remember(ad.id,session?.userId){mutableStateOf(false)}
    if(reporting && session!=null)NativeCategoryReportDialog(ad,session,api,{reporting=false})
    var retry by remember(ad.id) { mutableIntStateOf(0) }
    var contact by remember(ad.id,retry) { mutableStateOf<String?>(null) }
    var loading by remember(ad.id,retry) { mutableStateOf(true) }
    var failed by remember(ad.id,retry) { mutableStateOf(false) }
    LaunchedEffect(ad.id,retry) {
        try { contact=contactLoader()?.takeIf(::marketContactValid) }
        catch (cancel: CancellationException) { throw cancel }
        catch (_: Exception) { failed=true }
        finally { loading=false }
    }
    Dialog(onDismissRequest=onClose,properties=DialogProperties(usePlatformDefaultWidth=false)) {
        Surface(Modifier.fillMaxSize().systemBarsPadding().testTag("market-native-detail"),color=Color.White) {
            Column(Modifier.fillMaxSize().padding(12.dp)) {
                Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
                    Text(ad.title,Modifier.weight(1f),fontWeight=FontWeight.Bold,fontSize=20.sp,color=Color(0xFF11243D))
                    TextButton(onClick=onClose,modifier=Modifier.testTag("market-detail-close")) { Text("بستن") }
                }
                Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                    verticalArrangement=Arrangement.spacedBy(10.dp)) {
                    if (ad.photos.isNotEmpty()) Box(Modifier.fillMaxWidth().aspectRatio(1.2f).clip(RoundedCornerShape(14.dp))) {
                        NativeCategoryGallery(ad,api,full=true,onOpenIndex={expandedPhoto=it}) {}
                    }
                    Text(listOf(ad.label,ad.city,if(ad.intent=="wanted")"درخواست خرید" else "").filter { it.isNotBlank() }.joinToString(" · "),color=Color(0xFF52647A))
                    ad.amountToman?.toBigDecimalOrNull()?.let { amount ->
                        Text((if(ad.intent=="wanted")"بودجه: " else "")+java.text.NumberFormat.getNumberInstance(java.util.Locale.US).format(amount)+" تومان",
                            fontWeight=FontWeight.Bold,fontSize=21.sp,color=Color(0xFF11243D))
                    }
                    listingPublicationLabel(ad.cardPresentation())?.let { Text(it,color=Color(0xFF52647A),fontSize=12.sp) }
                    marketDetailFacts(ad).forEach { (key,value) ->
                        Surface(color=Color(0xFFF4F7FA),shape=RoundedCornerShape(12.dp),modifier=Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(10.dp),verticalArrangement=Arrangement.spacedBy(4.dp)) {
                                Text(key,color=Color(0xFF52647A),fontSize=12.sp)
                                Text(value,color=Color(0xFF11243D),fontSize=15.sp)
                            }
                        }
                    }
                    if(ad.category=="property") Text("مالکیت ملک توسط پلاک استعلام نشده است.",fontSize=12.sp,color=Color(0xFF52647A))
                    if(social!=null) NativeCategorySocialActions(ad,social,session,onLogin,onComments,share,onBookmarkChanged,showFallbackShare=false)
                    if(social!=null)TextButton(onClick={if(session==null)onLogin() else reporting=true},modifier=Modifier.fillMaxWidth().testTag("report-category-listing")){
                        Text("گزارش آگهی")
                    }
                    TextButton(onClick={openOfficialMarketAd(context,ad)},modifier=Modifier.fillMaxWidth()) {
                        Text("تمام جزئیات و امکانات آگهی · وب")
                    }
                    if(loading) Text("در حال دریافت اطلاعات تماس",fontSize=12.sp)
                    else if(failed) TextButton(onClick={retry++}) {Text("دریافت دوباره اطلاعات تماس")}
                    else if(contact==null) Text("شماره تماس در دسترس نیست یا آگهی دیگر فعال نیست.",fontSize=12.sp)
                }
                contact?.let { phone ->
                    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        Button(onClick={ onDial?.invoke(phone,false) ?: dialMarket(context,phone) },
                            modifier=Modifier.weight(1f).testTag("market-contact-dial"),
                            colors=ButtonDefaults.buttonColors(containerColor=Color(0xFF16834E))) { Text("تماس") }
                        OutlinedButton(onClick={onDial?.invoke(phone,true) ?: dialMarket(context,phone,true)},
                            modifier=Modifier.weight(1f).testTag("market-contact-sms")) {Text("پیامک")}
                    }
                }
                if(!readySocial)OutlinedButton(onClick=share,modifier=Modifier.fillMaxWidth().testTag("category-standalone-share")) {Text("اشتراک‌گذاری")}
            }
        }
    }
    expandedPhoto?.let{initial->
        Dialog(onDismissRequest={expandedPhoto=null},properties=DialogProperties(usePlatformDefaultWidth=false)){
            Column(Modifier.fillMaxSize().systemBarsPadding().background(Color(0xFF101722)).padding(12.dp)){
                Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
                    Text(ad.title,Modifier.weight(1f),color=Color.White,fontWeight=FontWeight.Bold,maxLines=1)
                    TextButton(onClick={expandedPhoto=null}){Text("بستن",color=Color.White)}
                }
                Box(Modifier.fillMaxWidth().weight(1f)){
                    NativeCategoryGallery(ad,api,full=true,expanded=true,initialIndex=initial){}
                }
            }
        }
    }

}
