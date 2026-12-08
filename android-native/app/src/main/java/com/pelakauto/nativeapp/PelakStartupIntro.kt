package com.pelakauto.nativeapp

import android.app.ActivityManager
import android.animation.ValueAnimator
import android.content.Context
import android.content.res.Configuration
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Color as AColor
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.nativeCanvas
import androidx.core.graphics.PathParser
import kotlinx.coroutines.delay
import java.util.concurrent.atomic.AtomicBoolean

internal const val PELAK_INTRO_MIN_MS = 2500L

/** Only the first activity creation in a process may show the optional intro. */
internal class PelakColdStartGate {
    private val claimed = AtomicBoolean(false)
    fun claim(restored: Boolean, notification: Boolean, animationEnabled: Boolean): Boolean {
        val first = claimed.compareAndSet(false, true)
        return first && !restored && !notification && animationEnabled
    }
}

internal fun pelakIntroMotionAllowed(context: Context): Boolean {
    val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
    if (am?.isLowRamDevice == true) return false
    if (context.resources.configuration.orientation != Configuration.ORIENTATION_PORTRAIT) return false
    return if (Build.VERSION.SDK_INT >= 26) ValueAnimator.areAnimatorsEnabled()
        else android.provider.Settings.Global.getFloat(context.contentResolver,
            android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f
}

internal fun pelakIntroVisible(pending: Boolean, loading: Boolean, minimumElapsed: Boolean, tab: Int,
    notification: Boolean, reauth: Boolean): Boolean =
    pending && (!minimumElapsed || loading) && tab == 0 && !notification && !reauth

/** Decorative only: no media decoder, network request, audio, or navigation dependency. */
@Composable
internal fun PelakStartupIntro(onMinimumElapsed: () -> Unit) {
    val renderer = remember { NostalgicRoad() }
    val motion = remember { Animatable(0f) }
    val interaction = remember { MutableInteractionSource() }
    BackHandler { /* Keep the cold-start scene until the minimum and loading result. */ }
    LaunchedEffect(Unit) { motion.animateTo(1f, tween(PELAK_INTRO_MIN_MS.toInt(), easing = LinearEasing)) }
    LaunchedEffect(Unit) {
        androidx.compose.runtime.withFrameNanos { }
        delay(PELAK_INTRO_MIN_MS)
        onMinimumElapsed()
    }
    Canvas(Modifier.fillMaxSize().clickable(
        interactionSource = interaction, indication = null, onClick = {}
    )) {
        renderer.draw(drawContext.canvas.nativeCanvas, size.width, size.height, motion.value)
    }
}

/** All geometry lives in a 360 x 640 scene; gradients and paths are cached. */
private class NostalgicRoad {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private fun color(s: String) = AColor.parseColor(s)
    private fun path(s: String): Path = requireNotNull(PathParser.createPathFromPathData(s))
    private fun gradient(y1: Float, y2: Float, a: String, b: String) =
        LinearGradient(0f, y1, 0f, y2, color(a), color(b), Shader.TileMode.CLAMP)
    private val sky = gradient(0f, 340f, "#071522", "#766052")
    private val asphalt = gradient(300f, 640f, "#746058", "#15191e")
    private val amberGlow = RadialGradient(57f, 237f, 76f, intArrayOf(0x55ffb45c, 0x00ffb45c), null, Shader.TileMode.CLAMP)
    private val moonGlow = RadialGradient(272f, 100f, 53f, intArrayOf(0x44ffc788, 0x00ffc788), null, Shader.TileMode.CLAMP)
    private val road = path("M174,300 Q184,292 195,300 Q224,350 360,522 L360,640 L0,640 L0,522 Q151,346 174,300 Z")
    private val hill1 = path("M0,235 L36,210 L81,228 L128,181 L167,213 L216,170 L266,210 L301,194 L360,228 L360,340 L0,340 Z")
    private val hill2 = path("M0,262 L44,230 L100,260 L143,232 L185,267 L229,230 L279,259 L331,225 L360,249 L360,340 L0,340 Z")
    private val ground = path("M0,285 Q70,262 175,301 Q247,270 360,291 L360,640 L0,640 Z")
    private val leftEdge = path("M174,300 Q151,346 0,522")
    private val rightEdge = path("M195,300 Q224,350 360,522")
    private val centerLine = path("M184,302 Q191,365 180,640")
    private val houseRoof = path("M0,178 L46,151 L91,180 L91,188 L0,188 Z")
    private val tree = path("M0,0 L-8,20 L-4,20 L-13,37 L-7,37 L-19,57 L19,57 L7,37 L13,37 L4,20 L8,20 Z")
    private val foregroundTree = path("M0,0 L23,0 L22,37 L41,62 L74,82 L70,89 L25,71 L17,48 L13,120 L0,136 Z")
    private val carBody = path("M-28,8 Q-28,-5 -21,-8 L-15,-22 Q0,-27 15,-22 L21,-8 Q28,-5 28,8 L28,15 Q25,20 18,20 L-18,20 Q-25,20 -28,15 Z")
    private val carGlass = path("M-16,-8 L-11,-19 Q0,-22 11,-19 L16,-8 Z")
    private val beam = path("M-23,-12 L-58,-116 L58,-116 L23,-12 Z")
    private val beamGlow = LinearGradient(0f,-10f,0f,-116f,intArrayOf(0x77ffdca1,0x00ffdca1),null,Shader.TileMode.CLAMP)

    // White/red vector reconstruction from the approved wordmark reference.
    // No square icon, Persian caption or slogan. Coordinates use 540 x 220 units.
    private val logoWhite = arrayOf(
        path("M119,39 C180,27 245,11 291,13 C333,12 359,35 399,66 C438,68 486,70 509,83 C516,89 522,95 526,104 C504,82 481,78 449,78 L367,74 L384,69 C352,43 328,27 291,27 C236,24 173,34 119,39 Z"),
        path("M476,84 L501,87 L513,101 L488,99 Z"),
        path("M36,117 L104,117 C130,117 142,133 135,150 C130,168 113,178 87,178 L55,178 C46,178 43,181 39,190 L31,207 L10,207 L26,171 C30,162 40,158 54,158 L89,158 C103,158 111,151 112,145 C114,139 108,137 98,137 L35,137 Z"),
        path("M241,117 L232,137 L179,137 C169,137 165,141 161,151 L227,151 L219,170 L153,170 L148,181 C146,185 150,188 158,188 L222,188 L213,207 L157,207 C138,207 130,200 135,185 L154,139 C160,124 172,117 190,117 Z"),
        path("M249,119 L275,117 L254,179 C252,185 255,188 262,188 L305,188 L296,207 L250,207 C235,207 229,200 234,184 Z"),
        path("M446,117 L467,117 L455,154 L500,117 L532,117 L482,162 L521,207 L494,207 L459,170 L447,207 L428,207 Z")
    )
    private val logoRed = arrayOf(
        path("M28,69 C79,46 137,42 195,46 C248,50 277,69 324,78 C370,88 431,86 461,106 C408,96 370,99 325,92 C270,84 234,68 190,65 C126,59 75,64 28,69 Z"),
        path("M308,207 L365,129 C370,120 376,117 383,119 C389,121 394,128 397,136 L423,197 Q425,207 414,207 L398,207 Q391,207 387,197 L368,157 L335,200 Q331,207 320,207 Z")
    )
    private fun solid(c: Int, alpha: Int = 255) {
        p.shader = null; p.style = Paint.Style.FILL; p.color = c; p.alpha = alpha
    }
    private fun fill(c: AndroidCanvas, path: Path, col: String) {
        solid(color(col)); c.drawPath(path,p)
    }
    private fun stroke(c: AndroidCanvas, path: Path, col: String, width: Float) {
        solid(color(col)); p.style = Paint.Style.STROKE; p.strokeWidth = width
        c.drawPath(path,p); p.style = Paint.Style.FILL
    }
    private fun rect(c: AndroidCanvas,l:Float,t:Float,r:Float,b:Float,col:String) {
        solid(color(col)); c.drawRect(l,t,r,b,p)
    }
    private fun circle(c: AndroidCanvas,x:Float,y:Float,r:Float,col:String) {
        solid(color(col)); c.drawCircle(x,y,r,p)
    }
    fun draw(c: AndroidCanvas,w:Float,h:Float,progress:Float) {
        if(w<=0f || h<=0f) return
        val save=c.save()
        val s=maxOf(w/360f,h/640f)
        c.translate((w-360f*s)/2f,(h-640f*s)/2f); c.scale(s,s)
        solid(AColor.WHITE); p.shader=sky; c.drawRect(0f,0f,360f,640f,p)
        solid(AColor.WHITE); p.shader=moonGlow; c.drawCircle(272f,100f,53f,p)
        circle(c,272f,100f,20f,"#e8c39b")
        fill(c,hill1,"#303a43"); fill(c,hill2,"#222c35"); fill(c,ground,"#172428")
        // Rows of dark conifers, distant village lights and telegraph poles.
        for(i in 0..15) {
            val x=i*25f; val y=258f+((i*17)%19)
            val scale=.45f+((i*13)%7)*.07f
            c.save(); c.translate(x,y); c.scale(scale,scale); fill(c,tree,"#142126"); c.restore()
        }
        for(i in 0..9) circle(c,210f+i*12f,266f+((i*11)%16),.8f,"#b58a54")
        solid(AColor.WHITE); p.shader=asphalt; c.drawPath(road,p)
        stroke(c,leftEdge,"#d1b795",1.3f); stroke(c,rightEdge,"#d1b795",1.3f)
        stroke(c,centerLine,"#967346",2.4f)
        // Old roadside house with warm lantern and a tree framing the scene.
        rect(c,0f,184f,77f,303f,"#554139"); fill(c,houseRoof,"#25262a")
        rect(c,12f,205f,39f,254f,"#241f21")
        rect(c,15f,208f,36f,250f,"#d9904a")
        rect(c,24f,208f,27f,250f,"#574135"); rect(c,15f,226f,36f,229f,"#574135")
        rect(c,46f,216f,70f,219f,"#312c29"); rect(c,64f,216f,67f,231f,"#312c29")
        solid(AColor.WHITE); p.shader=amberGlow; c.drawCircle(57f,237f,76f,p)
        rect(c,60f,230f,70f,243f,"#e6a14e"); rect(c,58f,228f,72f,230f,"#3d3127")
        rect(c,58f,243f,72f,246f,"#3d3127")
        fill(c,foregroundTree,"#201e20")
        for(i in 0..9) {
            circle(c,8f+i*9f,10f+((i*23)%40),12f,"#493026")
        }
        for(i in 0..2) {
            val x=103f+i*24f; val base=321f-i*11f; val top=base-75f+i*12f
            rect(c,x,top,x+2f,base,"#28282a"); rect(c,x-7f,top+4f,x+9f,top+6f,"#28282a")
        }
        val q=((progress-.12f)/.88f).coerceIn(0f,1f)
        val travel=1f-(1f-q)*(1f-q)
        val cy=421f-116f*travel; val cx=184f+3f*travel
        val cs=1.18f-.98f*travel
        c.save(); c.translate(cx,cy); c.scale(cs,cs)
        val flash=(1f-kotlin.math.abs(progress-.16f)/.16f).coerceIn(0f,1f)
        if(flash>0f) {
            solid(AColor.WHITE); p.shader=beamGlow; p.alpha=(flash*160f).toInt()
            c.drawPath(beam,p)
        }
        solid(color("#101419")); c.drawOval(-33f,13f,33f,23f,p)
        fill(c,carBody,"#675346"); fill(c,carGlass,"#17202a")
        rect(c,-26f,3f,26f,6f,"#aa8d73")
        rect(c,-24f,7f,-12f,12f,"#ff442e"); rect(c,12f,7f,24f,12f,"#ff442e")
        rect(c,-6f,12f,6f,16f,"#c4bcb0")
        c.restore()
        // The logo appears IN the road scene as the car recedes, never on a new screen.
        val opacity=((progress-.32f)/.30f).coerceIn(0f,1f)
        if(opacity>0f) {
            c.save(); c.translate(48f,450f); c.scale(264f/540f,264f/540f)
            solid(AColor.WHITE,(opacity*255f).toInt()); logoWhite.forEach { c.drawPath(it,p) }
            solid(color("#f52231"),(opacity*255f).toInt()); logoRed.forEach { c.drawPath(it,p) }
            c.restore()
        }
        c.restoreToCount(save)
    }
}
