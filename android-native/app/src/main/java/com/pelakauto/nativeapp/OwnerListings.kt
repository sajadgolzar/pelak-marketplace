package com.pelakauto.nativeapp

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

internal enum class OwnerListingCategory(val label: String) {
    ALL("همه"), DRAFT("پیش‌نویس"), PENDING("در انتظار بررسی"),
    NEEDS_REVISION("نیازمند اصلاح"), PUBLISHED("منتشرشده"), ARCHIVED("بایگانی‌شده")
}

internal fun ownerListingCategory(car: Car): OwnerListingCategory = when (car.listingStatus) {
    "published" -> OwnerListingCategory.PUBLISHED
    "sold", "archived" -> OwnerListingCategory.ARCHIVED
    "draft" -> when {
        car.review?.state == "needs_revision" -> OwnerListingCategory.NEEDS_REVISION
        car.submitted || car.review?.state == "resubmitted" -> OwnerListingCategory.PENDING
        else -> OwnerListingCategory.DRAFT
    }
    else -> OwnerListingCategory.ALL
}

internal data class OwnerListingCursor(val at: String, val id: String)

internal suspend fun loadAllOwnerListings(
    owner: String, pageSize: Int = 100, fetch: suspend (OwnerListingCursor?, Int) -> List<Car>
): List<Car> {
    require(owner.isNotBlank() && pageSize in 1..100)
    val rows = LinkedHashMap<String, Car>()
    val seenCursors = mutableSetOf<OwnerListingCursor>()
    var cursor: OwnerListingCursor? = null
    while (true) {
        val page = fetch(cursor, pageSize)
        check(page.all { it.userId == owner && it.id.isNotBlank() })
        page.forEach { rows[it.id] = it }
        if (page.size < pageSize) return rows.values.toList()
        val last = page.last()
        val next = OwnerListingCursor(requireNotNull(last.createdAt), last.id)
        check(next.at.isNotBlank() && seenCursors.add(next)) { "صفحه‌بندی آگهی‌های من تکرار شد" }
        cursor = next
    }
}

@Composable
internal fun OwnerListingCategoryPicker(selected: OwnerListingCategory, onSelect: (OwnerListingCategory) -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        OwnerListingCategory.entries.forEach { category ->
            FilterChip(selected = selected == category, onClick = { onSelect(category) }, label = { Text(category.label) })
        }
    }
}

internal enum class ShowroomDestination(val page: String, val label: String) {
    REGISTER("dealer-register", "ثبت نمایشگاه"), MANAGE("dealer-manage", "مدیریت نمایشگاه")
}
