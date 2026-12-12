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

internal data class OwnerListingPage(val rows: List<Car>, val next: OwnerListingCursor?)

internal fun Car.ownerListingCursor(): OwnerListingCursor = OwnerListingCursor(requireNotNull(createdAt), id)

internal fun ownerListingWindow(owner: String, raw: List<Car>, pageSize: Int,
    filter: OwnerListingCategory = OwnerListingCategory.ALL): OwnerListingPage {
    require(owner.isNotBlank() && pageSize in 1..30 && raw.size <= pageSize + 1)
    check(raw.all { it.userId == owner && it.id.isNotBlank() })
    val displayed = raw.take(pageSize)
    val next = if (raw.size > pageSize) displayed.last().ownerListingCursor() else null
    val rows = if (filter == OwnerListingCategory.ALL) displayed else displayed.filter { ownerListingCategory(it) == filter }
    return OwnerListingPage(rows, next)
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
