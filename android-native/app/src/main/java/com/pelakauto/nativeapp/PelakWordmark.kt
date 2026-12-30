package com.pelakauto.nativeapp

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext

/** Extract the approved PELAK lettering from the original 512px artwork.
 * Keep the original white letters and red A; no car silhouette, frame or slogan. */
@Composable
internal fun PelakWordmark(modifier: Modifier = Modifier,darkLetters:Boolean=false) {
    val resources = LocalContext.current.resources
    val wordmark = remember(resources,darkLetters) {
        val source = BitmapFactory.decodeResource(resources, R.mipmap.ic_launcher,
            BitmapFactory.Options().apply { inScaled = false })
        val scaled = if (source.width == 512 && source.height == 512) source
            else Bitmap.createScaledBitmap(source, 512, 512, true)
        // Wordmark bounds verified against the original artwork: car is above y=256.
        val width = 400
        val height = 72
        val pixels = IntArray(width * height)
        scaled.getPixels(pixels, 0, width, 56, 256, width, height)
        for (i in pixels.indices) {
            val pixel = pixels[i]
            val red = (pixel ushr 16) and 255
            val alpha = ((red - 48) * 255 / 132).coerceIn(0, 255)
            val green=(pixel ushr 8) and 255;val blue=pixel and 255
            val letters=if(darkLetters&&kotlin.math.abs(red-green)<35&&kotlin.math.abs(red-blue)<35)0x11243D else pixel and 0x00ffffff
            pixels[i]=(alpha shl 24) or letters
        }
        val result = Bitmap.createBitmap(pixels, width, height, Bitmap.Config.ARGB_8888)
        if (scaled !== source) scaled.recycle()
        source.recycle()
        result.asImageBitmap()
    }
    Image(bitmap = wordmark, contentDescription = "PELAK",
        modifier = modifier, contentScale = ContentScale.Fit)
}
