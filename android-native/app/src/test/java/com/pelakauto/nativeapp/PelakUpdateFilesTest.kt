package com.pelakauto.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PelakUpdateFilesTest {
    @Test fun versionedOfficialDownloadIsAllowed() {
        val url = "https://pelakauto.ir/downloads/PELAK-Native-v0.4.23-preview.apk"
        assertEquals(url, PelakUpdateFiles.trustedUrl(url))
    }

    @Test fun arbitraryAndMutableDownloadsAreRejected() {
        val invalid = listOf(
            "http://pelakauto.ir/downloads/PELAK-Native-v0.4.23-preview.apk",
            "https://pelakauto.ir.evil.invalid/downloads/PELAK-Native-v0.4.23-preview.apk",
            "https://pelakauto.ir/downloads/PELAK-Android-Latest.apk",
            "https://pelakauto.ir:8443/downloads/PELAK-Native-v0.4.23-preview.apk",
            "https://other.invalid@pelakauto.ir/downloads/PELAK-Native-v0.4.23-preview.apk",
            "https://pelakauto.ir/downloads/PELAK-Native-v0.4.23-preview.apk?redirect=x",
            "https://pelakauto.ir/downloads/../PELAK-Native-v0.4.23-preview.apk",
            "https://pelakauto.ir/downloads/PELAK-Native-v0.4.23-preview.apk#other"
        )
        invalid.forEach { assertTrue(it, runCatching { PelakUpdateFiles.trustedUrl(it) }.isFailure) }
    }
}
