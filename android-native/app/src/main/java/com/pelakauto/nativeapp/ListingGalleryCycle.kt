package com.pelakauto.nativeapp

import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.snapshotFlow
import kotlinx.coroutines.flow.collectLatest

// Finite backing range, very large enough for ordinary use. The initial page
// is exactly divisible by count, so logical photo 1 is always shown initially.
// Physical right swipe advances the logical index for both RTL and LTR screens.
internal fun galleryCyclePages(count: Int): Int = if (count > 1) count.coerceAtMost(32) * 100 else count.coerceAtLeast(1)
internal fun galleryCycleInitial(count: Int): Int = if (count > 1) count.coerceAtMost(32) * 50 else 0
internal fun galleryLogicalIndex(physical: Int, count: Int): Int =
    if (count <= 1) 0 else Math.floorMod(physical,count)
internal fun galleryAdvance(index: Int, count: Int, delta: Int): Int =
    if (count <= 1) 0 else Math.floorMod(index + delta,count)

@Composable
internal fun rememberCycleGalleryPager(count:Int,initialIndex:Int=0):PagerState {
    val pager=rememberPagerState(initialPage=galleryCycleInitial(count)+initialIndex.coerceIn(0,(count-1).coerceAtLeast(0)),pageCount={galleryCyclePages(count)})
    LaunchedEffect(pager,count){if(count>1)snapshotFlow{pager.settledPage}.collectLatest { page ->
        if(page<count*2 || page>=galleryCyclePages(count)-count*2)pager.scrollToPage(galleryCycleInitial(count)+galleryLogicalIndex(page,count))
    }}
    return pager
}
