package com.pelakauto.nativeapp

import android.view.View
import android.view.ViewTreeObserver
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalView
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

// Source-only QA seam. App has no provider for this CompositionLocal and there
// is no HTTP transport here. Only tests may install an in-memory batch receiver.
// Enabling live native analytics requires separate authorized native ingress,
// identity, role, ownership and expiry proof; do not reuse legacy counters.
internal const val NATIVE_METRICS_V3_RPC = "/rest/v1/rpc/pelak_metrics_v3_record_batch"
internal const val NATIVE_METRICS_V3_DWELL_MS = 850L
private val metricsUuid=Regex("[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}")
internal data class NativeV3Candidate(val kind:String,val id:String,val publicCurrent:Boolean,val ownerId:String?,val ownerKnown:Boolean) {
    fun eligible(actor:String?):Boolean = publicCurrent && metricsUuid.matches(id) &&
        kind in setOf("vehicle","category","storefront") &&
        (actor==null || (ownerKnown && ownerId!=null && metricsUuid.matches(ownerId) && ownerId!=actor))
    val key get()=kind+":"+id.lowercase(Locale.ROOT)
}
internal fun nativeV3Vehicle(car:Car)=NativeV3Candidate("vehicle",car.id,car.listingStatus=="published",car.userId,true)
internal fun nativeV3Category(ad:NativeMarketAd)=NativeV3Candidate("category",ad.id,true,null,false)
internal fun nativeV3VisibleFraction(offset:Int,size:Int,viewportStart:Int,viewportEnd:Int):Double {
    if(size<=0 || viewportEnd<=viewportStart)return 0.0
    val overlap=(minOf(offset.toLong()+size,viewportEnd.toLong())-maxOf(offset.toLong(),viewportStart.toLong())).coerceAtLeast(0L)
    return overlap.toDouble()/size
}
private fun tehranMetricsDay():String=SimpleDateFormat("yyyy-MM-dd",Locale.US).apply{
    timeZone=TimeZone.getTimeZone("Asia/Tehran")
}.format(Date())

internal class NativeV3QaProbe(
    private val visitor:String,
    private val actor:String?,
    private val knownNonAdmin:Boolean,
    internal val foregroundOverride:(()->Boolean)?=null,
    private val day:()->String=::tehranMetricsDay,
    private val mockReceiver:(String,Map<String,Any>)->Unit
) {
    private var currentDay:String?=null
    private val sent=mutableSetOf<String>()
    fun permits(actualActor:String?)=knownNonAdmin && actor==actualActor && metricsUuid.matches(visitor) &&
        (actor==null || metricsUuid.matches(actor))
    fun accepts(candidate:NativeV3Candidate,actualActor:String?)=permits(actualActor)&&candidate.eligible(actualActor)
    // This is a mocked contract emission, never a call to PelakApi or HTTP.
    fun event(candidate:NativeV3Candidate,actualActor:String?,event:String) {
        if(event !in setOf("impression","detail")||!accepts(candidate,actualActor))return
        val today=day()
        if(today!=currentDay){sent.clear();currentDay=today}
        val key=candidate.key+":"+event
        if(sent.size>=4096||!sent.add(key))return
        mockReceiver(NATIVE_METRICS_V3_RPC,mapOf("p_visitor" to visitor,"p_source" to "android",
            "p_events" to listOf(mapOf("kind" to candidate.kind,"listing_id" to candidate.id,"event" to event))))
    }
}
internal val LocalNativeV3QaProbe=staticCompositionLocalOf<NativeV3QaProbe?>{null}

@Composable
internal fun NativeV3VisibleItems(state:LazyListState,candidates:Map<String,NativeV3Candidate>,actor:String?,allowed:Boolean){
    val probe=LocalNativeV3QaProbe.current ?: return
    if(!allowed || !probe.permits(actor))return
    val view=LocalView.current
    var focused by remember(view){mutableStateOf(view.hasWindowFocus()&&view.isShown&&view.windowVisibility==View.VISIBLE)}
    DisposableEffect(view){
        val tree=view.viewTreeObserver
        val listener=ViewTreeObserver.OnWindowFocusChangeListener { windowFocus ->
            focused=windowFocus&&view.isShown&&view.windowVisibility==View.VISIBLE
        }
        tree.addOnWindowFocusChangeListener(listener)
        onDispose {if(tree.isAlive)tree.removeOnWindowFocusChangeListener(listener)}
    }
    val foreground=probe.foregroundOverride?.invoke()?:focused
    val latest by rememberUpdatedState(candidates)
    LaunchedEffect(state,probe,actor,foreground){
        if(!foreground)return@LaunchedEffect
        coroutineScope {
            val jobs=mutableMapOf<String,Pair<NativeV3Candidate,Job>>()
            fun visible():Map<String,NativeV3Candidate> {
                val layout=state.layoutInfo
                return layout.visibleItemsInfo.mapNotNull{item->
                    val key=item.key as? String ?: return@mapNotNull null
                    val c=latest[key] ?:return@mapNotNull null
                    if(!probe.accepts(c,actor) ||
                        nativeV3VisibleFraction(item.offset,item.size,layout.viewportStartOffset,layout.viewportEndOffset)<.5) return@mapNotNull null
                    key to c
                }.take(240).toMap()
            }
            snapshotFlow{visible()}.collect{now->
                jobs.keys.filter{now[it]!=jobs[it]?.first}.toList().forEach{jobs.remove(it)?.second?.cancel()}
                now.forEach{(key,c)->
                    if(key !in jobs)jobs[key]=c to launch{
                        delay(NATIVE_METRICS_V3_DWELL_MS)
                        // Recheck visibility and the same entity when the continuous
                        // dwell ends. A removed/replaced Lazy item cannot count.
                        if(visible()[key]==c)probe.event(c,actor,"impression")
                    }
                }
            }
        }
    }
}
