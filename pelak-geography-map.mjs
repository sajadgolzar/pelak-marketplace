import {localityIndex,kmBetween,geoName} from './pelak-geography-core.mjs?v=2';
let promise;
const getIndex=()=>promise??=(fetch('/pelak-geography-data.json?v=1',{cache:'force-cache',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('نقشه دریافت نشد.');return r.json();}).then(localityIndex).catch(e=>{promise=null;throw e;}));
const NS='http://www.w3.org/2000/svg';
function svg(doc,tag,attrs={}){const n=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}
async function mountSchematicMap(root,{read,onChoose,registry,registration=false,pointSelection=null,initialPoint=null,pointOnly=false,displayPoint=false,forceSchematic=false}) {
 if((pointOnly||displayPoint)&&!forceSchematic)root.textContent='در حال آماده‌سازی نقشه خیابانی…';
 const doc=root.ownerDocument,idx=await getIndex();
 if(!root.isConnected)return ()=>{};
 if((pointOnly||displayPoint)&&!forceSchematic){
  const v=read?.()??{},c=idx.find(v.province,v.city);
  const provinceCities=idx.cities.filter(x=>x[0]===v.province);
  const provinceCenter=provinceCities.length?[provinceCities.reduce((sum,x)=>sum+x[2],0)/provinceCities.length,provinceCities.reduce((sum,x)=>sum+x[3],0)/provinceCities.length]:[32.5,53.7];
  const center=initialPoint?[initialPoint.latitude,initialPoint.longitude]:(idx.anchor(v.province,v.city,v.neighborhood)||provinceCenter);
  let secondary=null,closed=false;
  try{
   const street=await import('./pelak-street-point-map.mjs?v=5');
   const use=await street.mountStreetPointMap(root,{center,initialPoint,read,pointSelection,displayPoint,startZoom:c?14:v.province?9:5,
    onFallback:async()=>{const next=await mountGeographyMap(root,{read,onChoose,registry,registration,pointSelection,initialPoint,pointOnly,displayPoint,forceSchematic:true});if(closed)next?.();else secondary=next;}});
   if(use)return Object.assign(()=>{closed=true;use();secondary?.();root.replaceChildren();},{refresh:()=>{if(secondary)secondary.refresh?.();else use.refresh?.();}});
  }catch(_){}
 }

 const preciseFallback=pointOnly&&!displayPoint;
 if(preciseFallback||displayPoint)pointSelection=null;
 const make=(tag,text)=>{const a=doc.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
 const btn=(text,action)=>{const a=make('button',text);a.type='button';a.onclick=action;return a;};
 const panel=make('div');panel.className='pelak-geo-panel';
 const controls=make('div'),near=btn('نزدیک من',locate),zoomOut=btn('−',()=>{zoomBy(1.5,210,160);draw();}),zoomIn=btn('＋',()=>{zoomBy(1/1.5,210,160);draw();});
 zoomOut.setAttribute('aria-label','کوچک‌نمایی نقشه');zoomIn.setAttribute('aria-label','بزرگ‌نمایی نقشه');controls.className='pelak-geo-map-controls';
 const map=svg(doc,'svg',{viewBox:'0 0 420 320',role:'group',tabindex:'0','aria-label':'نقشه تعاملی شهرها و محله‌های شناخته‌شده'});map.classList.add('pelak-geo-map');map.style.touchAction='none';map.style.cursor='grab';
 const mapLabel=make('p'),note=make('p'),status=make('p');mapLabel.className='pelak-geo-caption';note.className='pelak-location-note';status.className='pelak-location-note';status.setAttribute('role','status');
 const search=make('input'),area=make('select'),radius=make('select'),manual=make('input'),manualApply=btn('انتخاب نام محله',()=>{const v=read(),n=manual.value.trim().slice(0,65);if(v.city&&n){onChoose({province:v.province,city:v.city,neighborhood:n,neighborhoodNames:selected()?.[5]?.map(x=>x[0])||[]});sync(true);status.textContent='نام محله انتخاب شد؛ اگر در نقشه ثبت نشده باشد، تطبیق فقط بر اساس نام اعلامی است.';}});manual.maxLength=65;manual.placeholder='نام محله‌ای که در فهرست نیست';manual.setAttribute('aria-label','نام محله دلخواه');search.type='search';search.placeholder='جستجوی محله';search.setAttribute('aria-label','جستجوی محله');area.setAttribute('aria-label','محله');radius.setAttribute('aria-label','شعاع جستجو');
 const label=(title,x)=>{const l=make('label',title);l.append(x);return l;};
 const opt=(target,value,text)=>{const o=make('option',text);o.value=String(value);target.append(o);};
 for(const n of [0,5,10,20,50,100])opt(radius,n,n?'شعاع '+n+' کیلومتر':'فقط شهر یا محلهٔ انتخابی');
 let picked=null,invert=null,pointFocus=false,initial=initialPoint&&Number.isFinite(initialPoint.latitude)&&Number.isFinite(initialPoint.longitude)?{...initialPoint}:null;
 const pointDone=btn('ثبت و نمایش موقعیت',()=>{if(picked&&typeof pointSelection==='function')pointSelection({...picked});});
 pointDone.hidden=true;pointDone.className='pelak-geo-point-confirm';
 const attribution=make('div');attribution.className='pelak-geo-attribution';const a=make('a','GeoNames • CC BY 4.0'),b=make('a','Natural Earth');a.href='https://www.geonames.org/export/';b.href='https://www.naturalearthdata.com/about/terms-of-use/';for(const link of [a,b]){link.target='_blank';link.rel='noopener noreferrer';}attribution.append(a,doc.createTextNode(' | '),b);
 if(pointOnly)near.textContent='موقعیت فعلی من';controls.append(...(displayPoint||preciseFallback?[]:[near]),zoomOut,zoomIn);panel.append(controls,map,...(pointSelection?[pointDone]:[]),mapLabel,...(pointOnly||displayPoint?[]:[label('محله (اختیاری)',search),area,label('محلهٔ دیگر (نام اعلامی)',manual),manualApply,...(registration?[]:[label('محدودهٔ جستجو',radius)])]),status,note,attribution);root.replaceChildren(panel);
 let zoom=1,dead=false,generation=0,lastKey='',panX=0,panY=0,frame=0,blockClick=false,drag=false;
 const pointers=new Map();
 function clampPan(){const limit=420*Math.max(1,1/zoom);panX=Math.max(-limit,Math.min(limit,panX));panY=Math.max(-limit,Math.min(limit,panY));}
 function zoomBy(f,x,y){
  const next=Math.max(.25,Math.min(4,zoom*f)),ratio=zoom/next;
  panX=x-210-(x-210-panX)*ratio;panY=y-160-(y-160-panY)*ratio;zoom=next;clampPan();
 }
 function point(e){
  const m=map.getScreenCTM();if(!m)return null;
  try{return new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());}catch{return null;}
 }
 function pair(){
  const [a,b]=pointers.values();
  return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}:{x:a.x,y:a.y,d:0};
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});}
 map.addEventListener('keydown',e=>{
  if(e.target!==map)return;
  const direction={ArrowUp:[0,28],ArrowDown:[0,-28],ArrowLeft:[28,0],ArrowRight:[-28,0]}[e.key];
  if(!direction)return;e.preventDefault();panX+=direction[0];panY+=direction[1];clampPan();schedule();
 });
 map.addEventListener('pointerdown',e=>{
  if(e.button!==0||pointers.size>=2)return;const p=point(e);if(!p)return;
  if(!pointers.size){drag=false;blockClick=false;}else{drag=true;blockClick=true;for(const id of pointers.keys()){try{map.setPointerCapture(id);}catch{}}try{map.setPointerCapture(e.pointerId);}catch{}}
  pointers.set(e.pointerId,p);
 });
 map.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;const p=point(e);if(!p)return;
  const before=pair(),old=pointers.get(e.pointerId);
  if(!drag&&Math.hypot(p.x-old.x,p.y-old.y)<5)return;
  if(!drag||!map.hasPointerCapture(e.pointerId)){try{map.setPointerCapture(e.pointerId);}catch{}}
  drag=true;blockClick=true;map.style.cursor='grabbing';pointers.set(e.pointerId,p);
  const after=pair();panX+=after.x-before.x;panY+=after.y-before.y;
  if(before.d>4&&after.d>4)zoomBy(before.d/after.d,after.x,after.y);
  clampPan();schedule();
 });
 function finish(e){if(!pointers.delete(e.pointerId))return;if(!pointers.size){drag=false;map.style.cursor='grab';}}
 for(const name of ['pointerup','pointercancel','lostpointercapture'])map.addEventListener(name,finish);
 map.addEventListener('pointerleave',e=>{if(!map.hasPointerCapture(e.pointerId))finish(e);});
 map.addEventListener('click',e=>{
  if(blockClick&&e.detail!==0){e.stopImmediatePropagation();blockClick=false;return;}
  if(displayPoint||preciseFallback){e.stopImmediatePropagation();return;}if(typeof pointSelection!=='function'||(!pointOnly&&e.target.closest('[data-map-name]'))||!read().city)return;if(pointOnly)e.stopImmediatePropagation();
  const p=point(e),coordinates=p&&invert?.(p);
  if(!coordinates||!coordinates.every(Number.isFinite))return;
  const [latitude,longitude]=coordinates;
  if(latitude<24||latitude>41||longitude<43||longitude>65)return;
  picked={latitude:+latitude.toFixed(5),longitude:+longitude.toFixed(5)};
  pointDone.hidden=false;draw();
 },true);

 function selected(){const v=read();return idx.find(v.province,v.city);}
 function choose(province,city,neighborhood='',radiusKm=0){
  const c=idx.find(province,city);if(!c)return;
  const n=c[5].find(x=>geoName(x[0])===geoName(neighborhood));const actual=n?n[0]:'';
  if(registration)radiusKm=0;
  const scope=radiusKm?idx.scopedRange(province,city,actual,Number(radiusKm)):{};
  onChoose({province,city,neighborhood:actual,neighborhoodNames:c[5].map(x=>x[0]),...(radiusKm?{radiusKm:Number(radiusKm),...scope}:{})});
  sync(true);
 }
 function sync(redraw=false){
  if(dead)return;const v=read(),c=selected(),key=v.province+'|'+v.city;
  if(lastKey!==key){lastKey=key;zoom=1;panX=panY=0;picked=initial;pointFocus=!!initial&&pointOnly;initial=null;pointDone.hidden=!picked||!pointSelection;search.value='';manual.value='';}
  const q=geoName(search.value);area.replaceChildren();opt(area,'','همهٔ محله‌های شهر');
  for(const a of c?.[5]??[])if(!q||geoName(a[0]).includes(q)||a[0]===v.neighborhood)opt(area,a[0],a[0]);
  area.value=Array.from(area.options).some(o=>o.value===v.neighborhood)?v.neighborhood:'';
  search.disabled=area.disabled=!c||!c[5].length;manual.disabled=manualApply.disabled=!v.city;manual.value=v.neighborhood||'';radius.disabled=!c||!!v.neighborhood&&!c[5].some(i=>geoName(i[0])===geoName(v.neighborhood));radius.value=String(v.radiusKm||0);
  note.textContent=!v.city?'روی یک شهر در نقشه بزن یا استان و شهر را از فهرست بالا انتخاب کن.':!c?'مختصات معتبر این شهر در مرجع فعلی موجود نیست؛ جستجوی معمول شهر همچنان فعال است.':c[5].length?'نقاط، مرکز تقریبی محدوده‌های عمومی هستند؛ مرز رسمی محله یا آدرس اشخاص نیستند. آگهی‌های بدون محله با برچسب جدا نمایش داده می‌شوند.':'محله‌های معتبر این شهر در مرجع فعلی موجود نیستند؛ جستجو در سطح شهر فعال است.';
  if(preciseFallback)note.textContent='نقشه خیابانی دریافت نشد؛ برای انتخاب دقیق بعداً دوباره تلاش کن. ثبت با استان و شهر همچنان ممکن است.';
  else if(pointSelection||displayPoint)note.textContent='نقشه شماتیک است و خیابان و پلاک را نشان نمی‌دهد.';
  else if(registration)note.textContent='با لمس شهر و محله، محل عمومی کسب‌وکار انتخاب می‌شود. نقشه شماتیک است و آدرس دقیق یا مختصات GPS ذخیره نمی‌شود.';
  else if(v.radiusKm)note.textContent+=' نتایج شعاع بر اساس مراکز شهر و محله تقریبی است؛ آگهی فاقد محله با برچسب موقعیت تقریبی می‌ماند.';
  if(redraw)draw();
 }
 function draw(){
  if(dead)return;map.replaceChildren();const v=read(),c=selected(),prov=idx.cities.filter(i=>!v.province||i[0]===v.province);
  let center,span;
  if(c){center=idx.anchor(v.province,v.city,v.neighborhood)||c.slice(2,4);span=Math.max(6,Number(v.radiusKm||0)*1.25, c[5].length?8:18)*zoom;}
  else if(v.province&&prov.length){const lats=prov.map(x=>x[2]),lons=prov.map(x=>x[3]);center=[(Math.min(...lats)+Math.max(...lats))/2,(Math.min(...lons)+Math.max(...lons))/2];span=Math.max(40,(Math.max(...lats)-Math.min(...lats))*70,(Math.max(...lons)-Math.min(...lons))*65)*zoom;}
  else{center=[32.5,53.7];span=1080*zoom;}
  if((displayPoint||pointFocus)&&picked){center=[picked.latitude,picked.longitude];span=8*zoom;}
  const cos=Math.cos(center[0]*Math.PI/180),scale=149/span;
  const pos=(lat,lon)=>[210+panX+(lon-center[1])*111*cos*scale,160+panY-(lat-center[0])*111*scale];
  invert=p=>[center[0]+(160+panY-p.y)/(111*scale),center[1]+(p.x-210-panX)/(111*cos*scale)];
  map.append(svg(doc,'rect',{x:0,y:0,width:420,height:320,rx:14,fill:'#e8f4f4'}));
  for(const ring of idx.outline){const coords=ring.map(([lo,la])=>pos(la,lo));const d=coords.map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join('')+'Z';map.append(svg(doc,'path',{d,fill:'#f7f5ea',stroke:'#9baea6','stroke-width':1.2,'vector-effect':'non-scaling-stroke'}));}
  for(let i=40;i<420;i+=60)map.append(svg(doc,'path',{d:'M'+i+' 0V320',stroke:'#9fbdba','stroke-opacity':'.18','stroke-width':1}));
  for(let i=35;i<320;i+=60)map.append(svg(doc,'path',{d:'M0 '+i+'H420',stroke:'#9fbdba','stroke-opacity':'.18','stroke-width':1}));
  if(c&&v.radiusKm){const [x,y]=pos(...(idx.anchor(v.province,v.city,v.neighborhood)||c.slice(2,4)));map.append(svg(doc,'circle',{cx:x,cy:y,r:v.radiusKm*scale,fill:'#1b936320',stroke:'#187854','stroke-width':2,'stroke-dasharray':'7 5'}));}
  let points=[];
  if(c){points=idx.cities.filter(x=>kmBetween(center,x.slice(2,4))<=span*2).map(i=>({i,name:i[1],pt:i.slice(2,4),area:false,selected:i===c&&!v.neighborhood}));
   points.push(...c[5].map(a=>({i:c,name:a[0],pt:a.slice(1,3),area:true,selected:geoName(v.neighborhood)===geoName(a[0])})));
  }else if(v.province)points=prov.map(i=>({i,name:i[1],pt:i.slice(2,4),area:false,selected:false}));
  else{
   // National overview: one mapped city from each province and show all provincial cities after selection.
   const by=new Map();for(const i of idx.cities){const prior=by.get(i[0]);if(!prior||kmBetween(i.slice(2,4),center)<kmBetween(prior.slice(2,4),center))by.set(i[0],i);}
   points=[...by.values()].map(i=>({i,name:i[0],pt:i.slice(2,4),area:false,provinceOnly:true,selected:false}));
  }
  points=points.map(p=>({...p,xy:pos(...p.pt)})).filter(p=>p.xy[0]>=18&&p.xy[0]<=402&&p.xy[1]>=18&&p.xy[1]<=302).sort((a,b)=>Number(b.selected)-Number(a.selected)||Number(b.area)-Number(a.area)||kmBetween(center,a.pt)-kmBetween(center,b.pt)).slice(0,200);
  const occupied=[];
  for(const p of points){const [x,y]=p.xy,group=svg(doc,'g',{role:'button',tabindex:'0','aria-label':p.provinceOnly?'استان '+p.name:(p.area?'محله ':'شهر ')+p.name,'data-map-name':p.name});group.style.cursor='pointer';
   group.append(svg(doc,'circle',{cx:x,cy:y,r:22,fill:'transparent'}),svg(doc,'circle',{cx:x,cy:y,r:p.selected?8:p.area?5:6,fill:p.selected?'#126442':p.area?'#339475':'#4878aa',stroke:'white','stroke-width':1.6}));
   if(p.selected||!occupied.some(o=>Math.abs(o[0]-x)<91&&Math.abs(o[1]-y)<26)){const t=svg(doc,'text',{x,y:y-12,'text-anchor':'middle','font-size':14,fill:'#193e38',stroke:'#fff','stroke-width':3,'paint-order':'stroke',direction:'rtl'});t.textContent=p.name;group.append(t);occupied.push([x,y]);}
   const action=()=>{if(pointOnly||displayPoint)return;if(p.provinceOnly){onChoose({province:p.i[0],city:''});sync(true);}else choose(p.i[0],p.i[1],p.area?p.name:'',v.radiusKm||0);};group.addEventListener('click',action);group.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();action();}});map.append(group);
  }
  if(picked){const [x,y]=pos(picked.latitude,picked.longitude);map.append(svg(doc,'circle',{cx:x,cy:y,r:8,fill:'#b52544',stroke:'#fff','stroke-width':3,'pointer-events':'none','data-map-point':''}));}
  mapLabel.textContent=(v.neighborhood||v.city||v.province||'ایران')+(v.radiusKm?' • شعاع تقریبی '+v.radiusKm+' کیلومتر':'')+(pointOnly||displayPoint?' • نقشهٔ شماتیک':' • نقشهٔ شماتیک، بدون نمایش آدرس شخصی');
  const scaleKm=Math.max(1,Math.round(span/3));const x=18,y=300;map.append(svg(doc,'path',{d:'M'+x+' '+y+'h'+(scaleKm*scale)+'m0 -4v8M'+x+' '+(y-4)+'v8',stroke:'#23483f','stroke-width':2}));const scaleLabel=svg(doc,'text',{x,y:y-9,'font-size':11,fill:'#23483f',direction:'ltr','text-anchor':'start'});scaleLabel.textContent=scaleKm+' km';map.append(scaleLabel);
 }
 function locate(){
  if(!navigator.geolocation){status.textContent='موقعیت مکانی در این مرورگر در دسترس نیست؛ شهر را دستی انتخاب کن.';return;}
  if(pointOnly||displayPoint)return;
  const id=++generation;near.disabled=true;status.textContent='پس از اجازهٔ شما، فقط نزدیک‌ترین شهر عمومی روی همین دستگاه پیدا می‌شود.';
  navigator.geolocation.getCurrentPosition(result=>{
   if(dead||generation!==id)return;near.disabled=false;
   // Raw lat/lon live only inside this callback. Snap to a public city, discard coordinates.
   const {latitude,longitude}=result.coords;if(!Number.isFinite(latitude)||!Number.isFinite(longitude)){status.textContent='موقعیت معتبر دریافت نشد.';return;}
   const point=[Math.round(latitude*50)/50,Math.round(longitude*50)/50],closest=idx.nearest(point);
   if(!closest||closest.distance>80){status.textContent='موقعیت در محدوده شهرهای شناخته‌شده ایران نیست؛ دستی انتخاب کن.';return;}
   const [p,c]=closest.city;choose(p,c,'',registration?0:20);status.textContent='محدوده تقریبی نزدیک '+c+' انتخاب شد؛ موقعیت دقیق شما ارسال یا ذخیره نشد.';
  },()=>{if(!dead&&generation===id){near.disabled=false;status.textContent='اجازه یا موقعیت دریافت نشد؛ انتخاب دستی همچنان فعال است.';}},{enableHighAccuracy:false,timeout:12000,maximumAge:0});
 }
 search.oninput=()=>sync(false);area.onchange=()=>{const v=read();choose(v.province,v.city,area.value,Number(radius.value));};radius.onchange=()=>{const v=read();choose(v.province,v.city,area.value,Number(radius.value));};
 sync(true);
 return Object.assign(()=>{dead=true;generation++;if(frame)cancelAnimationFrame(frame);pointers.clear();root.replaceChildren();},{refresh:()=>sync(true)});
}
/** Exact street preview for visual navigation only. Existing city/area filters remain approximate. */
export async function mountGeographyMap(root,options={}){
 const {read,registration=false,pointSelection,onPointConfirm}=options;
 // Preserve existing explicit point picker contract; precise persistence has a separate schema-gated release.
 if(options.pointOnly||options.displayPoint||typeof pointSelection==='function')return mountSchematicMap(root,options);
 const doc=root.ownerDocument;
 const preview=doc.createElement('div'),legacy=doc.createElement('div'),details=doc.createElement('details'),summary=doc.createElement('summary'),notice=doc.createElement('p');
 summary.textContent=registration?'انتخاب شهر و محله':'فیلتر شهر، محله و محدوده تقریبی';
 notice.className='pelak-location-note';notice.textContent=registration?'نقشه خیابانی فقط برای مشاهده است؛ فعلاً تنها استان و شهر یا محله ثبت می‌شوند.':'پین را روی موقعیت قرار بده. آگهی‌های دارای موقعیت دقیق بر اساس فاصله، و سایر آگهی‌ها بر اساس محدوده تقریبی نمایش داده می‌شوند.';
 details.append(summary,legacy);details.open=false;root.replaceChildren(preview,notice,details);
 let active=true,street=null,loading=false,generation=0,fallback=null,fallbackTask=null,manualOpen=false;
 let lastKey='';const locationKey=()=>{const v=read?.()??{};return [v.province,v.city,v.neighborhood].join('|');};
 // The old schematic must never be shown or even constructed on the normal
 // street-map startup path. An explicit expansion or actual failure mounts it.
 async function ensureFallback(){
  if(!active||!details.open||fallback)return;
  if(fallbackTask)return fallbackTask;
  legacy.textContent='در حال آماده‌سازی نقشه ساده…';
  fallbackTask=(async()=>{try{const next=await mountSchematicMap(legacy,options);if(!active){next?.();return;}fallback=next;fallback?.refresh?.();}
   catch{if(active)legacy.textContent='نقشه ساده دریافت نشد؛ برای تلاش دوباره این بخش را ببند و باز کن.';}
   finally{fallbackTask=null;}})();
  return fallbackTask;
 }
 summary.addEventListener('click',()=>{manualOpen=!details.open;});
 details.addEventListener('toggle',()=>{if(details.open)void ensureFallback();});
 async function tryStreet(){
  if(!active||loading)return;
  loading=true;const epoch=++generation;lastKey=locationKey();
  if(!manualOpen)details.open=false;
  preview.textContent='در حال آماده‌سازی نقشه خیابانی…';
  let ok=null;
  try{
   const idx=await getIndex(),v=read?.()??{},c=idx.find(v.province,v.city);
   const p=idx.cities.filter(x=>x[0]===v.province);
   const existing=!registration&&v.searchPoint&&Number.isFinite(v.searchPoint.latitude)&&Number.isFinite(v.searchPoint.longitude)?v.searchPoint:null;
   const center=existing?[existing.latitude,existing.longitude]:idx.anchor(v.province,v.city,v.neighborhood)||(p.length?[p.reduce((sum,x)=>sum+x[2],0)/p.length,p.reduce((sum,x)=>sum+x[3],0)/p.length]:[32.5,53.7]);
   const mod=await import('./pelak-street-point-map.mjs?v=5');
   if(!active||!preview.isConnected){loading=false;return;}
   const confirm=point=>{
    if(!active||epoch!==generation||registration)return;
    const nearest=idx.nearest([point.latitude,point.longitude]);
    if(!nearest||nearest.distance>80){notice.textContent='موقعیت نزدیک شهرهای شناخته‌شده نیست؛ شهر یا نقطه دیگری انتخاب کن.';return;}
    const [province,city]=nearest.city,prior=read?.()??{},radiusKm=[5,10,20,50,100].includes(Number(prior.radiusKm))?Number(prior.radiusKm):5;
    if(options.registry&&!options.registry.cities(province).includes(city)){notice.textContent='شهر این موقعیت در فهرست موجود نیست؛ شهر یا نقطه دیگری انتخاب کن.';return;}
    const range=idx.scopedRangeAt(province,city,[point.latitude,point.longitude],radiusKm);
    const next={province,city,neighborhood:'',radiusKm,...range,searchPoint:{...point}};
    options.onChoose?.(next);notice.textContent='موقعیت انتخاب شد؛ آگهی‌های بدون مختصات با محدوده تقریبی نمایش داده می‌شوند.';
    lastKey=locationKey();onPointConfirm?.(next);
   };
   ok=await mod.mountStreetPointMap(preview,{center,initialPoint:existing,read,previewOnly:registration,pointSelection:registration?null:confirm,confirmLabel:'تأیید موقعیت',startZoom:c?14:v.province?9:5,onFallback:()=>{if(active&&epoch===generation)showFallback();}});
  }catch{}
  loading=false;
  if(!active||epoch!==generation){ok?.();return;}
  street=ok;
  if(lastKey!==locationKey()){street?.();street=null;void tryStreet();return;}
  if(!ok)showFallback();
 }
 function showFallback(){
  if(!active)return;street=null;preview.replaceChildren();details.open=true;
  const msg=doc.createElement('p');msg.className='pelak-location-note';msg.textContent='نقشه خیابانی دریافت نشد؛ انتخاب شهر و محله همچنان فعال است.';
  const retry=doc.createElement('button');retry.type='button';retry.textContent='تلاش دوباره برای نقشه خیابانی';retry.onclick=tryStreet;preview.append(msg,retry);
  void ensureFallback();
 }
 void tryStreet();
 return Object.assign(()=>{active=false;generation++;street?.();fallback?.();root.replaceChildren();},{refresh:()=>{fallback?.refresh?.();if(lastKey!==locationKey()&&!loading){street?.();street=null;void tryStreet();}else street?.refresh?.();}});
}
