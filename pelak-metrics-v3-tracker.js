/* Progressive enhancement: no third-party calls; legacy analytics stays independent. */
(function(){
'use strict';
if(window.PelakMetricsV3?.observe&&!window.PelakMetricsV3._queued)return;
const warmQueue=window.PelakMetricsV3?._queued||[];
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, KINDS=new Set(['vehicle','category','storefront','showroom']);
const slugOk=s=>/^[a-z0-9][a-z0-9-]{0,127}$/i.test(String(s||''));
const valid=(r,k)=>k==='showroom'?slugOk(r?.slug):UUID.test(String(r?.id||''));
const publicStatus=(r,k)=>!r?.listing_status||r.listing_status==='published'||(k!=='vehicle'&&r.listing_status==='approved');
let attached=null,authState={uid:null,generation:0,subscription:null,known:false};
const api=()=>attached||(typeof db!=='undefined'?db:null);
// Analytics only uses the same-origin, locally fenced REST endpoint. Never
// send real impressions or private reports to a foreign/standby SDK client.
function canUseClient(c){
 if(typeof c?.rpc!=='function')return false;
 const base=c.supabaseUrl;
 if(base===undefined)return ['localhost','127.0.0.1','[::1]'].includes(location.hostname); // isolated fixture mocks only
 if(typeof base!=='string')return false;
 try{const u=new URL(base);return u.origin===location.origin&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password;}catch{return false;}
}
let visitor;try{visitor=localStorage.getItem('pelak_listing_viewer_v2');if(!UUID.test(visitor||'')){visitor=crypto.randomUUID();localStorage.setItem('pelak_listing_viewer_v2',visitor);}}catch{try{visitor=crypto.randomUUID();}catch{}}
function attachClient(c){if(!c||attached===c)return;authState.subscription?.unsubscribe?.();const prior=attached;attached=c;authState={uid:null,generation:authState.generation+1,subscription:null,known:false};if(prior){pending.clear();seen.clear();}roleUid=null;rolePromise=null;
 if(!canUseClient(c)){pending.clear();seen.clear();return;}
 try{const sub=c.auth.onAuthStateChange?.((_,session)=>{const uid=session?.user?.id||null;if(authState.known&&uid===authState.uid)return;const changed=uid!==authState.uid;authState.known=true;authState.uid=uid;if(changed){authState.generation++;pending.clear();seen.clear();roleUid=null;rolePromise=null;for(const n of watched.keys()){clearDwell(n);observer?.unobserve(n);if(document.visibilityState==='visible')observer?.observe(n);}}});authState.subscription=sub?.data?.subscription||null;}catch{}
}
const source=()=>/PelakNative|; wv\)/i.test(navigator.userAgent)?'android':navigator.standalone===true||matchMedia('(display-mode: standalone)').matches?(/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'ios_pwa':'other_pwa'):location.hostname.endsWith('.com')?'web_com':'web_ir';
let dayFmt=null;const day=()=>{dayFmt??=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran'});return dayFmt.format(new Date());};
let seenDay=null,seen=new Set(),pending=new Map(),timer,busy=false,unavailable=false,roleUid=null,rolePromise=null,failures=0,rateLimitUntil=0;
function resetSeen(){const current=day();if(current!==seenDay){seenDay=current;seen.clear();pending.clear();}}
function schedule(ms=1800){if(!timer&&!unavailable)timer=setTimeout(()=>{timer=null;void flush();},Math.max(ms,rateLimitUntil-Date.now()));}
function enqueue(row,kind,event){
 const configured=api();if(configured&&!canUseClient(configured))return;
 if(!visitor||unavailable||!valid(row,kind)||!KINDS.has(kind)||document.visibilityState==='hidden')return;
 if(!publicStatus(row,kind)||row.expires_at&&Date.parse(row.expires_at)<=Date.now())return;
 if(typeof user!=='undefined'&&user?.id&&(row.user_id===user.id||row.owner_id===user.id))return;
 resetSeen();const key=kind+':'+(kind==='showroom'?row.slug:row.id)+':'+event;if(seen.has(key)||pending.has(key)||pending.size>=120)return;
 pending.set(key,{...(kind==='showroom'?{slug:row.slug}:{listing_id:row.id}),kind,event});schedule(pending.size>=30?0:1800);
}
async function permitted(c){const r=await c.auth.getSession();if(r.error)return false;const uid=r.data?.session?.user?.id||null;if(!uid)return true;if(roleUid!==uid){roleUid=uid;rolePromise=c.rpc('pelak_my_admin_role').then(v=>!v.error&&!v.data).catch(()=>false);}return rolePromise;}
async function flush(){if(busy||unavailable||!pending.size)return;if(Date.now()<rateLimitUntil){schedule();return;}const c=api();if(!c){schedule(2500);return;}if(!canUseClient(c)){pending.clear();return;}busy=true;const generation=authState.generation,entries=[...pending].slice(0,30);try{
 if(!await permitted(c)){if(generation===authState.generation)pending.clear();return;}if(generation!==authState.generation||!canUseClient(c))return;const r=await c.rpc('pelak_metrics_v3_record_batch',{p_events:entries.map(x=>x[1]),p_visitor:visitor,p_source:source()});if(generation!==authState.generation)return;if(r.error){if(['PGRST202','42883'].includes(r.error.code))unavailable=true;if(r.status===429||r.error.status===429||r.error.code==='PT429'||r.error.code==='429'){entries.forEach(([key])=>pending.delete(key));rateLimitUntil=Date.now()+30000;failures=3;return;}if(++failures>=3){entries.forEach(([key])=>pending.delete(key));failures=0;}return;}
 failures=0;entries.forEach(([key])=>{pending.delete(key);if(seen.size<4096)seen.add(key);});
 }catch{if(generation===authState.generation&&++failures>=3){entries.forEach(([key])=>pending.delete(key));failures=0;}}finally{busy=false;if(unavailable)pending.clear();if(pending.size)schedule(failures?Math.min(60000,5000*2**failures):5000);}
}
const watched=new Map();let observer=null;
function clearDwell(node){const item=watched.get(node);if(item?.timer){clearTimeout(item.timer);item.timer=null;}}
function unobserve(node){clearDwell(node);watched.delete(node);observer?.unobserve(node);}
function visible(node){if(!node.isConnected||document.visibilityState!=='visible'||node.closest('[hidden],.hidden,[aria-hidden="true"]'))return false;
 const r=node.getBoundingClientRect(), left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom);
 if(r.width<=0||r.height<=0||right<=left||bottom<=top||(right-left)*(bottom-top)<.5*r.width*r.height)return false;
 const hit=document.elementFromPoint((left+right)/2,(top+bottom)/2);return node.contains(hit);
}
// An intersecting card can still be covered by a temporary loader/dialog.
function armDwell(node,item,attempt=0,started=visible(node)){
 item.timer=setTimeout(()=>{item.timer=null;if(watched.get(node)!==item||!node.isConnected)return;
  const nowVisible=visible(node);
  if(started&&nowVisible){enqueue(item.row,item.kind,'impression');unobserve(node);}
  else if(document.visibilityState==='visible'&&attempt<9)armDwell(node,item,attempt+1,nowVisible);
 },850);
}
function getObserver(){if(observer||!window.IntersectionObserver)return observer;
 observer=new IntersectionObserver(entries=>{for(const entry of entries){const item=watched.get(entry.target);if(!item)continue;clearDwell(entry.target);if(entry.isIntersecting&&entry.intersectionRatio>=.5&&document.visibilityState==='visible')armDwell(entry.target,item);}},{threshold:[0,.5]});return observer;}
function observe(node,row,kind){if(unavailable||!node||!valid(row,kind)||!KINDS.has(kind)||!getObserver())return;
 if(!publicStatus(row,kind))return;
 if(watched.size>200)for(const n of watched.keys())if(!n.isConnected&&n!==node)unobserve(n);
 if(watched.has(node)||watched.size>=240)return;
 watched.set(node,{row,kind,timer:null});observer.observe(node);
}
document.addEventListener('visibilitychange',()=>{for(const n of watched.keys()){clearDwell(n);observer?.unobserve(n);if(document.visibilityState==='visible')observer?.observe(n);}if(document.visibilityState==='hidden')void flush();});
window.addEventListener('pagehide',()=>void flush());
window.addEventListener('pelak:admin-role',()=>{roleUid=null;rolePromise=null;});
window.PelakMetricsV3={observe,unobserve,detail:(row,kind)=>enqueue(row,kind,'detail'),attachClient,canUseClient};
for(const [method,...args] of warmQueue.splice(0,120)){if(method==='observe'&&args[0]?.isConnected)observe(...args);else if(method==='detail')window.PelakMetricsV3.detail(...args);}
})();
