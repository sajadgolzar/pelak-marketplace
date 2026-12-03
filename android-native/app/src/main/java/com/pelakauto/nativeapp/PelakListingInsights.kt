package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

internal data class ListingInsight(val id: String, val title: String, val status: String,
    val total: Long, val today: Long, val week: Long, val favorites: Long,
    val buyers: Long, val messages: Long,
    val webIr: Long = 0, val webCom: Long = 0, val iosPwa: Long = 0, val android: Long = 0,
    val otherPwa: Long = 0, val legacy: Long = 0, val guest: Long = 0)

@Composable
internal fun PelakListingInsights(api: PelakApi, session: PelakSession, sessionRecovery: PelakSessionRecovery) {
    var rows by remember(session.userId) { mutableStateOf(emptyList<ListingInsight>()) }
    var busy by remember(session.userId) { mutableStateOf(false) }
    var error by remember(session.userId) { mutableStateOf<String?>(null) }
    var more by remember(session.userId) { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    suspend fun load(reset: Boolean) {
        if (busy) return
        busy = true; error = null
        try {
            val offset = if (reset) 0 else rows.size
            val next = sessionRecovery.read(session.userId) { api.myListingInsights(it, offset) }
            rows = if (reset) next else (rows + next).distinctBy { it.id }
            more = next.size == 50
        } catch (cancel: CancellationException) { throw cancel }
        catch (e: Exception) {
            error = if (e is PelakReauthRequired) "اعتبار ورود پایان یافته است؛ دوباره وارد همین حساب شو."
            else if (e is PelakHttpException && e.status == 401)
                "اعتبار ورود بازیابی نشد؛ اتصال اینترنت را بررسی کن یا دوباره وارد حساب شو."
            else if (e is PelakHttpException) "دریافت آمار ناموفق بود (خطای سرور ${e.status}). دوباره تلاش کن."
            else "دریافت آمار ناموفق بود. دوباره تلاش کن."
        }
        finally { busy = false }
    }
    LaunchedEffect(session.userId, session.accessToken) { load(true) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("عملکرد آگهی‌ها", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            Text("مجموع سایت، وب‌اپ و اندروید؛ هر حساب یا شناسه مرورگر حداکثر یک بار در روز برای هر آگهی. بازدید مالکِ واردشده حذف می‌شود. آمار قدیمی بازسازی نمی‌شود.",
                style = MaterialTheme.typography.bodySmall)
            OutlinedButton(enabled = !busy, onClick = { scope.launch { load(true) } }) { Text("تازه‌سازی آمار") }
            if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            if (!busy && error == null && rows.isEmpty()) Text("هنوز آگهی‌ای برای نمایش آمار ندارید.")
        }
        items(rows, key = { it.id }) { row ->
            Card(shape = RoundedCornerShape(16.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(row.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text(listingStatusLabel(row.status), color = MaterialTheme.colorScheme.primary)
                    MetricPair("کل بازدید ثبت‌شده", row.total, "بازدید امروز", row.today)
                    MetricPair("۷ روز اخیر", row.week, "نشان‌های فعال", row.favorites)
                    MetricPair("خریداران پیام‌دهنده", row.buyers, "پیام‌های دریافتی", row.messages)
                    Text("منابع بازدید", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    MetricPair("سایت ایران (.ir)", row.webIr, "سایت بین‌المللی (.com)", row.webCom)
                    MetricPair("وب‌اپ آیفون", row.iosPwa, "اندروید", row.android)
                    MetricPair("سایر وب‌اپ‌ها", row.otherPwa, "منبع قدیمی نامشخص", row.legacy)
                    Text("از این تعداد، بازدید مهمان: " + row.guest, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        if (more) item { OutlinedButton(enabled = !busy, onClick = { scope.launch { load(false) } }) { Text("آگهی‌های بیشتر") } }
    }
}

@Composable
private fun MetricPair(left: String, a: Long, right: String, b: Long) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(left to a, right to b).forEach { (label, value) ->
            Surface(Modifier.weight(1f), shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.primaryContainer) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(label, style = MaterialTheme.typography.bodySmall)
                    Text(java.text.NumberFormat.getIntegerInstance(java.util.Locale.US).format(value),
                        style = MaterialTheme.typography.headlineSmall, color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
