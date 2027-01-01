package com.pelakauto.nativeapp

import java.net.URI

// Map a signed response to the exact requested image on the existing Storage
// host before making it available through the anonymous cache.
internal fun trustedSignedStorageUrl(root:String,bucket:String,path:String,signed:String):String? = runCatching {
    if(bucket !in setOf("car-images","pelak-category-photos","pelak-storefront-avatars","support-images"))return@runCatching null
    if(path.isBlank() || path.split('/').any{it.isBlank()||it=="."||it==".."} || path.contains('\\'))return@runCatching null
    val expected=URI(root)
    val raw=when {
        signed.startsWith("/object/sign/") || signed.startsWith("/render/image/sign/") -> root+"/storage/v1"+signed
        signed.startsWith("/storage/v1/") -> root+signed
        else -> signed
    }
    val url=URI(raw)
    val allowed=setOf("/storage/v1/object/sign/$bucket/$path","/storage/v1/render/image/sign/$bucket/$path")
    raw.takeIf { url.scheme=="https" && url.rawAuthority==expected.rawAuthority && url.userInfo==null &&
        url.path in allowed && url.normalize().path==url.path && url.rawFragment==null &&
        url.rawQuery?.split('&')?.any{it.startsWith("token=")&&it.length>6}==true }
}.getOrNull()
internal fun publicBatchPhotoUrl(root:String,path:String,signed:String):String? =
    trustedSignedStorageUrl(root,"car-images",path,signed)

internal fun publicListingPhotoRelay(id:String,category:Boolean,index:Int,thumbnail:Boolean, galleryPreviewWidth:Int?=null):String? {
    if(!marketUuid.matches(id)||index !in 0..7)return null
    return PelakConfig.API_ROOT+(if(category)"/market/ad/" else "/ads/")+id+"/cover?relay=1"+
        (if(index>0)"&photo="+(index+1) else "")+(if(thumbnail)"&preview=400&card=1" else if(galleryPreviewWidth==640)"&preview=640&card=1" else "")
}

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
