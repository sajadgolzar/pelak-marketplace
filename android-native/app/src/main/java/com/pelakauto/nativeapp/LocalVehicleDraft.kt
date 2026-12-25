package com.pelakauto.nativeapp

import android.content.Context
import org.json.JSONObject
import java.util.UUID

/** One unfinished new form per owner. No authentication data or published listing is stored here. */
internal data class LocalVehicleDraft(
    val id: String,
    val attempted: Boolean,
    val serverId: String?,
    val fields: Map<String,String>,
    val step: Int
)
internal class LocalVehicleDraftStore(context: Context, private val owner: String) {
    private val prefs=context.getSharedPreferences("pelak_unfinished_vehicle_forms",Context.MODE_PRIVATE)
    private val key="vehicle:"+owner
    fun load(): LocalVehicleDraft? {
        val raw=prefs.getString(key,null) ?: return null
        return runCatching {
            val value=JSONObject(raw)
            val id=UUID.fromString(value.getString("id")).toString()
            val server=value.optString("serverId").takeIf{it.isNotBlank()}
            require(server==null || server==id)
            val fields=value.getJSONObject("fields")
            LocalVehicleDraft(id,value.optBoolean("attempted"),server,
                fields.keys().asSequence().associateWith{fields.getString(it)},value.optInt("step").coerceIn(0,2))
        }.getOrNull()
    }
    fun save(draft: LocalVehicleDraft) {
        require(UUID.fromString(draft.id).toString()==draft.id && (draft.serverId==null || draft.serverId==draft.id))
        val data=JSONObject().put("id",draft.id).put("attempted",draft.attempted)
            .put("serverId",draft.serverId.orEmpty()).put("step",draft.step).put("fields",JSONObject(draft.fields))
        check(prefs.edit().putString(key,data.toString()).commit()){"ذخیره محلی فرم ناموفق بود"}
    }
    fun clear(id:String) {
        if(load()?.id==id)check(prefs.edit().remove(key).commit()){ "پاک کردن پیش‌نویس محلی ناموفق بود" }
    }
}
