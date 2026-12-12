package com.pelakauto.nativeapp

internal data class PublishedListingRevision(
    val id: String, val status: String, val snapshot: Car, val rejectionReason: String? = null
) {
    val editable: Boolean get() = status == "editing" || status == "rejected"
}

internal fun canOpenPublishedEdit(car: Car, owner: String?): Boolean =
    !owner.isNullOrBlank() && car.userId == owner && car.listingStatus == "published"

internal fun nativeRevisionPhotoPath(owner: String, revision: String, photo: String): String {
    val id = Regex("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
    val v4 = Regex("[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
    require(id.matches(owner) && id.matches(revision) && v4.matches(photo))
    return "$owner/$revision/$photo.jpg"
}
