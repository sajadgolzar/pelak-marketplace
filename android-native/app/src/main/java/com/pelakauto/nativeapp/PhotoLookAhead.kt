package com.pelakauto.nativeapp

import java.net.URI

// Map a signed response to the exact requested image on the existing Storage
// host before making it available through the anonymous cache.
internal fun publicBatchPhotoUrl(root: String, path: String, signed: String): String? = runCatching {
    val route = "/storage/v1/object/sign/car-images/"
    val expected = URI(root)
    val raw = when {
        signed.startsWith("/object/sign/car-images/") -> root + "/storage/v1" + signed
        signed.startsWith(route) -> root + signed
        else -> signed
    }
    val u = URI(raw)
    if (path.split('/').none { it.isBlank() || it == "." || it == ".." } && u.scheme == "https" && u.rawAuthority == expected.rawAuthority &&
        u.path == route + path && u.normalize().path == u.path && u.rawFragment == null &&
        u.rawQuery?.split('&')?.any { it.startsWith("token=") && it.length > 6 } == true
    ) raw else null
}.getOrNull()

// Speculate only one card past the visible range, and only when a visible
// cover is already ready. The order and identities are the feed's own.
internal fun nextFeedCover(
    ids: List<String>, visible: List<String>, readyIds: Set<String>, firstPhotos: Map<String, String>
): String? {
    if (visible.none { it in readyIds }) return null
    val last = visible.maxOfOrNull(ids::indexOf) ?: return null
    if (last < 0) return null
    return ids.getOrNull(last + 1)?.let(firstPhotos::get)
}
