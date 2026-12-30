package com.pelakauto.nativeapp

import android.content.Context
import android.util.Base64
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Tehran is the only backend. The old frozen Sydney database is not a fallback. */
internal object PelakConfig {
    const val API_ROOT = "https://pelakauto.ir"
    private val lock = Mutex()
    private var key: String? = null
    private var retryAfter=0L
    private var prefs: android.content.SharedPreferences? = null
    fun initialize(context: Context) {
        prefs = context.applicationContext.getSharedPreferences("pelak_tehran_public_runtime", Context.MODE_PRIVATE)
    }
    suspend fun publicKey(): String = lock.withLock {
        val now = System.currentTimeMillis() / 1000L
        listOfNotNull(key, prefs?.getString("anon",null)).firstOrNull { validTehranPublicKey(it,now) }?.let {
            key=it; return@withLock it
        }
        // The current public homepage delivers a short-lived anonymous key in this
        // exact runtime script. We do not execute downloaded JS, parse unrelated
        // content, send credentials, or embed a one-day key in the APK.
        if(android.os.SystemClock.elapsedRealtime()<retryAfter)throw IOException("اتصال به پلاک برقرار نشد؛ دوباره تلاش کنید.")
        val fresh=try {
            runtimePublicKey(PelakHttp.getPublicRuntime(),System.currentTimeMillis()/1000L)
                ?:throw IOException("کلید عمومی اتصال پلاک در دسترس نیست؛ دوباره تلاش کنید.")
        }catch(c:kotlinx.coroutines.CancellationException){throw c}catch(e:Exception){retryAfter=android.os.SystemClock.elapsedRealtime()+8000L;throw e}
        retryAfter=0L
        key=fresh; prefs?.edit()?.putString("anon",fresh)?.apply()
        fresh
    }
}
internal fun validTehranPublicKey(value: String, nowSeconds: Long): Boolean = runCatching {
    if(value.length !in 50..4096 || !value.matches(Regex("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+"))) return@runCatching false
    val parts=value.split('.')
    fun parse(part:String)=JSONObject(String(Base64.decode(part, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING),Charsets.UTF_8))
    val header=parse(parts[0]); val payload=parse(parts[1]); val expires=payload.optLong("exp",0); val issued=payload.optLong("iat",0)
    // Claims are checked only to restrict which PUBLIC credential is accepted;
    // TLS pins the origin and Tehran verifies the JWT signature.
    header.optString("alg")=="HS256" && payload.optString("role")=="anon" &&
        payload.optString("iss")=="pelak-private" && issued in 1..(nowSeconds+300) &&
        expires>nowSeconds+120 && expires-issued in 1..(7*86400L)
}.getOrDefault(false)
internal fun runtimePublicKey(html:String,nowSeconds:Long):String? {
    if(html.length>2_500_000)return null
    val marker="<script id=\"pelak-private-domestic-runtime\">"
    val start=html.indexOf(marker)
    if(start<0 || html.indexOf(marker,start+marker.length)>=0)return null
    val script=html.substring(start+marker.length).substringBefore("</script>")
    if(script.length>8192 || !script.contains("apiRoot:root") || !script.contains("foreign backend"))return null
    val matches=Regex("publishableKey:'([A-Za-z0-9_.-]+)'").findAll(script).toList()
    return matches.singleOrNull()?.groupValues?.get(1)?.takeIf{validTehranPublicKey(it,nowSeconds)}
}
