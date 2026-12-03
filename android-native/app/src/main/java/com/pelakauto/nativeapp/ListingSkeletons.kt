package com.pelakauto.nativeapp

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

/** One shared pulse for the placeholders; no animation on low-memory/reduced-motion devices. */
@Composable
internal fun ListingSkeletons(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val animate = remember(context) { runCatching { pelakIntroMotionAllowed(context) }.getOrDefault(false) }
    val opacity = if (animate) {
        val transition = rememberInfiniteTransition(label = "listing skeleton")
        val value by transition.animateFloat(0.60f, 0.95f,
            infiniteRepeatable(tween(850), RepeatMode.Reverse), label = "card pulse")
        value
    } else 0.85f
    LazyColumn(modifier.fillMaxSize().semantics { contentDescription = "در حال دریافت آگهی‌ها" },
        contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
        items(4) {
            val tint = Color(0xFFE0E7EF).copy(alpha = opacity)
            Card(shape = RoundedCornerShape(15.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = BorderStroke(1.dp, Color(0xFFE0E7EF))) {
                Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(124.dp).background(tint, RoundedCornerShape(12.dp)))
                    Spacer(Modifier.width(11.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        for (fraction in listOf(0.90f, 0.64f, 0.78f, 0.52f)) {
                            Box(Modifier.fillMaxWidth(fraction).height(12.dp).background(tint, RoundedCornerShape(6.dp)))
                        }
                    }
                }
            }
        }
    }
}
