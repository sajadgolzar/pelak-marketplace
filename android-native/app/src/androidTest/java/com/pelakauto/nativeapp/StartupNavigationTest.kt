package com.pelakauto.nativeapp

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test

class StartupNavigationTest {
    @get:Rule val compose = createEmptyComposeRule()

    @Test fun offlineLaunchAndNavigationDoNotWaitForFeed() {
        val context=ApplicationProvider.getApplicationContext<Context>()
        val connectivity=context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        // The host switches off the emulator's radios before launching the app.
        fun online()=connectivity.activeNetwork?.let {
            connectivity.getNetworkCapabilities(it)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        }==true
        // This bounded wait is only for emulator radio shutdown, before launching the app.
        repeat(20) { if(online()) Thread.sleep(250) }
        assertFalse("Startup fixture must not use live services",online())
        ActivityScenario.launch(MainActivity::class.java).use {
            compose.onNodeWithTag("main-nav-listings").assertIsDisplayed().assertIsSelected()
            compose.onNodeWithTag("native-market-catalogue").assertExists()
            compose.onNodeWithTag("main-nav-discover").assertIsDisplayed().performClick()
            compose.onNodeWithTag("market-discover-hub").assertIsDisplayed()
            compose.onNodeWithTag("main-nav-listings").performClick()
            compose.onNodeWithTag("native-market-catalogue").assertExists()
            compose.onNodeWithTag("main-nav-listings").assertIsSelected()
        }
    }
}
