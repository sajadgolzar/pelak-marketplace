package com.pelakauto.nativeapp

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

internal class PelakUpdateProvider : FileProvider()

// Private cache only. Never delete user downloads, photos, or account data.
internal object PelakUpdateFiles {
    const val MAX_BYTES = 100L * 1024 * 1024
    private const val RESERVE_BYTES = 100L * 1024 * 1024
    private val lock = Mutex()
    private val filename = Regex("update-([0-9]+)\\.apk")
    private fun directory(context: Context) = File(context.cacheDir, "pelak-updates")

    internal fun trustedUrl(raw: String): String {
        val uri = java.net.URI(raw)
        require(uri.scheme == "https" && uri.host == "pelakauto.ir" && uri.port == -1 &&
            uri.rawUserInfo == null && uri.rawQuery == null && uri.rawFragment == null)
        require(Regex("/downloads/PELAK-Native-v[0-9]+(?:\\.[0-9]+){1,3}-preview\\.apk").matches(uri.rawPath))
        return uri.toASCIIString()
    }

    suspend fun cleanupInstalled(context: Context) = lock.withLock {
        withContext(Dispatchers.IO) {
            directory(context).listFiles()?.forEach { file ->
                val code = filename.matchEntire(file.name)?.groupValues?.get(1)?.toLongOrNull()
                if (file.name.endsWith(".part") || code != null && code <= BuildConfig.VERSION_CODE) file.delete()
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun valid(context: Context, file: File, expectedCode: Int): Boolean = runCatching {
        if (!file.isFile || file.length() !in 1L..MAX_BYTES) return false
        val pm = context.packageManager
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        val candidate = pm.getPackageArchiveInfo(file.absolutePath, flags) ?: return false
        val installed = pm.getPackageInfo(context.packageName, flags)
        fun signers(info: android.content.pm.PackageInfo): Set<String> {
            val certs = if (Build.VERSION.SDK_INT >= 28) info.signingInfo?.apkContentsSigners else info.signatures
            return certs.orEmpty().map { it.toCharsString() }.toSet()
        }
        val original = signers(installed)
        candidate.packageName == context.packageName &&
            PackageInfoCompat.getLongVersionCode(candidate) == expectedCode.toLong() &&
            expectedCode > BuildConfig.VERSION_CODE &&
            original.isNotEmpty() && signers(candidate) == original
    }.getOrDefault(false)

    suspend fun download(context: Context, code: Int, rawUrl: String, onProgress: (Int?) -> Unit): File = lock.withLock {
        withContext(Dispatchers.IO) {
            require(code > BuildConfig.VERSION_CODE)
            val url = trustedUrl(rawUrl)
            val dir = directory(context)
            check(dir.isDirectory || dir.mkdirs()) { "فضای ذخیره‌سازی در دسترس نیست." }
            val apk = File(dir, "update-$code.apk")
            val partial = File(dir, "update-$code.part")
            dir.listFiles()?.filter { it.name.endsWith(".part") || (filename.matches(it.name) && it != apk) }
                ?.forEach { check(it.delete()) { "پاک‌سازی فایل موقت ممکن نشد." } }
            if (valid(context, apk, code)) return@withContext apk
            if (apk.exists()) check(apk.delete()) { "پاک‌سازی فایل ناقص ممکن نشد." }
            val conn = URL(url).openConnection() as HttpURLConnection
            try {
                conn.connectTimeout = 15000
                conn.readTimeout = 20000
                conn.instanceFollowRedirects = false
                conn.useCaches = false
                conn.setRequestProperty("Accept-Encoding", "identity")
                if (conn.responseCode != 200) error("دریافت فایل ناموفق بود.")
                val length = conn.getHeaderField("Content-Length")?.toLongOrNull()
                if (length != null && length !in 1L..MAX_BYTES) error("اندازه فایل به‌روزرسانی معتبر نیست.")
                if (dir.usableSpace < (length ?: MAX_BYTES) + RESERVE_BYTES)
                    error("فضای آزاد گوشی کافی نیست؛ ابتدا کمی فضا خالی کنید.")
                var received = 0L
                var lastProgress = -1
                val buffer = ByteArray(64 * 1024)
                conn.inputStream.use { input ->
                    partial.outputStream().use { output ->
                        while (true) {
                            currentCoroutineContext().ensureActive()
                            val n = input.read(buffer)
                            if (n < 0) break
                            received += n
                            if (received > MAX_BYTES || length != null && received > length) error("اندازه فایل معتبر نیست.")
                            if (dir.usableSpace < RESERVE_BYTES + n) error("فضای آزاد گوشی کافی نیست.")
                            output.write(buffer, 0, n)
                            if (length != null) {
                                val percent = (received * 100 / length).toInt()
                                if (percent != lastProgress) {
                                    lastProgress = percent
                                    withContext(Dispatchers.Main) { onProgress(percent) }
                                }
                            }
                        }
                    }
                }
                check(received > 0 && (length == null || received == length)) { "دانلود کامل نشد." }
                currentCoroutineContext().ensureActive()
                check(partial.renameTo(apk)) { "ذخیره فایل ناموفق بود." }
                if (!valid(context, apk, code)) {
                    apk.delete()
                    error("هویت، نسخه یا امضای فایل معتبر نیست؛ نصب متوقف شد.")
                }
                apk
            } finally {
                conn.disconnect()
                partial.delete()
            }
        }
    }

    // Only the system installer may approve and install the verified APK.
    fun install(context: Context, apk: File): Boolean {
        if (Build.VERSION.SDK_INT >= 26 && !context.packageManager.canRequestPackageInstalls()) {
            context.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + context.packageName)))
            return false
        }
        val uri = FileProvider.getUriForFile(context, context.packageName + ".updates", apk)
        context.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        return true
    }
}
