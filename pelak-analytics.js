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
/* Progressive analytics report UI, loaded only in the existing homepage analytics asset. */
(function(){
'use strict';
const statusLabel={published:'منتشرشده',approved:'تأییدشده',draft:'پیش‌نویس',archived:'بایگانی',expired:'منقضی',needs_revision:'بازگشت برای اصلاح',rejected:'ردشده',pending:'در انتظار تأیید',sold:'فروخته‌شده'};
const num=n=>Number.isFinite(Number(n))&&n!==null?Number(n).toLocaleString('fa-IR'):'—';
const pct=(i,d)=>Number(i)>0?(100*Number(d||0)/Number(i)).toLocaleString('fa-IR',{maximumFractionDigits:1})+'٪':'—';
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
const btn=(label,fn)=>{const a=el('button','pm3-button',label);a.type='button';a.onclick=fn;return a;};
const categoryLabels={auto:'وسایل نقلیه',vehicle:'وسایل نقلیه',motorcycle:'موتورسیکلت',motor:'موتورسیکلت',parts:'لوازم یدکی',goods:'کالاها',job:'کاریابی',property:'املاک',services:'خدمات',business:'کسب‌وکار',storefront:'فروشگاه',showroom:'نمایشگاه خودرو',art:'هنر و صنایع دستی',jobs:'کاریابی',newspaper:'روزنامه',other:'سایر'};
function installStyle(){if(document.getElementById('pm3-css'))return;const s=el('style');s.id='pm3-css';s.textContent=`
.pm3{direction:rtl;text-align:right;font:inherit;color:#25332d;line-height:1.55;border:1px solid #dce5df;border-radius:14px;background:#fff;padding:12px;margin:12px 0}.pm3 *{box-sizing:border-box}.pm3 h3{margin:0;color:#173b2d;font-size:17px}.pm3 h4{margin:12px 0 6px;font-size:14px}.pm3-note{font-size:12px;color:#51655a;margin:5px 0}.pm3-badge{display:inline-block;background:#e6f4eb;color:#166440;border-radius:6px;padding:3px 7px;font-size:11px;font-weight:bold}.pm3-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}.pm3 label{display:grid;gap:3px;font-size:12px;min-width:0}.pm3 input,.pm3 select,.pm3-button{font:inherit;font-size:13px;border:1px solid #b8c8be;background:#fff;color:#254437;border-radius:8px;min-height:44px;padding:7px;min-width:0;max-width:100%}.pm3-button{cursor:pointer;background:#edf6ef;font-weight:700}.pm3-button:disabled{opacity:.45;cursor:default}.pm3-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.pm3-tile{background:#f0f7f2;border:1px solid #e0ede4;padding:9px 5px;border-radius:9px;font-size:11px;overflow-wrap:anywhere}.pm3-tile strong{display:block;color:#126942;font-size:clamp(17px,5vw,25px);font-variant-numeric:tabular-nums}.pm3-trend{display:grid;gap:4px}.pm3-band{display:grid;grid-template-columns:64px minmax(0,1fr) 77px;align-items:center;font-size:11px;gap:4px}.pm3-bars{display:grid;gap:2px}.pm3-bars i{height:5px;border-radius:3px;background:#91c7a6}.pm3-bars i+i{background:#167747}.pm3-table{display:grid;gap:5px;margin:8px 0}.pm3-row{border:1px solid #dce5df;border-radius:9px;padding:8px}.pm3-row summary{cursor:pointer;font-size:13px;font-weight:bold;overflow-wrap:anywhere}.pm3-row .pm3-rowstats{display:flex;flex-wrap:wrap;gap:5px 12px;color:#416451;font-size:12px;margin:5px 0 0;font-weight:400}.pm3-row .pm3-note{overflow-wrap:anywhere}.pm3-pager{display:flex;gap:8px;align-items:center;justify-content:center}.pm3-legacy{border-top:1px solid #dce5df;padding-top:8px}.pm3 details{min-width:0}.pm3 .pm3-legacy summary{font-size:12px;cursor:pointer}.pm3 [hidden]{display:none!important}.pm3:focus-within{scroll-margin:10px}
.pm3-detail-panel{padding-top:7px;min-width:0}.pm3-detail-panel .pm3-trend{max-height:340px;overflow:auto;overscroll-behavior:contain}.pm3-detail-panel:empty{display:none}
@media(min-width:650px){.pm3-filters{grid-template-columns:repeat(4,minmax(0,1fr))}}
`;document.head.append(s);}
function mount(host,c,{owner=false,isActive=()=>host.isConnected}={}){
 installStyle();let seq=0,loaded=false,cursors=[null],page=0,nextCursor=null,disposed=false,delay,authSubscription=null,authKnown=false,authActor=null;
 const root=el('section','pm3');root.append(el('span','pm3-badge','آمار جدید · واقعی'),el('h3','',owner?'آمار آگهی‌های من':'عملکرد آگهی‌های پلاک'),el('p','pm3-note','نمایش کارت و ورود به جزئیات جداگانه شمرده می‌شوند. آمار قدیمی به این اعداد اضافه نشده است. ورود مستقیم به جزئیات ممکن است نسبت را از ۱۰۰٪ بیشتر کند.'));
 const filters=el('div','pm3-filters');function field(name,input){const label=el('label','',name);label.append(input);filters.append(label);return input;}
 const select=(pairs)=>{const s=el('select');for(const [v,t] of pairs){const a=el('option','',t);a.value=v;s.append(a);}return s;};
 const days=field('بازه گزارش',select([[7,'۷ روز'],[30,'۳۰ روز'],[90,'۹۰ روز']]));days.value='30';
 const cat=field('دسته',select([['','همه دسته‌ها'],...Object.entries(categoryLabels).filter(([k])=>k!=='vehicle')]));
 const city=field('شهر',el('input'));city.placeholder='همه شهرها';city.maxLength=80;const cityOptions=el('datalist');cityOptions.id=owner?'pm3-owner-cities':'pm3-admin-cities';city.setAttribute('list',cityOptions.id);city.parentNode.append(cityOptions);
 const search=field('جستجوی آگهی',el('input'));search.type='search';search.placeholder='عنوان آگهی';search.maxLength=80;
 const sort=field('مرتب‌سازی',select([['details','پربازدیدترین'],['details_asc','کم‌بازدیدترین'],['impressions','بیشترین نمایش'],['impressions_asc','کمترین نمایش'],['newest','جدیدترین']]));
 if(owner)for(const e of [cat,city,search,sort])e.parentNode.hidden=true;
 const reload=btn('به‌روزرسانی',()=>reset());filters.append(reload);root.append(filters);
 const state=el('p','pm3-note');state.setAttribute('role','status');root.append(state);
 const metrics=el('div','pm3-metrics'),trend=el('details'),breakdowns=el('details'),list=el('div','pm3-table'),pager=el('div','pm3-pager'),legacy=el('p','pm3-note pm3-legacy');
 const trendBody=el('div','pm3-trend'),breakdownBody=el('div','pm3-table');trend.append(el('summary','','روند روزانه (۱۴ روز اخیر)'),trendBody);breakdowns.append(el('summary','','تفکیک دسته و شهر'),breakdownBody);if(owner)breakdowns.hidden=true;
 root.append(metrics,trend,breakdowns,el('h4','','آگهی‌ها'),list,pager,legacy);host.append(root);
 function tile(label,value){const d=el('div','pm3-tile',label);d.append(el('strong','',value));return d;}
 function clear(){metrics.replaceChildren();list.replaceChildren();pager.replaceChildren();trendBody.replaceChildren();breakdownBody.replaceChildren();legacy.textContent='';}
 function reset(){page=0;cursors=[null];nextCursor=null;void load();}
 function active(n){return !disposed&&n===seq&&root.isConnected&&isActive();}
 async function load(){const n=++seq;clear();reload.disabled=true;state.textContent='در حال دریافت آمار…';try{
 if(!window.PelakMetricsV3?.canUseClient?.(c)){state.textContent='آمار جدید هنوز فعال نشده است؛ گزارش‌های قبلی بدون تغییر در دسترس‌اند.';return;}
 const args={p_days:Number(days.value),p_after:cursors[page]||null,p_limit:20};
 if(!owner)Object.assign(args,{p_category:cat.value,p_city:city.value.trim(),p_search:search.value.trim(),p_sort:sort.value});
 const res=await c.rpc(owner?'pelak_metrics_v3_owner_report':'pelak_metrics_v3_admin_report',args);if(!active(n))return;
 if(res.error){const absent=['PGRST202','42883'].includes(res.error.code);state.textContent=absent?'آمار جدید هنوز فعال نشده است؛ گزارش‌های قبلی بدون تغییر در دسترس‌اند.':'آمار دریافت نشد؛ دوباره تلاش کنید.';return;}
 if(!res.data?.summary)throw Error('invalid report');loaded=true;const d=res.data,s=d.summary;
 if(!city.value&&!owner){cityOptions.replaceChildren(...(d.cities||[]).slice(0,50).filter(x=>x.city).map(x=>{const a=el('option');a.value=x.city;return a;}));}
 if(!cat.value&&!owner){for(const x of (d.categories||[]).slice(0,50)){if(x.category&&![...cat.options].some(o=>o.value===x.category)){const o=el('option','',categoryLabels[x.category]||x.category);o.value=x.category;cat.append(o);}}}
 metrics.replaceChildren(tile('نمایش کارت',num(s.impressions)),tile('بازدید جزئیات',num(s.details)),tile('نسبت بازدید به نمایش',pct(s.impressions,s.details)));
 state.textContent='تعداد آگهی‌های مطابق فیلتر: '+num(s.listing_total)+' · محاسبه بر اساس بازه و فیلتر انتخابی';
 if(d.tracking_started_at){const started=new Date(d.tracking_started_at);if(Number.isFinite(started.getTime()))state.textContent+=' · ثبت آمار جدید از '+started.toLocaleDateString('fa-IR',{timeZone:'Asia/Tehran'});}
 for(const x of (d.trend||[]).slice(-14)){const band=el('div','pm3-band'),bars=el('div','pm3-bars'),i=el('i'),j=el('i'),max=Math.max(1,...(d.trend||[]).slice(-14).flatMap(y=>[Number(y.impressions)||0,Number(y.details)||0]));i.style.width=100*Number(x.impressions||0)/max+'%';j.style.width=100*Number(x.details||0)/max+'%';bars.append(i,j);const t=el('span','',num(x.impressions)+' / '+num(x.details));t.setAttribute('aria-label',num(x.impressions)+' نمایش و '+num(x.details)+' بازدید جزئیات');band.append(el('span','',new Date(x.day+'T12:00:00Z').toLocaleDateString('fa-IR',{month:'short',day:'numeric'})),bars,t);trendBody.append(band);}
 if(!(d.trend||[]).length)trendBody.append(el('p','pm3-note','داده‌ای ثبت نشده است.'));
 for(const [caption,rows,key] of [['دسته',d.categories,'category'],['شهر',d.cities,'city']]){breakdownBody.append(el('h4','',caption));for(const x of (rows||[]).slice(0,50)){const b=el('div','pm3-row');b.append(el('strong','',categoryLabels[x[key]]||x[key]||'نامشخص'),el('p','pm3-note',num(x.listing_total)+' آگهی · '+num(x.impressions)+' نمایش · '+num(x.details)+' بازدید'));breakdownBody.append(b);}}
 const rows=Array.isArray(d.rows)?d.rows.slice(0,20):[];for(const x of rows){const a=el('details','pm3-row'),label=el('summary','',x.title||'بدون عنوان'),stats=el('div','pm3-rowstats');stats.append(el('span','',num(x.impressions)+' نمایش'),el('span','',num(x.details)+' بازدید'),el('span','',pct(x.impressions,x.details)));label.append(stats);a.append(label,el('p','pm3-note',[(categoryLabels[x.category]||x.category),x.city,statusLabel[x.listing_status]||x.listing_status].filter(Boolean).join(' · ')),el('p','pm3-note','بازدید قدیمی: '+num(x.legacy_views)));
 const plot=el('div','pm3-detail-panel');plot.setAttribute('aria-live','polite');const detailButton=btn('جزئیات و روند همین آگهی',detailLoad);a.append(detailButton,plot);list.append(a);
 let detailBusy=false,detailLoaded=false;
 async function detailLoad(){
  if(detailBusy||detailLoaded||!active(n)||!a.isConnected)return;
  if(!window.PelakMetricsV3?.canUseClient?.(c)){plot.textContent='آمار دقیق این آگهی فعلاً در دسترس نیست.';return;}
  if(!['vehicle','category','storefront','showroom'].includes(x.kind)||!(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x.listing_id||''))){plot.textContent='شناسه آگهی معتبر نیست.';return;}
  detailBusy=true;detailButton.disabled=true;plot.textContent='در حال دریافت آمار همین آگهی…';
  try{
   const args={p_days:Number(days.value),p_kind:x.kind,p_listing_id:x.listing_id,p_limit:1};
   const rr=await c.rpc(owner?'pelak_metrics_v3_owner_report':'pelak_metrics_v3_admin_report',args);
   if(!active(n)||!a.isConnected)return;
   const data=rr.data,only=data?.rows?.[0];
   if(rr.error||!data?.summary||Number(data.summary.listing_total)!==1||data.rows.length!==1||only.kind!==x.kind||only.listing_id!==x.listing_id||!Array.isArray(data.trend))throw Error('unavailable');
   const result=el('div','pm3-metrics');result.append(tile('نمایش همین کارت',num(data.summary.impressions)),tile('ورود به جزئیات',num(data.summary.details)),tile('بازدید قدیمی، جداگانه',num(only.legacy_views)));
   const cap=el('p','pm3-note','روند روزانه همین آگهی · '+num(data.trend.length)+' روز');
   const chart=el('div','pm3-trend'),history=data.trend.slice(-90),max=Math.max(1,...history.flatMap(y=>[Number(y.impressions)||0,Number(y.details)||0]));
   for(const y of history){const row=el('div','pm3-band'),bars=el('div','pm3-bars'),i=el('i'),j=el('i');i.style.width=100*Number(y.impressions||0)/max+'%';j.style.width=100*Number(y.details||0)/max+'%';bars.append(i,j);const dt=new Date(y.day+'T12:00:00Z');row.append(el('span','',Number.isFinite(dt.getTime())?dt.toLocaleDateString('fa-IR',{month:'short',day:'numeric'}):'—'),bars,el('span','',num(y.impressions)+' / '+num(y.details)));chart.append(row);}
   plot.replaceChildren(result,cap,chart);detailLoaded=true;detailButton.hidden=true;
  }catch{if(active(n)&&a.isConnected)plot.textContent='دریافت آمار دقیق این آگهی ممکن نشد؛ دوباره تلاش کنید.';}
  finally{detailBusy=false;if(active(n)&&a.isConnected)detailButton.disabled=false;}
 }}
 if(!rows.length)list.append(el('p','pm3-note','آگهی‌ای با این فیلتر پیدا نشد.'));
 nextCursor=d.cursor||null;const prev=btn('قبلی',()=>{if(page>0){page--;void load();}}),next=btn('بعدی',()=>{if(nextCursor){cursors[page+1]=nextCursor;page++;void load();}});prev.disabled=page===0;next.disabled=!nextCursor;pager.append(prev,el('span','pm3-note','صفحه '+num(page+1)),next);
 legacy.textContent=owner?'بازدیدهای قبلی حساب شما در این بازه: '+num(d.legacy_owner_views)+' · گزارش قدیمی و سایر تعامل‌ها در پایین صفحه جداگانه باقی می‌ماند.':'آمار قدیمی (جداگانه): '+num(s.legacy_site_views)+' بازدید سایت · '+num(s.legacy_listing_views)+' بازدید آگهی';
 }catch{if(active(n))state.textContent='آمار دریافت نشد؛ دوباره تلاش کنید.';}finally{if(active(n))reload.disabled=false;}}
 for(const f of [days,cat,sort])f.onchange=reset;for(const f of [search,city])f.oninput=()=>{clearTimeout(delay);delay=setTimeout(reset,350);};
 function dispose(){if(disposed)return;disposed=true;seq++;clearTimeout(delay);authSubscription?.unsubscribe?.();root.remove();}
 try{const subscription=c.auth?.onAuthStateChange?.((_,session)=>{const uid=session?.user?.id||null;if(!authKnown){authKnown=true;authActor=uid;return;}if(uid!==authActor)dispose();});authSubscription=subscription?.data?.subscription||null;}catch{}
 void load();return {refresh:reset,dispose,get loaded(){return loaded;}};
}
if(window.PelakMetricsV3)window.PelakMetricsV3.mount=mount;
})();

/* Existing legacy analytics UI follows. */
/* PELAK analytics UI. Requires supabase/pelak-analytics-views-20261104.sql.
   A random tab session is counted once per Tehran day; no IP/email/phone is stored. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const el=(tag,cls='',value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value??'');return n;};
  const num=x=>Number(x||0).toLocaleString('fa-IR');
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  let sid=null;
  try{sid=sessionStorage.getItem('pelak_analytics_session_v1');
    if(!sid||!/^[a-f\d-]{36}$/i.test(sid)){sid=crypto.randomUUID();sessionStorage.setItem('pelak_analytics_session_v1',sid);}
  }catch(_){try{sid=crypto.randomUUID();}catch(_){}}
  async function client(){for(let i=0;i<48;i++){if(typeof db!=='undefined'&&db)return db;await sleep(250);}return null;}
  async function record(listingId=null){
    try{
      const c=await client();if(!c||!sid)return;
      const result=await c.auth.getSession();if(result.error)return;
      const me=result.data?.session?.user||null;
      if(me){const role=await c.rpc('pelak_my_admin_role');if(role.error||role.data)return;}
      await c.rpc('pelak_analytics_record',{p_visitor_key:sid,p_listing_id:listingId});
    }catch(_){/* Never block the site due to analytics. */}
  }
  const source = new URLSearchParams(location.search);
  let growthId;
  async function growth(event) {
    try {
      const c = await client();
      if (!c || !growthId) return false;
      const { error } = await c.rpc('pelak_growth_record', { p_event:event, p_visitor:growthId });
      return !error;
    } catch (_) { return false; }
  }
  try {
    const key = 'pelak_growth_browser_v1';
    growthId = localStorage.getItem(key) || crypto.randomUUID();
    localStorage.setItem(key, growthId);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Tehran' }).format(new Date());
    const sharedDay = localStorage.getItem('pelak_growth_share_day');
    if (sharedDay && sharedDay !== today) void growth('share_return');
    const ios = /iPhone|iPod|iPad/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios && (navigator.standalone || matchMedia('(display-mode: standalone)').matches) &&
        !localStorage.getItem('pelak_growth_ios_seen')) {
      void growth('ios_launch').then(ok => { if (ok) localStorage.setItem('pelak_growth_ios_seen','1'); }).catch(() => {});
    }
    window.pelakTrackIosGuide = () => { if (ios) void growth('ios_guide'); };
    // Called by the native Android shell after the home page is ready.
    window.pelakTrackAndroidLaunch = () => {
      const androidApp = /Android/i.test(navigator.userAgent) &&
        (/; wv\)/i.test(navigator.userAgent) || /PelakNative/i.test(navigator.userAgent));
      if (!androidApp || localStorage.getItem('pelak_growth_android_seen')) return;
      void growth('android_launch').then(ok => {
        if (ok) localStorage.setItem('pelak_growth_android_seen','1');
      }).catch(() => {});
    };
    window.pelakTrackSharedOpen = row => {
      if (source.get('src') !== 'share' || source.get('listing') !== String(row.id)) return;
      void growth('share_open').then(ok => {
        if (ok && !localStorage.getItem('pelak_growth_share_day')) localStorage.setItem('pelak_growth_share_day', today);
      }).catch(() => {});
    };
  } catch (_) { /* Analytics remains optional when browser storage is unavailable. */ }
  void record();
  // A random browser ID is retained per origin, never an IP or personal identifier.
  let viewerKey=null;
  try {
    viewerKey=localStorage.getItem('pelak_listing_viewer_v2');
    if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(viewerKey||'')){
      viewerKey=crypto.randomUUID();localStorage.setItem('pelak_listing_viewer_v2',viewerKey);
    }
  } catch (_) { viewerKey=sid; }
  function listingSource(){
    const standalone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
    const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    return standalone?(ios?'ios_pwa':'other_pwa'):(location.hostname.endsWith('.com')?'web_com':'web_ir');
  }
  async function recordOwnerMetric(listingId){
    try{
      const c=await client();if(!c)return;
      const session=await c.auth.getSession();if(session.error)return;
      await c.rpc('pelak_record_listing_view',{p_listing:listingId,p_visitor:viewerKey,p_source:listingSource()});
    }catch(_){/* Optional analytics never blocks listing display. */}
  }
  window.pelakTrackListingView=function(row){
    if(!row?.id||row.listing_status!=='published')return;
    void recordOwnerMetric(row.id);
    if(typeof user!=='undefined'&&user?.id===row.user_id)return;
    window.pelakTrackSharedOpen?.(row);
    void record(row.id);
  };
  const grid=$('adminListings');if(!grid?.parentNode)return;
  const panel=el('section','pelak-analytics-panel');panel.id='pelakAnalyticsPanel';panel.hidden=true;
  panel.dataset.adminPaneReady='1';
  panel.innerHTML=[
    '<div class="pa-head"><h3>📊 آمار پلاک</h3><p>آمار بازدید و دریافت برنامه؛ فقط برای مدیر اصلی</p></div>',
    '<div class="pa-actions"><label>بازه آماری <select id="paDays"><option value="7">۷ روز</option><option value="30" selected>۳۰ روز</option><option value="90">۹۰ روز</option><option value="365">یک سال</option><option value="730">دو سال</option><option value="1825">پنج سال</option><option value="3650">ده سال</option></select></label>',
    '<button type="button" id="paReload" class="btn outline mini">به‌روزرسانی آمار</button></div>',
    '<p id="paMsg" role="status" class="pa-note"></p>',
    '<div class="pa-metrics"><div>بازدید سایت<strong id="paSite">—</strong></div><div>بازدید آگهی‌ها (قدیمی)<strong id="paListing">—</strong></div><div>کلیک دانلود اندروید<strong id="paAndroidClicks">—</strong></div></div>',
    '<details class="pa-section"><summary>روند روزانه</summary><p class="pa-note">۱۴ روز آخر بازه · به وقت ایران</p><p class="pa-legend"><span>بازدید سایت</span><span>بازدید آگهی‌ها</span></p><div id="paDaily" class="pa-daily"></div></details>',
    '<details class="pa-section"><summary>بازدید هر آگهی · روش قبلی</summary><div class="pa-search"><input id="paSearch" type="search" aria-label="جست‌وجوی آگهی" placeholder="برند، مدل یا عنوان آگهی" maxlength="80"></div>',
    '<div class="pa-overflow"><table><thead><tr><th scope="col">آگهی</th><th scope="col">وضعیت</th><th scope="col">بازدید</th></tr></thead><tbody id="paRows"></tbody></table></div><div id="paPager" class="pa-pager"></div></details>',
    '<details class="pa-section"><summary>رشد وب‌اپ و اشتراک‌گذاری · ۳۰ روز</summary><div id="paGrowth" class="pa-growth"></div></details>',
    '<details class="pa-section"><summary>مسیر ثبت آگهی از گوگل</summary><p class="pa-note">فقط نشست‌های وب با ارجاع قابل تشخیص از گوگل، در همان تب و همان روز؛ شمار افراد یکتا یا کل کلیک‌های سرچ کنسول نیست. دادهٔ گذشته بازسازی نمی‌شود.</p><div id="paSaleFunnel" class="pa-growth" aria-live="polite"></div></details>',
    '<details class="pa-section" id="paHistoryDetails"><summary>وضعیت تاریخچه و شاخص بازار خودرو</summary><div id="paHistory" class="pa-growth"></div></details>',
    '<details class="pa-section" id="paToolsDetails"><summary>آمار و تنظیمات مرکز ابزارهای رایگان</summary><div id="paTools" class="pa-growth"></div></details>',
    '<details class="pa-section pa-method"><summary>آمار چطور شمرده می‌شود؟</summary><ul class="pa-note"><li>بازدید هر نشست مرورگر روزی یک‌بار برای سایت و یک‌بار برای هر آگهی ثبت می‌شود. این آمار شمار افراد یکتا نیست و بازدید ربات هم ممکن است.</li><li>کلیک روی لینک دانلود اندروید ثبت می‌شود؛ این رویداد به معنی تکمیل دانلود نیست.</li><li>اولین اجرای اپ بومی اندروید پس از آماده‌شدن صفحه اصلی، جداگانه ثبت می‌شود و نشانهٔ نصب و اجرای موفق است؛ نصب بدون اجرای اول قابل مشاهده نیست.</li></ul></details>'
  ].join('');
  const toggle=el('button','btn outline','📊 نمایش آمار');
  toggle.type='button';toggle.id='pelakAnalyticsToggle';toggle.hidden=true;
  toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',panel.id);
  toggle.style.cssText='margin:14px 0 8px;max-width:100%;width:fit-content;';
  grid.parentNode.insertBefore(toggle,grid);
  grid.parentNode.insertBefore(panel,grid);
  panel.classList.add('pa-collapsed');
  const style=el('style');style.id='pelakAnalyticsStyle';
  style.textContent='#pelakAnalyticsToggle[hidden],.pelak-analytics-panel[hidden],.pelak-analytics-panel.pa-collapsed{display:none!important}.pelak-analytics-panel{border:1px solid #d7e1ed;border-radius:16px;background:white;padding:15px;margin:18px 0;direction:rtl}.pa-head h3{margin:0;color:#18525e}.pa-head p,.pa-note{font-size:12px;color:#617186;line-height:1.9}.pa-actions,.pa-search,.pa-pager{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin:12px 0}.pa-actions select{min-width:80px;margin:0 6px}.pa-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.pa-metrics>div{background:#f2f6fa;border:1px solid #dbe4ed;padding:14px;border-radius:12px;color:#56697e;font-size:13px}.pa-metrics strong{display:block;font-size:26px;color:#17515d}.pa-daily{border:1px solid #e0e7ef;border-radius:12px;padding:9px;display:grid;gap:6px}.pa-day{display:grid;grid-template-columns:60px minmax(0,1fr) 88px;gap:7px;align-items:center;font-size:11px}.pa-bars{display:flex;gap:2px;height:13px}.pa-bars i{display:block;border-radius:2px;min-width:0}.pa-bars .site{background:#31717e}.pa-bars .listing{background:#d0a25a}.pa-day output{text-align:left;color:#62738a}.pa-search h4{margin:8px 0}.pa-search input{flex:1;min-width:155px;padding:9px;border:1px solid #bdccdb;border-radius:9px}.pa-overflow{overflow:auto;border:1px solid #e2e8f0;border-radius:11px}.pa-overflow table{width:100%;border-collapse:collapse;min-width:290px}.pa-overflow th,.pa-overflow td{text-align:right;border-bottom:1px solid #e9eef3;padding:10px;font-size:12px}.pa-pager{justify-content:center}.pa-pager button{padding:7px 12px;border:1px solid #cad5e2;border-radius:8px;background:#f1f4f8;color:#087b91}.pa-pager button:disabled{opacity:.4}@media(max-width:520px){.pa-day{grid-template-columns:50px minmax(0,1fr) 70px;font-size:10px}}';
  style.textContent+=".pa-metrics{grid-template-columns:repeat(3,minmax(0,1fr));margin:12px 0}.pa-metrics>div{padding:9px 7px;font-size:11.5px;line-height:1.5;overflow-wrap:anywhere}.pa-metrics strong{font-size:clamp(17px,5vw,25px);line-height:1.3;margin-top:3px}.pa-section{border:1px solid #e0e7ef;border-radius:11px;padding:9px 10px;margin:8px 0}.pa-section summary{cursor:pointer;font-weight:700;line-height:1.6;font-size:13px}.pa-section[open]>summary{margin-bottom:8px}.pa-legend{display:flex;flex-wrap:wrap;gap:12px;color:#41676f;font-size:12px}.pa-legend span:before{content:\"\";display:inline-block;width:8px;height:8px;border-radius:50%;margin-inline-end:5px;background:#31717e}.pa-legend span+span:before{background:#d0a25a}.pa-overflow table{min-width:0;table-layout:fixed}.pa-overflow th:first-child{width:50%}.pa-overflow th:last-child{width:18%}.pa-overflow th,.pa-overflow td{padding:8px 5px;overflow-wrap:anywhere}.pa-growth{display:grid;gap:5px;padding:6px 0}.pa-growth p{margin:0;display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:12px}.pa-note:empty{display:none}.pa-method summary{font-weight:550;color:#41676f}";
  document.head.append(style);
  let page=1,token=0,debounce=null,owner=false,open=false,v3=null,roleEpoch=0;
  const metricsV3=el('div');panel.insertBefore(metricsV3,panel.querySelector('.pa-actions'));
  const days=$('paDays'),search=$('paSearch');
  const toolsDetails=$('paToolsDetails');let toolsToken=0;
  async function loadToolStats(){const seq=++toolsToken;const permitted=()=>owner&&open&&!panel.hidden&&toolsDetails.open&&seq===toolsToken;if(!permitted())return;const c=await client();if(!c||!permitted())return;try{const m=await import('/tools/admin.mjs?v=1');if(permitted())await m.mountToolsAdmin($('paTools'),c,Number(days.value)===7?7:30,permitted);}catch{if(permitted())$('paTools').textContent='دریافت آمار ابزارها ناموفق بود.';}}
  toolsDetails.addEventListener('toggle',()=>{if(toolsDetails.open)void loadToolStats();else{toolsToken++;$('paTools').replaceChildren();}});
  const historyDetails=$('paHistoryDetails');let historyToken=0;
  async function loadHistoryStats(){const seq=++historyToken;const permitted=()=>owner&&open&&!panel.hidden&&historyDetails.open&&seq===historyToken;if(!permitted())return;const c=await client();if(!c||!permitted())return;try{const m=await import('/prices/history/admin.mjs?v=1');if(permitted())await m.mountHistoryAdmin($('paHistory'),c,permitted);}catch{if(permitted())$('paHistory').textContent='دریافت تاریخچه ناموفق بود.';}}
  historyDetails.addEventListener('toggle',()=>{if(historyDetails.open)void loadHistoryStats();else{historyToken++;$('paHistory').replaceChildren();}});


  const labels={draft:'پیش‌نویس',published:'منتشرشده',archived:'بایگانی',sold:'فروخته‌شده'};
  function shortDate(d){try{return new Date(String(d)+'T12:00:00Z').toLocaleDateString('fa-IR',{month:'short',day:'numeric',timeZone:'Asia/Tehran'});}catch(_){return d;}}
  async function refresh(){
    if(panel.hidden||panel.classList.contains('pa-collapsed'))return;
    const id=++token,period=Number(days.value);if(toolsDetails.open)void loadToolStats();if(historyDetails.open)void loadHistoryStats();
    $('paMsg').textContent='در حال دریافت آمار…';
    for(const key of ['paSite','paListing','paAndroidClicks'])$(key).textContent='—';
    for(const key of ['paDaily','paRows','paPager','paGrowth','paSaleFunnel'])$(key).replaceChildren();
    try{
      const c=await client();if(!c)throw Error('اتصال Supabase برقرار نیست.');
      if(id!==token||!owner||!open)return;
      if(!v3&&window.PelakMetricsV3?.mount)v3=window.PelakMetricsV3.mount(metricsV3,c,{isActive:()=>owner&&open&&!panel.hidden});
      const funnel=$('paSaleFunnel'),funnelDays=period===7?7:30;
      funnel.textContent='در حال دریافت مسیر ثبت از گوگل…';
      void c.rpc('pelak_google_sale_funnel_report',{p_days:funnelDays}).then(({data:f,error})=>{
        if(id!==token||!owner||!open||panel.hidden)return;
        if(error||!f){funnel.textContent='این بخش از آمار دریافت نشد؛ دوباره تلاش کن.';return;}
        const heading=el('div','pa-note','بازه: '+num(funnelDays)+' روز اخیر · داده از '+shortDate(f.since));
        if(!Number(f.arrived)){funnel.replaceChildren(heading,el('div','pa-note','هنوز نشست قابل شمردنی از گوگل در این بازه ثبت نشده.'));return;}
        const metrics=[
          ['ورود از گوگل',f.arrived],['شروع ثبت',f.started],['ارسال موفق برای بررسی',f.submitted],
          ['تا عکس خودرو، بدون ارسال',f.at_photos],['تا مشخصات، بدون ارسال',f.at_details],
          ['تا قیمت و موقعیت، بدون ارسال',f.at_price],['تا مرور یا ارسال، بدون ارسال موفق',f.at_review]
        ].map(([label,value])=>{const row=el('p');row.append(el('span','',label),el('strong','',num(value)));return row;});
        const note=el('div','pa-note','«بدون ارسال» یعنی تا زمان مشاهدهٔ گزارش ارسال نشده؛ ممکن است کاربر هنوز مشغول ثبت باشد.');
        funnel.replaceChildren(heading,...metrics,note);
      }).catch(()=>{if(id===token&&owner&&open&&!panel.hidden)funnel.textContent='این بخش از آمار دریافت نشد؛ دوباره تلاش کن.';});
      void c.rpc('pelak_growth_counts').then(({data:g,error}) => {
        if(error || !g || id!==token || panel.hidden) return;
        const rate = g.share_cohort ? num(Math.round(100*g.share_returned/g.share_cohort))+'٪' : 'داده کافی نیست';
        const rows=[
          ['بازکردن راهنمای نصب آیفون',num(g.ios_guide)],
          ['اولین اجرای وب‌اپ آیفون',num(g.ios_launch)],
          ['اولین اجرای اپ اندروید',num(g.android_launch)],
          ['بازدید از لینک اشتراک',num(g.share_open)],
          ['بازگشت هفت‌روزه',rate]
        ];
        $('paGrowth').replaceChildren(...rows.map(([label,value])=>{
          const row=el('p');row.append(el('span','',label),el('strong','',value));return row;
        }));
      }).catch(() => {});

      void (async () => {
        try {
          const result = await c.rpc('pelak_android_download_click_count', {p_days:period});
          if (id === token && !panel.hidden && !result.error) $('paAndroidClicks').textContent=num(result.data);
        } catch (_) {
          // Download analytics can fail independently of visit analytics.
        }
      })();
      const r=await c.rpc('pelak_analytics_report',{p_days:period,p_page:page,p_search:search.value.trim()});
      if(r.error)throw r.error;if(id!==token||panel.hidden)return;
      const data=r.data||{};
      $('paSite').textContent=num(data.site_views);$('paListing').textContent=num(data.listing_views);
      const holder=$('paDaily');holder.replaceChildren();
      const sample=Array.isArray(data.daily)?data.daily.slice(-14):[];
      if(!sample.length)holder.append(el('p','pa-note','داده‌ای برای روند روزانهٔ این بازه ثبت نشده.'));
      const max=Math.max(1,...sample.map(x=>Number(x.site_views||0)+Number(x.listing_views||0)));
      for(const d of sample){
        const row=el('div','pa-day'),bars=el('div','pa-bars');
        const a=el('i','site'),b=el('i','listing');
        a.style.width=(100*Number(d.site_views||0)/max)+'%';
        b.style.width=(100*Number(d.listing_views||0)/max)+'%';
        bars.append(a,b);
        bars.setAttribute('aria-hidden','true');
        const count=el('output','',num(d.site_views)+' / '+num(d.listing_views));
        count.setAttribute('aria-label',num(d.site_views)+' بازدید سایت، '+num(d.listing_views)+' بازدید آگهی‌ها');
        row.append(el('span','',shortDate(d.day)),bars,count);
        holder.append(row);
      }
      const tbody=$('paRows');tbody.replaceChildren();
      const list=Array.isArray(data.listings)?data.listings:[];
      for(const x of list){const tr=el('tr');tr.append(el('td','',x.title||'بدون عنوان'),el('td','',labels[x.listing_status]||x.listing_status||'—'),el('td','',num(x.views)));tbody.append(tr);}
      if(!list.length){const tr=el('tr'),td=el('td','','آگهی‌ای پیدا نشد.');td.colSpan=3;tr.append(td);tbody.append(tr);}
      const pages=$('paPager'),last=Math.max(1,Math.ceil(Number(data.listings_total||0)/20));pages.replaceChildren();
      const prev=el('button','','قبلی'),next=el('button','','بعدی');prev.type=next.type='button';
      prev.disabled=page<=1;next.disabled=page>=last;
      prev.onclick=()=>{page=Math.max(1,page-1);void refresh();};next.onclick=()=>{page=Math.min(last,page+1);void refresh();};
      pages.append(prev,el('span','', 'صفحه '+num(page)+' از '+num(last)),next);
      $('paMsg').textContent='';
    }catch(e){if(id!==token)return;$('paMsg').textContent='آمار دریافت نشد. دوباره تلاش کنید.';}
  }
  function setOpen(value){
    const next=owner&&value;
    if(next===open)return;
    open=next;
    panel.classList.toggle('pa-collapsed',!open);
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=open?'📊 بستن آمار':'📊 نمایش آمار';
    if(open)void refresh();
    else{token++;clearTimeout(debounce);v3?.dispose();v3=null;}
  }
  function setRole(role){
    owner=role==='super_admin';toggle.hidden=!owner;panel.hidden=!owner;
    if(!owner){
      setOpen(false);
      for(const key of ['paDaily','paRows','paPager','paGrowth','paSaleFunnel','paTools','paHistory'])$(key).replaceChildren();
      for(const key of ['paSite','paListing','paAndroidClicks'])$(key).textContent='—';
    }else if(panel.dataset.adminIntegrated&&panel.closest('.pelak-admin-pane:not([hidden])'))setOpen(true);
  }
  toggle.onclick=()=>setOpen(!open);
  window.addEventListener('pelak:admin-section',e=>{
    if(panel.dataset.adminIntegrated)setOpen(e.detail?.section==='stats');
  });
  window.addEventListener('pelak:admin-role',e=>{roleEpoch++;setRole(e.detail?.role);});
  $('paReload').onclick=()=>void refresh();
  days.onchange=()=>{page=1;void refresh();};
  search.addEventListener('input',()=>{clearTimeout(debounce);debounce=setTimeout(()=>{page=1;void refresh();},400);});
  void (async()=>{const epoch=roleEpoch,c=await client();if(!c)return;window.PelakMetricsV3?.attachClient(c);let actor=null;try{const session=await c.auth.getSession();actor=session.data?.session?.user?.id||null;c.auth.onAuthStateChange?.((_,next)=>{const uid=next?.user?.id||null;if(uid!==actor){actor=uid;roleEpoch++;setRole(null);}});const uid=actor;if(session.error||!uid||epoch!==roleEpoch)return;const r=await c.rpc('pelak_my_admin_role');const current=await c.auth.getSession();if(epoch===roleEpoch&&!r.error&&!current.error&&current.data?.session?.user?.id===uid)setRole(r.data);}catch(_){}})();
})();
