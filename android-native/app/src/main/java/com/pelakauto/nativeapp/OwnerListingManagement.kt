package com.pelakauto.nativeapp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

internal fun canManageOwnerListing(car: Car, ownerId: String?): Boolean =
    !ownerId.isNullOrBlank() && ownerId == car.userId

internal fun showListingSellerContact(car: Car, ownerId: String?): Boolean =
    car.listingStatus == "published" && car.sellerPhone.isNotBlank() && !canManageOwnerListing(car, ownerId)

@Composable
internal fun OwnerListingManagement(
    car: Car,
    ownerId: String?,
    busy: Boolean,
    opening: Boolean,
    onEdit: () -> Unit,
    onRenew: () -> Unit,
    onCancel: () -> Unit
) {
    if (!canManageOwnerListing(car, ownerId)) return
    val canEdit = canOpenPublishedEdit(car, ownerId)
    val canRenew = car.listingStatus == "published" || car.listingStatus == "archived"
    val canCancel = canRenew || car.listingStatus == "draft"
    if (!canEdit && !canCancel) return
    var actionsOpen by remember(car.id, ownerId, car.listingStatus) { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (canEdit) {
            Button(onClick = onEdit, enabled = !busy, modifier = Modifier.weight(1f)) {
                Text(if (opening) "در حال باز کردن…" else "ویرایش آگهی")
            }
        }
        Box(if (canEdit) Modifier else Modifier.fillMaxWidth()) {
            OutlinedButton(
                enabled = !busy,
                onClick = { actionsOpen = true },
                modifier = if (canEdit) Modifier else Modifier.fillMaxWidth()
            ) { Text("عملیات") }
            DropdownMenu(expanded = actionsOpen, onDismissRequest = { actionsOpen = false }) {
                if (canRenew) DropdownMenuItem(
                    text = { Text("تمدید آگهی") },
                    enabled = !busy,
                    onClick = { actionsOpen = false; onRenew() }
                )
                if (canCancel) DropdownMenuItem(
                    text = { Text("لغو آگهی", color = MaterialTheme.colorScheme.error) },
                    enabled = !busy,
                    onClick = { actionsOpen = false; onCancel() }
                )
            }
        }
    }
}
