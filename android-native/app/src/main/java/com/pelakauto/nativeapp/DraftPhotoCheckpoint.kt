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

    fun save(draft: String, photos: List<DraftPhoto>, lastAttached: List<String>, uncertainAttachments: List<List<String>> = emptyList()) {
        require(photos.size <= 8 && lastAttached.size <= 8)
        val items = JSONArray()
        photos.forEach { photo ->
            items.put(JSONObject().put("id", photo.id).put("uri", photo.uri?.toString().orEmpty())
                .put("path", photo.path.orEmpty()).put("rotation", photo.rotation))
        }
        require(uncertainAttachments.size <= 3 && uncertainAttachments.all { it.size <= 8 })
        val uncertain = JSONArray()
        uncertainAttachments.forEach { uncertain.put(JSONArray(it)) }
        val json = JSONObject().put("photos", items).put("attached", JSONArray(lastAttached)).put("uncertain", uncertain)
        check(prefs.edit().putString(key(draft), json.toString()).commit()) { "ذخیره محلی صف عکس ناموفق بود" }
    }

    fun hasCheckpoint(draft: String): Boolean = prefs.contains(key(draft))

    // Only the local unfinished form uses this method. Before a server attach/update,
    // the owner-read paths are checked again against the stored baseline.
    fun restoreLocal(draft: String): List<DraftPhoto>? {
        val raw = prefs.getString(key(draft), null) ?: return null
        val base = runCatching {
            val a=JSONObject(raw).getJSONArray("attached")
            require(a.length()<=8)
            (0 until a.length()).map(a::getString)
        }.getOrNull() ?: return null
        return restore(draft,base)
    }

    fun saveSelection(draft:String,photos:List<DraftPhoto>,initialAttached:List<String>) {
        val raw=prefs.getString(key(draft),null)
        val state=raw?.let{JSONObject(it)}
        val base=state?.getJSONArray("attached")
        val uncertain=state?.optJSONArray("uncertain")
        val attached=base?.let{(0 until it.length()).map(it::getString)} ?: initialAttached
        val attempts=uncertain?.let { a -> (0 until a.length()).map { i ->
            val arr=a.getJSONArray(i);(0 until arr.length()).map(arr::getString)
        }} ?: emptyList()
        save(draft,photos,attached,attempts)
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
            val uncertain = json.optJSONArray("uncertain") ?: JSONArray()
            require(uncertain.length() <= 3)
            val candidates = (0 until uncertain.length()).map { index ->
                val attempt = uncertain.getJSONArray(index)
                require(attempt.length() <= 8)
                (0 until attempt.length()).map { attempt.getString(it) }
            }
            if (serverPaths == base || serverPaths == intended || serverPaths in candidates) photos else null
        }.getOrNull()
    }

    fun clear(draft: String) {
        prefs.edit().remove(key(draft)).commit()
    }
}
