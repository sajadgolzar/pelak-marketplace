package com.pelakauto.nativeapp

import android.content.Context
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.UUID

/** First observed successful launch of this instrumentation; not APK download/install proof. */
internal object PelakLaunchAnalytics {
    suspend fun record(context: Context, api: PelakApi) = withContext(Dispatchers.IO) {
        try {
            val prefs = context.getSharedPreferences("pelak_launch_analytics_v1", Context.MODE_PRIVATE)
            if (prefs.getBoolean("reported", false)) return@withContext
            val visitor = prefs.getString("visitor", null) ?: UUID.randomUUID().toString().also {
                if (!prefs.edit().putString("visitor", it).commit()) return@withContext
            }
            api.recordAndroidLaunch(visitor)
            prefs.edit().putBoolean("reported", true).commit()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Retry on a subsequent launch; analytics never prevents use of the app.
        }
    }
}
