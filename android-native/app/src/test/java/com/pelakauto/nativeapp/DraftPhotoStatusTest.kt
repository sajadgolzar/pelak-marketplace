package com.pelakauto.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Test

class DraftPhotoStatusTest {
    @Test fun readyBytesAreNotMistakenForRendererFailure(){
        assertEquals("آمادهٔ ارسال",draftPhotoStatus(null,false,"آمادهٔ ارسال",true))
        assertEquals("در حال آماده‌سازی عکس…",draftPhotoStatus(null,false,"در حال آماده‌سازی عکس…",true))
    }
    @Test fun actualPreparationAndUploadErrorsRemainVisible(){
        assertEquals("تصویر نامعتبر",draftPhotoStatus(null,false,"تصویر نامعتبر",true))
        assertEquals("ارسال ناموفق",draftPhotoStatus("ارسال ناموفق",false,"آمادهٔ ارسال",true))
    }
    @Test fun uploadedAndUnknownPreparationAreNotMisreported(){
        assertEquals("بارگذاری‌شده",draftPhotoStatus(null,true,null,true))
        assertEquals("عکس نیاز به بررسی یا جایگزینی دارد",draftPhotoStatus(null,false,null,true))
        assertEquals("آمادهٔ بارگذاری",draftPhotoStatus(null,false,null,false))
    }
}
