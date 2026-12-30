package com.pelakauto.nativeapp

import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.Call
import okhttp3.Callback
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import java.io.IOException
import java.util.concurrent.TimeUnit

internal data class PelakHttpReply(val code:Int,val body:String)
internal object PelakHttp {
    val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(6,TimeUnit.SECONDS).readTimeout(10,TimeUnit.SECONDS)
        .writeTimeout(15,TimeUnit.SECONDS).callTimeout(18,TimeUnit.SECONDS)
        .retryOnConnectionFailure(false).followRedirects(false).followSslRedirects(false).build()
    suspend fun getPublicRuntime():String {
        val request=Request.Builder().url(PelakConfig.API_ROOT+"/").header("Cache-Control","no-cache").get().build()
        val reply=client.newCall(request).boundedReply(2_500_000)
        check(reply.code==200){"Public runtime unavailable"}
        return reply.body
    }
}
/** Cancel the real socket when a Compose page disappears or a gallery request goes stale. */
internal suspend fun Call.boundedReply(maxBytes:Int=4*1024*1024):PelakHttpReply = suspendCancellableCoroutine { continuation ->
    continuation.invokeOnCancellation { cancel() }
    enqueue(object:Callback {
        override fun onFailure(call:Call,e:IOException) { if(continuation.isActive)continuation.resumeWith(Result.failure(e)) }
        override fun onResponse(call:Call,response:Response) {
            val result=runCatching {
                response.use { r ->
                    val body=r.body
                    if(body!=null && body.contentLength()>maxBytes)throw IOException("Response too large")
                    val bytes=java.io.ByteArrayOutputStream()
                    body?.byteStream()?.use { input ->
                        val buf=ByteArray(8192)
                        while(true){
                            val n=input.read(buf); if(n<0)break
                            if(bytes.size()+n>maxBytes)throw IOException("Response too large")
                            bytes.write(buf,0,n)
                        }
                    }
                    PelakHttpReply(r.code,bytes.toString("UTF-8"))
                }
            }
            if(continuation.isActive)continuation.resumeWith(result)
        }
    })
}
