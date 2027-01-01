import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import crypto from 'node:crypto';

const raw=fs.readFileSync(new URL('../pelak-analytics.js',import.meta.url),'utf8');
const split=raw.indexOf('/* Progressive analytics report UI');
assert.ok(split>0);
const src=raw.slice(0,split);
function fixture({covered=false,foreign=false,hidden=false,role=null,uid=null,kind='vehicle'}={}){
 let time=0,serial=0,obscured=covered,callback,active=false,connected=true;
 const events=[],timers=new Map();
 const node={get isConnected(){return connected},closest:()=>null,getBoundingClientRect:()=>({left:0,right:300,top:0,bottom:200,width:300,height:200}),contains:x=>x===node};
 const doc={visibilityState:hidden?'hidden':'visible',elementFromPoint:()=>obscured?{}:node,addEventListener(){}};
 const db={supabaseUrl:foreign?'https://foreign.invalid':'https://pelakauto.ir',auth:{getSession:async()=>({data:{session:uid?{user:{id:uid}}:null}}),onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}}},rpc:async(name,payload)=>{if(name==='pelak_my_admin_role')return {data:role,error:null};events.push({name,payload});return {data:{accepted:1},error:null}}};
 const window={addEventListener(){}};
 class IO{constructor(cb){callback=cb}observe(){active=true}unobserve(){active=false}}
 window.IntersectionObserver=IO;
 const context={URL,window,document:doc,db,crypto,localStorage:{getItem:()=>null,setItem(){}},location:{origin:'https://pelakauto.ir',hostname:'pelakauto.ir'},navigator:{userAgent:'',platform:'',maxTouchPoints:0},matchMedia:()=>({matches:false}),IntersectionObserver:IO,innerWidth:390,innerHeight:844,console,clearTimeout:id=>timers.delete(id),setTimeout:(cb,ms)=>{timers.set(++serial,{at:time+ms,cb});return serial;}};
 vm.runInNewContext(src,context);
 const row={id:'00000000-0000-0000-0000-000000001001',listing_status:'published'};
 window.PelakMetricsV3.observe(node,row,kind);
 const intersect=(ratio=1)=>{if(active)callback([{target:node,isIntersecting:ratio>0,intersectionRatio:ratio}]);};
 async function advance(ms){const target=time+ms;while(true){const item=[...timers].filter(([,v])=>v.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];if(!item)break;const [id,task]=item;timers.delete(id);time=task.at;task.cb();for(let i=0;i<12;i++)await Promise.resolve();}time=target;}
 const count=()=>events.filter(e=>e.name==='pelak_metrics_v3_record_batch').length;
 return {intersect,advance,count,events,uncover:()=>{obscured=false},disconnect:()=>{connected=false},node,window};
}
test('genuine visible card sends a single impression',async()=>{const f=fixture();f.intersect();await f.advance(10000);assert.equal(f.count(),1);assert.equal(f.events[0].payload.p_events[0].event,'impression');assert.equal(f.events[0].payload.p_events[0].kind,'vehicle');f.intersect();await f.advance(10000);assert.equal(f.count(),1)});
test('temporary overlay no longer loses impression without intersection threshold change',async()=>{const f=fixture({covered:true});f.intersect();await f.advance(1200);assert.equal(f.count(),0);f.uncover();await f.advance(1500);assert.equal(f.count(),0);await f.advance(5000);assert.equal(f.count(),1)});
test('permanently covered card never records and bounded retries stop',async()=>{const f=fixture({covered:true});f.intersect();await f.advance(30000);assert.equal(f.count(),0);f.uncover();await f.advance(30000);assert.equal(f.count(),0)});
test('hidden tab and offscreen card never register',async()=>{for(const [opts,ratio] of [[{hidden:true},1],[{},.2]]){const f=fixture(opts);f.intersect(ratio);await f.advance(30000);assert.equal(f.count(),0)}});
test('visibility retry is canceled when card exits or disconnects',async()=>{for(const action of [f=>f.intersect(0),f=>f.disconnect()]){const f=fixture({covered:true});f.intersect();await f.advance(1200);action(f);f.uncover();await f.advance(30000);assert.equal(f.count(),0)}});
test('foreign client remains blocked and administrator remains excluded',async()=>{for(const opts of [{foreign:true},{uid:'00000000-0000-0000-0000-000000000003',role:'super_admin'}]){const f=fixture(opts);f.intersect();await f.advance(30000);assert.equal(f.count(),0)}});
test('ordinary signed-in user still records valid card impression',async()=>{const f=fixture({uid:'00000000-0000-0000-0000-000000000003'});f.intersect();await f.advance(10000);assert.equal(f.count(),1)});
