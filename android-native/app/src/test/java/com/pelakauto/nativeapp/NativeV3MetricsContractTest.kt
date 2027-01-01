package com.pelakauto.nativeapp

import org.junit.Assert.*
import org.junit.Test

class NativeV3MetricsContractTest {
    private val visitor="10000000-0000-4000-8000-000000000001"
    private val owner="10000000-0000-4000-8000-000000000002"
    private val other="10000000-0000-4000-8000-000000000003"
    private val vehicle=NativeV3Candidate("vehicle","10000000-0000-4000-8000-000000000004",true,owner,true)
    @Test fun viewportFractionIsBoundedAndHalfInclusive(){
        assertEquals(.5,nativeV3VisibleFraction(-50,100,0,100),0.0)
        assertEquals(.49,nativeV3VisibleFraction(-51,100,0,100),0.0)
        assertEquals(.5,nativeV3VisibleFraction(50,100,0,100),0.0)
        assertEquals(0.0,nativeV3VisibleFraction(100,100,0,100),0.0)
        assertEquals(1.0,nativeV3VisibleFraction(20,10,0,100),0.0)
        assertEquals(0.0,nativeV3VisibleFraction(20,0,0,100),0.0)
        assertEquals(850L,NATIVE_METRICS_V3_DWELL_MS)
    }
    @Test fun ownerAdminUnresolvedAndForeignAccountCannotEmit(){
        val requests=mutableListOf<Map<String,Any>>()
        fun probe(actor:String?,known:Boolean)=NativeV3QaProbe(visitor,actor,known){_,p->requests+=p}
        probe(owner,true).event(vehicle,owner,"impression")
        probe(other,false).event(vehicle,other,"impression")
        probe(other,true).event(vehicle,owner,"impression")
        probe(other,true).event(vehicle.copy(publicCurrent=false),other,"impression")
        probe(other,true).event(vehicle.copy(id="invalid"),other,"impression")
        probe(other,true).event(vehicle.copy(kind="category",ownerId=null,ownerKnown=false),other,"impression")
        assertTrue(requests.isEmpty())
        probe(null,true).event(vehicle.copy(kind="category",ownerId=null,ownerKnown=false),null,"impression")
        assertEquals(1,requests.size)
    }
    @Test fun exactRpcShapeAndUniqueDailyDwellAndDetailSeparate(){
        var day="2027-01-01"
        val requests=mutableListOf<Map<String,Any>>()
        val probe=NativeV3QaProbe(visitor,other,true,day={day}){path,payload->
            assertEquals("/rest/v1/rpc/pelak_metrics_v3_record_batch",path)
            requests+=payload
        }
        repeat(3){probe.event(vehicle,other,"impression")}
        repeat(3){probe.event(vehicle,other,"detail")}
        assertEquals(2,requests.size)
        assertEquals(mapOf("p_visitor" to visitor,"p_source" to "android",
            "p_events" to listOf(mapOf("kind" to "vehicle","listing_id" to vehicle.id,"event" to "impression"))),requests[0])
        day="2027-01-02";probe.event(vehicle,other,"impression")
        assertEquals(3,requests.size)
    }
}
