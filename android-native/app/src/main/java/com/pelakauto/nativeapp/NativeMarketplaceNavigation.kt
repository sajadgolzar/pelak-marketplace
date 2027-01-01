package com.pelakauto.nativeapp

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Fixed same-origin destinations only. No account credentials or session tokens
// are included in these links. Web-backed entries are explicitly identified
// until their native implementation has been integrated and independently tested.
internal enum class MarketplaceDestination(val title: String, val path: String, val icon: ImageVector) {
    ALL("همه", "/all/", Icons.Outlined.GridView),
    VEHICLES("وسایل نقلیه", "/all/", Icons.Outlined.DirectionsCar),
    OTHER("سایر", "/all/", Icons.Outlined.MoreHoriz),
    MAP_PICKER("انتخاب موقعیت روی نقشه", "/?pelakGeo=1", Icons.Outlined.Map),
    MAP("پلاک مپ", "/pelak-map/", Icons.Outlined.Map),
    AUTO("خودرو", "/ads/", Icons.Outlined.DirectionsCar),
    PROPERTY("املاک", "/property/", Icons.Outlined.Home),
    MOTOR("موتورسیکلت", "/motorcycles/", Icons.Outlined.TwoWheeler),
    MARKET("خدمات و کسب‌وکارها", "/services/", Icons.Outlined.Storefront),
    NEWS("روزنامه", "/newspaper/", Icons.Outlined.Article),
    PAYMENT("خدمات پرداخت", "/#pelakPaymentServices", Icons.Outlined.Payment),
    PRICES("قیمت روز خودرو", "/prices/", Icons.Outlined.TrendingUp),
    ESTIMATE("تخمین قیمت", "/car-price.html", Icons.Outlined.Calculate),
    COMPARE("مقایسه خودرو", "/comparisons/", Icons.Outlined.CompareArrows),
    HISTORY("تاریخچه قیمت", "/prices/history/", Icons.Outlined.ShowChart),
    TOOLS("ابزارهای رایگان", "/tools/", Icons.Outlined.Build),
    SHOWROOMS("کسب‌وکارهای ثبت‌شده", "/businesses/", Icons.Outlined.Storefront),
    BUSINESSES("کسب‌وکارهای ثبت‌شده", "/businesses/", Icons.Outlined.Storefront),
    GARAGE("گاراژ من", "/?pelakView=garage", Icons.Outlined.DirectionsCar),
    REGISTER("ثبت سایر آگهی‌ها", "/?pelakCategoryNav=register", Icons.Outlined.AddCircleOutline),
    REGISTER_PROPERTY("آگهی املاک", "/property/", Icons.Outlined.Home),
    REGISTER_MOTOR("آگهی موتورسیکلت", "/motorcycles/", Icons.Outlined.TwoWheeler),
    REGISTER_PARTS("آگهی لوازم یدکی", "/parts/", Icons.Outlined.Build),
    REGISTER_SERVICE("ارائه یا درخواست خدمات", "/services/?section=services", Icons.Outlined.Build),
    REGISTER_GOODS("فروش کالا و محصولات", "/services/?section=goods", Icons.Outlined.Storefront),
    REGISTER_WANTED("درخواست خرید خودرو", "/wanted-cars/", Icons.Outlined.DirectionsCar),
    REGISTER_PAPER("آگهی روزنامه‌ای", "/newspaper/", Icons.Outlined.Article),
    REGISTER_JOBS("کاریابی و فرصت‌های شغلی", "/newspaper/?section=jobs", Icons.Outlined.Article),
    REGISTER_LOST("گمشده و پیداشده", "/newspaper/?section=lost_items", Icons.Outlined.Article),
    REGISTER_DOCUMENTS("مدارک مفقودی", "/newspaper/?section=lost_documents", Icons.Outlined.Article),
    REGISTER_ROOMMATES("هم‌خانه", "/newspaper/?section=roommates", Icons.Outlined.Home),
    REGISTER_BUSINESS("ثبت کسب‌وکار مجازی", "/businesses/?register=1", Icons.Outlined.Storefront),
    MANAGE("کسب‌وکارهای من · وب", "/?pelakCategoryNav=account", Icons.Outlined.ListAlt),
    MY_LISTINGS("آگهی‌های من · وب", "/?pelakCategoryNav=account", Icons.Outlined.ListAlt),
    CATEGORY_FAVORITES("نشان‌های سایر آگهی‌ها", "/?pelakCategoryNav=favorites", Icons.Outlined.BookmarkBorder),
    CAR_NEWS("اخبار خودرویی", "/news/", Icons.Outlined.Article),
    ABOUT("با پلاک بیشتر آشنا شوید", "/about/", Icons.Outlined.Info);

    val url: String get() = "https://pelakauto.ir" + path
}

// No horizontal category scrolling; the visible grouping matches the website.
internal val marketplaceCategories = listOf(
    MarketplaceDestination.ALL, MarketplaceDestination.VEHICLES,
    MarketplaceDestination.PROPERTY, MarketplaceDestination.MARKET, MarketplaceDestination.NEWS, MarketplaceDestination.OTHER,
    MarketplaceDestination.PAYMENT
)

internal val categoryRegistrationDestinations = listOf(
    MarketplaceDestination.REGISTER_PROPERTY, MarketplaceDestination.REGISTER_MOTOR,
    MarketplaceDestination.REGISTER_PARTS, MarketplaceDestination.REGISTER_WANTED,
    MarketplaceDestination.REGISTER_SERVICE, MarketplaceDestination.REGISTER_GOODS,
    MarketplaceDestination.REGISTER_PAPER, MarketplaceDestination.REGISTER_JOBS,
    MarketplaceDestination.REGISTER_LOST, MarketplaceDestination.REGISTER_DOCUMENTS,
    MarketplaceDestination.REGISTER_ROOMMATES, MarketplaceDestination.REGISTER_BUSINESS
)

internal fun marketplaceWebAccountRequired(destination: MarketplaceDestination): Boolean =
    destination in categoryRegistrationDestinations ||
        destination in setOf(MarketplaceDestination.REGISTER, MarketplaceDestination.MANAGE, MarketplaceDestination.MY_LISTINGS, MarketplaceDestination.GARAGE, MarketplaceDestination.CATEGORY_FAVORITES)

internal fun categoryRegistrationPathHint(destination: MarketplaceDestination): String? =
    if (destination in categoryRegistrationDestinations && destination != MarketplaceDestination.REGISTER_BUSINESS)
        "در صفحهٔ دسته، دکمهٔ ثبت آگهی را بزن. خود سایت فرم اختصاصی و ادامهٔ ورود را مدیریت می‌کند."
    else null

internal fun openMarketplaceDestination(context: Context, destination: MarketplaceDestination): Boolean {
    return try {
        val intent=Intent(Intent.ACTION_VIEW, Uri.parse(destination.url))
        if (context !is android.app.Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        true
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(context, "مرورگر برای باز کردن این بخش در دسترس نیست.", Toast.LENGTH_SHORT).show()
        false
    }
}

@Composable
internal fun MarketplaceBridgeNotice(destination: MarketplaceDestination,onContinue: () -> Unit,onClose: () -> Unit) {
    AlertDialog(onDismissRequest=onClose,title={Text(destination.title)},text={
        Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {
            Text("این بخش در وب رسمی پلاک باز می‌شود. حساب مرورگر مستقل است؛ اگر قبلاً در وب وارد شده‌ای نیازی به ورود دوباره نیست.")
            categoryRegistrationPathHint(destination)?.let {Text(it)}
            if(destination==MarketplaceDestination.MANAGE)Text("در بخش پلاک من، گزینه کسب‌وکارهای من را باز کن.")
            if(destination==MarketplaceDestination.MY_LISTINGS)Text("در بخش پلاک من، گزینه آگهی‌های من را باز کن.")
            Text("در صورت نیاز، فقط خود سایت درخواست ورود می‌کند. برای بازگشت به اپ از دکمه بازگشت گوشی استفاده کن.")
        }
    },confirmButton={Button(onClick=onContinue,modifier=Modifier.testTag("market-web-continue")){Text("ادامه در وب پلاک")}},
        dismissButton={TextButton(onClick=onClose){Text("بازگشت")}})
}

// No session injection, embedded credential collection, or unconditional additional login.
// Explain the browser's independent account session only once for account-specific web routes.
@Composable
internal fun rememberMarketplaceLauncher(): (MarketplaceDestination) -> Unit {
    val context=LocalContext.current
    val prefs=remember(context){context.getSharedPreferences("pelak_web_bridge",Context.MODE_PRIVATE)}
    var pending by rememberSaveable {mutableStateOf<MarketplaceDestination?>(null)}
    pending?.let { destination ->
        MarketplaceBridgeNotice(destination,onContinue={
            if(openMarketplaceDestination(context,destination)) {
                prefs.edit().putBoolean("account_notice_seen",true).apply()
                pending=null
            }
        },onClose={pending=null})
    }
    return { destination ->
        if(marketplaceWebAccountRequired(destination) && !prefs.getBoolean("account_notice_seen",false))pending=destination
        else openMarketplaceDestination(context,destination)
    }
}

private val MarketNavy = Color(0xFF11243D)
private val MarketGreen = Color(0xFF16834E)

@Composable
internal fun MarketplaceCategoryGrid(
    selected: MarketplaceDestination = MarketplaceDestination.AUTO,
    onSelect: (MarketplaceDestination) -> Unit
) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp)
        .testTag("market-category-grid"), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        marketplaceCategories.chunked(3).forEach { group ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                group.forEach { destination ->
                    val active = selected == destination
                    OutlinedCard(
                        onClick = { onSelect(destination) }, modifier = Modifier.weight(1f)
                            .heightIn(min = 70.dp).testTag("market-" + destination.name),
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.outlinedCardColors(
                            containerColor = if (active) Color(0xFFE2F5E9) else Color(0xFFF3F5F7),
                            contentColor = if (active) MarketGreen else MarketNavy
                        ),
                        border = BorderStroke(1.dp, if (active) MarketGreen else Color(0xFFDFE5EB))
                    ) {
                        Column(Modifier.fillMaxWidth().padding(horizontal = 3.dp, vertical = 7.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Icon(destination.icon, null, Modifier.size(22.dp))
                            Text(destination.title, fontSize = 11.sp, textAlign = TextAlign.Center,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                maxLines = 2)
                        }
                    }
                }
                repeat(3 - group.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun MarketplaceFeatureCard(
    title: String, subtitle: String, icon: ImageVector, tint: Color,
    modifier: Modifier = Modifier, onClick: () -> Unit
) {
    OutlinedCard(onClick = onClick, modifier = modifier.heightIn(min = 98.dp),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.outlinedCardColors(containerColor = tint, contentColor = MarketNavy),
        border = BorderStroke(1.dp, tint.copy(alpha = 0.8f))) {
        Column(Modifier.fillMaxWidth().padding(11.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Icon(icon, null, Modifier.size(27.dp), tint = MarketNavy)
            Text(title, fontSize = 13.sp, fontWeight = FontWeight.Bold, maxLines = 2)
            Text(subtitle, fontSize = 11.sp, color = Color(0xFF53657A), maxLines = 2)
        }
    }
}

@Composable
internal fun MarketplaceDiscoverHub(onNativeDiscover: () -> Unit, onRadar: () -> Unit,
    onOpen: (MarketplaceDestination) -> Unit) {
    val sections = listOf(
        "بازار خودرو" to listOf(MarketplaceDestination.PRICES, MarketplaceDestination.ESTIMATE,
            MarketplaceDestination.COMPARE, MarketplaceDestination.HISTORY),
        "ابزارها و فروشگاه‌ها" to listOf(MarketplaceDestination.TOOLS, MarketplaceDestination.BUSINESSES),
        "راهنما و خدمات" to listOf(MarketplaceDestination.CAR_NEWS, MarketplaceDestination.PAYMENT,
            MarketplaceDestination.ABOUT, MarketplaceDestination.MAP)
    )
    val tones = listOf(Color(0xFFE8F0FE), Color(0xFFE8F5E9), Color(0xFFFFF3E0), Color(0xFFF3E8FF))
    LazyColumn(Modifier.fillMaxSize().testTag("market-discover-hub"),
        contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(11.dp)) {
        item("discover-heading") {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("کشف پلاک", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = MarketNavy)
                Text("ابزارها و خدمات موردنیازت در یک جا", color = Color(0xFF53657A), fontSize = 13.sp)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    MarketplaceFeatureCard("کشف همهٔ آگهی‌ها", "از همه دسته‌ها · در اپ پلاک", Icons.Outlined.StarBorder,
                        Color(0xFFE8F5E9), Modifier.weight(1f).testTag("discover-native"), onNativeDiscover)
                    MarketplaceFeatureCard("رادار خودرو", "در اپ پلاک", Icons.Outlined.Search,
                        Color(0xFFE0F5F5), Modifier.weight(1f).testTag("discover-radar"), onRadar)
                }
            }
        }
        sections.forEachIndexed { index, (title, items) ->
            item("section-$index") {
                Text(title, fontWeight = FontWeight.Bold, color = MarketNavy, fontSize = 15.sp)
            }
            items.chunked(2).forEachIndexed { rowIndex, row ->
                item("section-$index-row-$rowIndex") {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        row.forEachIndexed { n, destination ->
                            MarketplaceFeatureCard(destination.title, "ادامه در وب پلاک", destination.icon,
                                tones[(rowIndex * 2 + n) % tones.size],
                                Modifier.weight(1f).testTag("discover-" + destination.name)) { onOpen(destination) }
                        }
                        if (row.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
            }
        }
    }
}

@Composable
internal fun MarketplaceRegistrationChooser(onVehicle:()->Unit,onOther:()->Unit,
    onCategory:(MarketplaceDestination)->Unit={onOther()}) {
    var selected by rememberSaveable{mutableStateOf("")}
    val categories=categoryRegistrationDestinations.associateBy{it.title}
    LazyColumn(Modifier.fillMaxSize().testTag("market-registration-chooser"),contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(9.dp)){
        item("heading"){
            Text("ثبت آگهی",style=MaterialTheme.typography.headlineSmall,fontWeight=FontWeight.Bold,color=MarketNavy)
            Text("ثبت آگهی رایگان است. ابتدا عکس را آماده کن.",color=Color(0xFF53657A),fontSize=13.sp)
        }
        item("unified"){
            MarketplaceFeatureCard("ثبت آگهی جدید","فرم یکپارچه و انتخاب عکس · وب رسمی پلاک",Icons.Outlined.AddCircleOutline,
                Color(0xFFE8F5E9),Modifier.fillMaxWidth().testTag("register-web-categories"),onOther)
        }
        item("vehicle"){
            MarketplaceFeatureCard("ثبت آگهی خودرو در اپ","انتخاب عکس، مشخصات و پیش‌نویس محلی",Icons.Outlined.DirectionsCar,
                Color(0xFFF5F6F7),Modifier.fillMaxWidth().testTag("register-native-vehicle"),onVehicle)
        }
        item("category"){
            Text("ورود مستقیم به یک دسته",fontWeight=FontWeight.Bold,color=MarketNavy)
            RequiredLocationPicker("دسته آگهی",selected,categories.keys.toList(),true,"register-category-picker"){label->
                selected=label;categories[label]?.let(onCategory)
            }
            Text("برای سایر دسته‌ها، فرم رسمی وب پلاک باز می‌شود. در صورت نیاز خود سایت ورود را مدیریت می‌کند.",fontSize=12.sp,color=Color(0xFF53657A))
        }
    }
}

/** Registration shortcuts never pretend the public route itself is a native form. */
internal fun categoryRegistrationShortcut(destination: MarketplaceDestination): MarketplaceDestination =
    when (destination) {
        MarketplaceDestination.PROPERTY -> MarketplaceDestination.REGISTER_PROPERTY
        MarketplaceDestination.MOTOR -> MarketplaceDestination.REGISTER_MOTOR
        MarketplaceDestination.NEWS -> MarketplaceDestination.REGISTER_PAPER
        else -> MarketplaceDestination.REGISTER
    }

@Composable
internal fun MarketplaceCategoryWebActions(destination: MarketplaceDestination,
    onOpen:(MarketplaceDestination)->Unit) {
    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(6.dp)) {
        Button(onClick={onOpen(categoryRegistrationShortcut(destination))},
            modifier=Modifier.weight(1f).testTag("category-register-web")) {
            Text("ثبت آگهی · وب")
        }
        OutlinedButton(onClick={onOpen(destination)},
            modifier=Modifier.weight(1f).testTag("category-filters-web")) {
            Text("نقشه و فیلترها · وب",fontSize=12.sp)
        }
    }
}
