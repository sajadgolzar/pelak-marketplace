package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.math.BigDecimal
import java.text.NumberFormat
import java.util.Locale

@Composable
internal fun RadarPanel(api: PelakApi, session: PelakSession, sessionRecovery: PelakSessionRecovery, onBack: () -> Unit, onListing: (Car) -> Unit) {
    var make by remember { mutableStateOf("") }
    var model by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var budget by remember { mutableStateOf("") }
    var newAlert by remember { mutableStateOf(true) }
    var dropAlert by remember { mutableStateOf(true) }
    var deviceAlert by remember { mutableStateOf(false) }
    var rules by remember { mutableStateOf(emptyList<RadarRule>()) }
    var alerts by remember { mutableStateOf(emptyList<RadarAlert>()) }
    var busy by remember { mutableStateOf(false) }
    var loaded by remember { mutableStateOf(false) }
    var rulesError by remember { mutableStateOf(false) }
    var alertsLoaded by remember { mutableStateOf(false) }
    var alertsBusy by remember { mutableStateOf(false) }
    var alertsError by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var pendingDelete by remember { mutableStateOf<RadarRule?>(null) }
    val scope=rememberCoroutineScope()
    val currentSession by rememberUpdatedState(session)
    var alertsJob by remember { mutableStateOf<kotlinx.coroutines.Job?>(null) }
    val alertsEpoch = remember { ListingSearchEpoch() }
    fun reloadAlerts() {
        val epoch=alertsEpoch.begin()
        alertsJob?.cancel()
        val userId=currentSession.userId
        fun isCurrent() = alertsEpoch.isCurrent(epoch) && currentSession.userId==userId
        alertsBusy=true; alertsError=false
        alertsJob=scope.launch {
            try {
                readRadarPart({ sessionRecovery.read(userId) { api.radarAlerts(it) } },
                    { if (isCurrent()) { alerts=it; alertsLoaded=true } },
                    { if (isCurrent()) alertsError=true })
            } finally { if (isCurrent()) alertsBusy=false }
        }
    }
    suspend fun reloadRules() {
        val userId=currentSession.userId
        rulesError=false
        readRadarPart({ sessionRecovery.read(userId) { api.radarRules(it) } },
            { if (currentSession.userId==userId) { rules=it; loaded=true } },
            { if (currentSession.userId==userId) rulesError=true })
    }
    suspend fun reload() {
        reloadAlerts()
        reloadRules()
    }
    fun run(action: suspend () -> Unit) {
        if(busy) return
        busy=true; message=""
        scope.launch {
            try { action() }
            catch(e: CancellationException) { throw e }
            catch(_: Exception) { message="ارتباط یا عملیات ناموفق بود. دوباره تلاش کنید." }
            finally { busy=false }
        }
    }
    LaunchedEffect(Unit) { run { reload() } }
    val budgetValue=budget.toLongOrNull()
    val budgetOK=budget.isBlank() || (budgetValue != null && budgetValue in 1L..1000000L)
    LazyColumn(Modifier.fillMaxSize().padding(horizontal=16.dp), verticalArrangement=Arrangement.spacedBy(10.dp), contentPadding=PaddingValues(vertical=14.dp)) {
        item {
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween,verticalAlignment=Alignment.CenterVertically) {
                Text("رادار خودرو",fontSize=22.sp,fontWeight=FontWeight.Bold)
                TextButton(onClick=onBack) { Text("بازگشت") }
            }
            Text("تو دنبال ماشین نگرد؛ پلاک برات پیداش می‌کنه.")
            Text("نسخه آزمایشی • پایش آگهی‌های پلاک هر ۵ دقیقه. منابع خارجی هنوز متصل نیستند.",style=MaterialTheme.typography.bodySmall)
        }
        item {
            OutlinedTextField(make,{make=it.take(80)},label={Text("برند")},singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy)
            OutlinedTextField(model,{model=it.take(80)},label={Text("مدل")},singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy)
            OutlinedTextField(city,{city=it.take(80)},label={Text("شهر")},singleLine=true,modifier=Modifier.fillMaxWidth(),enabled=!busy)
            OutlinedTextField(budget,{budget=it.mapNotNull { c -> c.digitToIntOrNull()?.toString() }.joinToString("").take(7)},label={Text("حداکثر بودجه (میلیون تومان)")},singleLine=true,modifier=Modifier.fillMaxWidth(),keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),isError=!budgetOK,enabled=!busy)
            RadarChoice("آگهی جدید",newAlert,!busy){newAlert=it}
            RadarChoice("کاهش قیمت",dropAlert,!busy){dropAlert=it}
            RadarChoice("ارسال اعلان به گوشی (اختیاری)",deviceAlert,!busy){deviceAlert=it}
            Text("برای دریافت روی گوشی، مجوز اعلان را در حساب من فعال کنید. دریافت واقعی اعلان هنوز در مرحله آزمایش است.",style=MaterialTheme.typography.bodySmall)
            Button(enabled=loaded && !busy && budgetOK && (newAlert||dropAlert) && rules.size<20,onClick={
                run {
                    val slot=(1..20).firstOrNull { n -> rules.none { it.slot==n } } ?: return@run
                    api.saveRadar(sessionRecovery.fresh(currentSession.userId),slot,make,model,city,budgetValue?.times(1000000L),newAlert,dropAlert,deviceAlert)
                    reload(); message="رادار ذخیره شد."
                }
            },modifier=Modifier.fillMaxWidth()) { Text("ذخیره رادار") }
            OutlinedButton(enabled=!busy,onClick={run{reload()}},modifier=Modifier.fillMaxWidth()){Text("تازه‌سازی")}
            if(busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            if(message.isNotBlank()) Text(message)
        }
        item { Text("رادارهای من ("+rules.size+" از ۲۰)",fontWeight=FontWeight.Bold,fontSize=18.sp)
            if (rulesError) {
                Text("دریافت رادارها ناموفق بود.")
                TextButton(enabled=!busy,onClick={run{reloadRules()}}){Text("تلاش مجدد رادارها")}
            } else if(loaded && rules.isEmpty()) Text("هنوز راداری ذخیره نشده است.") }
        items(rules,key={"rule-"+it.id}) { rule ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Text(rule.label(),fontWeight=FontWeight.Bold)
                    Text((if(rule.active) "فعال" else "متوقف")+" | "+(if(rule.notifyDevice) "اعلان گوشی فعال" else "اعلان گوشی خاموش"))
                    Text(listOfNotNull("آگهی جدید".takeIf{rule.notifyNew},"کاهش قیمت".takeIf{rule.notifyDrop}).joinToString("، "))
                    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
                        TextButton(enabled=!busy,onClick={run{api.changeRadar(sessionRecovery.fresh(currentSession.userId),rule.id,active=!rule.active);reload()}}){Text(if(rule.active)"توقف" else "فعال‌سازی")}
                        TextButton(enabled=!busy,onClick={pendingDelete=rule}){Text("حذف")}
                    }
                    TextButton(enabled=!busy,onClick={run{api.changeRadar(sessionRecovery.fresh(currentSession.userId),rule.id,device=!rule.notifyDevice);reload()}}){Text(if(rule.notifyDevice)"خاموش کردن اعلان گوشی" else "فعال کردن اعلان گوشی")}
                }
            }
        }
        item { Text("صندوق اعلان‌ها ("+alerts.count{!it.isRead}+" خوانده‌نشده)",fontWeight=FontWeight.Bold,fontSize=18.sp)
            if (alertsBusy) LinearProgressIndicator(Modifier.fillMaxWidth())
            if (alertsError) {
                Text("دریافت صندوق اعلان‌ها ناموفق بود.")
                TextButton(enabled=!alertsBusy,onClick={reloadAlerts()}){Text("تلاش مجدد صندوق اعلان‌ها")}
            } else if(alertsLoaded && alerts.isEmpty()) Text("هنوز اعلان منطبق تازه‌ای ندارید.") }
        items(alerts,key={"alert-"+it.id}) { alert ->
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Text((if(alert.kind=="price_drop")"کاهش قیمت" else "آگهی جدید")+(if(!alert.isRead)" • جدید" else ""),fontWeight=FontWeight.Bold)
                    rules.firstOrNull{it.id==alert.radarId}?.let { Text(it.label()) }
                    if(alert.kind=="price_drop") Text("قیمت قبلی: "+radarPrice(alert.oldPrice,alert.currency))
                    Text("قیمت: "+radarPrice(alert.newPrice,alert.currency))
                    Text(alert.observedAt,style=MaterialTheme.typography.bodySmall)
                    TextButton(enabled=!busy,onClick={run{val car=api.radarListing(alert.listingId);if(car==null)message="آگهی دیگر در دسترس نیست." else onListing(car)}}){Text("مشاهده آگهی")}
                    if(!alert.isRead) TextButton(enabled=!busy && !alertsBusy,onClick={run{api.readRadarAlert(sessionRecovery.fresh(currentSession.userId),alert.id);reloadAlerts()}}){Text("خوانده شد")}
                }
            }
        }
    }
    pendingDelete?.let { rule ->
        AlertDialog(onDismissRequest={pendingDelete=null},title={Text("حذف رادار")},text={Text("رادار و اعلان‌های مرتبط حذف شوند؟")},confirmButton={TextButton(enabled=!busy,onClick={pendingDelete=null;run{api.deleteRadar(sessionRecovery.fresh(currentSession.userId),rule.id);reload()}}){Text("حذف")}},dismissButton={TextButton(onClick={pendingDelete=null}){Text("انصراف")}})
    }
}
@Composable
private fun RadarChoice(label: String, checked: Boolean, enabled: Boolean, onChange: (Boolean)->Unit) {
    Row(verticalAlignment=Alignment.CenterVertically) { Checkbox(checked,onChange,enabled=enabled);Text(label) }
}
private fun radarPrice(price: String?,currency: String): String = try {
    val n=BigDecimal(price ?: error("missing"))
    NumberFormat.getNumberInstance(Locale("fa","IR")).format(if(currency=="IRR")n.divide(BigDecimal.TEN) else n)+(if(currency=="IRR")" تومان" else " "+currency)
} catch(_: Exception) { "نامشخص" }
