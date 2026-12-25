package com.pelakauto.nativeapp

import kotlinx.coroutines.CancellationException
import org.json.JSONObject

internal data class DraftCreation(val id:String,val photos:List<String>,val recovered:Boolean=false)

internal fun parseOwnedDraftCreation(row:JSONObject,owner:String,id:String):DraftCreation {
    require(row.getString("id")==id && row.getString("user_id")==owner && row.getString("listing_status")=="draft") {
        "پیش‌نویس قابل ویرایش نیست؛ آگهی‌های من را بررسی کن."
    }
    val pictures=row.optJSONArray("image_paths")
    val paths=if(pictures==null)emptyList() else (0 until pictures.length()).map(pictures::getString)
    require(paths.size<=8)
    return DraftCreation(id,paths)
}

// Match the web client's stable UUID and owner-scoped read on ambiguous ACK.
// Never retry a failed lookup by creating another id.
internal suspend fun recoverNativeDraft(attempted:Boolean,read:suspend ()->DraftCreation?,
    write:suspend ()->DraftCreation):DraftCreation {
    if(attempted) read()?.let{return it.copy(recovered=true)}
    try { return write() }
    catch(cancel:CancellationException){throw cancel}
    catch(failure:Exception){
        try { read()?.let{return it.copy(recovered=true)} }
        catch(cancel:CancellationException){throw cancel}
        catch(_:Exception){ /* No confirmation; preserve attempt UUID for next retry. */ }
        throw failure
    }
}
