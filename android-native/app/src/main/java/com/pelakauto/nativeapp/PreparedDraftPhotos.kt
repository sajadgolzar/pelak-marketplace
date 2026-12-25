package com.pelakauto.nativeapp

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.security.MessageDigest

/** Private, bounded, evictable compressed-photo cache. Never starts a server transfer. */
internal class PreparedDraftPhotos(context: Context, owner:String, draft:String,
    private val prepare:suspend (DraftPhoto)->ByteArray = { photo ->
        preparePhotoBounded(context.contentResolver,requireNotNull(photo.uri),photo.rotation,512*1024)
    }) {
    private val root=File(context.cacheDir,"pelak-local-photo-prep/"+digest(owner+":"+draft))
    private val serial=Mutex()
    private fun file(p:DraftPhoto)=File(root,digest(p.id+"|"+p.uri.toString()+"|"+p.rotation)+".jpg")
    suspend fun bytes(photo:DraftPhoto):ByteArray = serial.withLock {
        withContext(Dispatchers.IO) {
            require(photo.uri!=null)
            val target=file(photo)
            if(target.isFile && target.length() in 3..(6*1024*1024)) {
                target.readBytes().takeIf(::jpegBytesValid)?.let{return@withContext it}
            }
            val result=prepare(photo)
            require(jpegBytesValid(result)){"آماده‌سازی عکس ناموفق"}
            // Cache only small prepared results; 8 selected images consume <=4MiB.
            if(result.size<=512*1024) runCatching {
                root.mkdirs()
                val tmp=File(root,target.name+".tmp")
                tmp.writeBytes(result)
                if(!tmp.renameTo(target))tmp.delete()
            }
            result
        }
    }
    suspend fun prune(photos:List<DraftPhoto>)=serial.withLock {
        withContext(Dispatchers.IO) {
            val keep=photos.filter{it.uri!=null && it.path==null}.map{file(it).name}.toSet()
            root.listFiles()?.forEach{if(it.name !in keep)it.delete()}
            Unit
        }
    }
    companion object {
        private fun digest(raw:String)=MessageDigest.getInstance("SHA-256").digest(raw.toByteArray()).joinToString(""){"%02x".format(it)}
    }
}
internal fun jpegBytesValid(bytes:ByteArray):Boolean =
    bytes.size in 3..(6*1024*1024) && bytes[0]==0xff.toByte() && bytes[1]==0xd8.toByte() && bytes[2]==0xff.toByte()
