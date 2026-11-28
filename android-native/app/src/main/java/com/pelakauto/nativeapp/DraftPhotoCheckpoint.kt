package com.pelakauto.nativeapp

import android.content.Context
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject

/** Local checkpoint, scoped to an authenticated owner and an existing server draft.
 * No token or image content is stored here. The picker retains URI read permissions where supported. */
internal class DraftPhotoCheckpoint(context: Context, private val owner: String) {
    private val prefs = context.getSharedPreferences("pelak_draft_photo_checkpoints", Context.MODE_PRIVATE)
    private fun key(draft: String) = "$owner:$draft"

    fun save(draft: String, photos: List<DraftPhoto>, lastAttached: List<String>) {
        require(photos.size <= 8 && lastAttached.size <= 8)
        val items = JSONArray()
        photos.forEach { photo ->
            items.put(JSONObject().put("id", photo.id).put("uri", photo.uri?.toString().orEmpty())
                .put("path", photo.path.orEmpty()).put("rotation", photo.rotation))
        }
        val json = JSONObject().put("photos", items).put("attached", JSONArray(lastAttached))
        check(prefs.edit().putString(key(draft), json.toString()).commit()) { "ذخیره محلی صف عکس ناموفق بود" }
    }

    fun restore(draft: String, serverPaths: List<String>): List<DraftPhoto>? {
        val raw = prefs.getString(key(draft), null) ?: return null
        return runCatching {
            val json = JSONObject(raw)
            val array = json.getJSONArray("photos")
            val attached = json.getJSONArray("attached")
            require(array.length() <= 8 && attached.length() <= 8)
            val base = (0 until attached.length()).map { attached.getString(it) }
            val photos = (0 until array.length()).map { index ->
                val item = array.getJSONObject(index)
                DraftPhoto(item.getString("id"),
                    item.getString("uri").takeIf { it.isNotBlank() }?.let(Uri::parse),
                    item.getString("path").takeIf { it.isNotBlank() }, item.getInt("rotation"))
            }
            val intended = photos.mapNotNull { it.path }
            // Do not overwrite a draft changed on another device. Also recognize a lost PATCH response.
            if (serverPaths == base || serverPaths == intended) photos else null
        }.getOrNull()
    }

    fun clear(draft: String) {
        prefs.edit().remove(key(draft)).commit()
    }
}
