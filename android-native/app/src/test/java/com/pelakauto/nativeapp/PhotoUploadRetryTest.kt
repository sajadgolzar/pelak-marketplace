package com.pelakauto.nativeapp

import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class PhotoUploadRetryTest {
    @Test fun onlyExplicitTransientGetsBoundedRetries() = runBlocking {
        var posts=0;var reads=0
        assertTrue(ensureUploadedPhoto({posts++;PelakHttpReply(if(posts==1)500 else 200,"")},{reads++;false},{}))
        assertEquals(2,posts);assertEquals(1,reads)
        posts=0;reads=0
        assertFalse(ensureUploadedPhoto({posts++;PelakHttpReply(503,"")},{reads++;false},{}))
        assertEquals(3,posts);assertEquals(4,reads)
    }
    @Test fun duplicateAndConnectionAmbiguityReconcileNeverRepost() = runBlocking {
        var posts=0;var reads=0
        assertTrue(ensureUploadedPhoto({posts++;PelakHttpReply(409,"")},{++reads==2},{}))
        assertEquals(1,posts);assertEquals(2,reads)
        posts=0;reads=0
        assertFalse(ensureUploadedPhoto({posts++;throw IOException("network")},{reads++;false},{}))
        assertEquals(1,posts);assertEquals(2,reads)
    }
    @Test fun permissionFailureAndCancellationDoNotRetry() = runBlocking {
        var posts=0;var reads=0
        for(code in listOf(401,403,413,400,404,429,501)) {
            val failure=runCatching { ensureUploadedPhoto({posts++;PelakHttpReply(code,"")},{reads++;false},{}) }.exceptionOrNull()
            assertEquals(code,(failure as PelakHttpException).status)
        }
        assertEquals(7,posts);assertEquals(0,reads)
        val before=posts
        val cancel=runCatching { ensureUploadedPhoto({posts++;PelakHttpReply(500,"")},{false},{throw CancellationException()}) }.exceptionOrNull()
        assertTrue(cancel is CancellationException);assertEquals(before+1,posts)
    }
}
