package com.pelakauto.nativeapp
import org.junit.Assert.*
import org.junit.Test
import kotlinx.coroutines.*
import okhttp3.*
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Timeout
import java.io.IOException
class PelakHttpCancellationTest {
    private class FixtureCall:Call {
        val started=CompletableDeferred<Unit>()
        var callback:Callback?=null
        private var stopped=false
        override fun request()=Request.Builder().url("https://pelakauto.ir/").build()
        override fun execute():Response=error("fixture never uses network")
        override fun enqueue(responseCallback:Callback){callback=responseCallback;started.complete(Unit)}
        override fun cancel(){stopped=true}
        override fun isCanceled()=stopped
        override fun isExecuted()=callback!=null
        override fun timeout()=Timeout.NONE
        override fun clone():Call=FixtureCall()
        fun respond(body:String){callback!!.onResponse(this,Response.Builder().request(request()).protocol(Protocol.HTTP_1_1).code(200).message("OK").body(body.toResponseBody()).build())}
    }
    @Test fun cancellingVisiblePhotoCancelsRealCallContract()=runBlocking {
        val call=FixtureCall()
        val task=async(start=CoroutineStart.UNDISPATCHED){call.boundedReply()}
        call.started.await();task.cancelAndJoin();assertTrue(call.isCanceled())
    }
    @Test fun boundedBodyRejectsOversizeAndAcceptsSmallResponse()=runBlocking {
        supervisorScope {
            val good=FixtureCall();val first=async(start=CoroutineStart.UNDISPATCHED){good.boundedReply(16)}
            good.respond("abc");assertEquals(PelakHttpReply(200,"abc"),first.await())
            val bad=FixtureCall();val second=async(start=CoroutineStart.UNDISPATCHED){bad.boundedReply(16)}
            bad.respond("a".repeat(17));assertTrue(runCatching{second.await()}.exceptionOrNull() is IOException)
        }
        Unit
    }
}
