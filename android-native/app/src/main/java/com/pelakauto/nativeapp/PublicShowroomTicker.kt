package com.pelakauto.nativeapp

import android.animation.ValueAnimator
import android.content.Context
import android.os.Build
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import androidx.compose.foundation.interaction.collectIsDraggedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import org.json.JSONArray

private val publicShowroomSlug = Regex("[a-z0-9-]{4,100}")

internal data class PublicShowroomCard(val slug: String, val name: String, val city: String? = null)

internal fun publicShowroomPage(slug: String): String? =
    slug.takeIf(publicShowroomSlug::matches)?.let { "https://pelakauto.ir/?showroom=$it" }

internal fun parsePublicShowroomTicker(raw: String): List<PublicShowroomCard> {
    val directory = JSONArray(raw)
    val entries = linkedMapOf<String, PublicShowroomCard>()
    for (index in 0 until directory.length()) {
        val row = directory.optJSONObject(index) ?: continue
        // The public directory can include pending profiles; only explicitly approved entries rotate.
        if (row.opt("verified") != true) continue
        val slug = row.opt("slug") as? String ?: continue
        if (!publicShowroomSlug.matches(slug) || slug in entries) continue
        val name = (row.opt("name") as? String)?.trim()?.take(100)?.takeIf(String::isNotBlank) ?: continue
        val city = (row.opt("city") as? String)?.trim()?.take(50)?.takeIf(String::isNotBlank)
        entries[slug] = PublicShowroomCard(slug, name, city)
    }
    return entries.values.toList()
}

private fun systemAllowsTickerMotion(context: Context): Boolean =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ValueAnimator.areAnimatorsEnabled()
    else Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f

@Composable
internal fun PublicShowroomTicker(
    entries: List<PublicShowroomCard>,
    onOpen: (PublicShowroomCard) -> Unit
) {
    if (entries.isEmpty()) return
    val context = LocalContext.current
    val view = LocalView.current
    val accessibility = remember(context) { context.getSystemService(AccessibilityManager::class.java) }
    var assistiveAccess by remember(accessibility) { mutableStateOf(accessibility?.isEnabled == true) }
    DisposableEffect(accessibility) {
        val listener = AccessibilityManager.AccessibilityStateChangeListener { enabled -> assistiveAccess = enabled }
        accessibility?.addAccessibilityStateChangeListener(listener)
        onDispose { accessibility?.removeAccessibilityStateChangeListener(listener) }
    }

    var paused by rememberSaveable { mutableStateOf(false) }
    var tickerFocused by remember { mutableStateOf(false) }
    val pager = rememberPagerState(pageCount = { entries.size })
    val dragged by pager.interactionSource.collectIsDraggedAsState()
    val automatic = entries.size > 1 && !assistiveAccess && systemAllowsTickerMotion(context)
    LaunchedEffect(pager, automatic, paused, tickerFocused, dragged) {
        if (!automatic || paused || tickerFocused || dragged) return@LaunchedEffect
        while (true) {
            delay(5500)
            if (view.isShown && view.hasWindowFocus() && !pager.isScrollInProgress && systemAllowsTickerMotion(context)) {
                if (pager.currentPage < entries.lastIndex) pager.animateScrollToPage(pager.currentPage + 1)
                else pager.scrollToPage(0)
            }
        }
    }

    Surface(color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth()) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("نمایشگاه‌ها", style = MaterialTheme.typography.labelMedium, maxLines = 1)
            HorizontalPager(
                state = pager,
                modifier = Modifier.weight(1f)
            ) { page ->
                val showroom = entries[page]
                TextButton(
                    onClick = { paused = true; onOpen(showroom) },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        .onFocusChanged { tickerFocused = it.isFocused }
                ) {
                    Text(listOfNotNull(showroom.name, showroom.city).joinToString(" · "),
                        maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            if (automatic) {
                TextButton(
                    onClick = { paused = !paused },
                    modifier = Modifier.heightIn(min = 48.dp),
                    contentPadding = PaddingValues(horizontal = 4.dp)
                ) { Text(if (paused) "ادامه حرکت" else "توقف حرکت", style = MaterialTheme.typography.labelSmall) }
            }
        }
    }
}
