package com.pelakauto.nativeapp

import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.Composable

// Finite backing range, very large enough for ordinary use. The initial page
// is exactly divisible by count, so logical photo 1 is always shown initially.
// Physical right swipe advances the logical index for both RTL and LTR screens.
internal fun galleryCyclePages(count: Int): Int = if (count > 1) count * 100_000 else count.coerceAtLeast(1)
internal fun galleryCycleInitial(count: Int): Int = if (count > 1) count * 50_000 else 0
internal fun galleryLogicalIndex(physical: Int, count: Int): Int =
    if (count <= 1) 0 else Math.floorMod(physical,count)
internal fun galleryAdvance(index: Int, count: Int, delta: Int): Int =
    if (count <= 1) 0 else Math.floorMod(index + delta,count)

@Composable
internal fun rememberCycleGalleryPager(count: Int): PagerState =
    rememberPagerState(initialPage = galleryCycleInitial(count), pageCount = { galleryCyclePages(count) })
