import {localityIndex,kmBetween,geoName} from './pelak-geography-core.mjs?v=1';
let promise;
const getIndex=()=>promise??=(fetch('/pelak-geography-data.json?v=1',{cache:'force-cache',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('نقشه دریافت نشد.');return r.json();}).then(localityIndex).catch(e=>{promise=null;throw e;}));
const NS='http://www.w3.org/2000/svg';
function svg(doc,tag,attrs={}){const n=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}
export async function mountGeographyMap(root,{read,onChoose,registry,registration=false}) {
 const doc=root.ownerDocument,idx=await getIndex();
 if(!root.isConnected)return ()=>{};
 const make=(tag,text)=>{const a=doc.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
 const btn=(text,action)=>{const a=make('button',text);a.type='button';a.onclick=action;return a;};
 const panel=make('div');panel.className='pelak-geo-panel';
 const controls=make('div'),near=btn('نزدیک من',locate),zoomOut=btn('−',()=>{zoom=Math.min(4,zoom*1.5);draw();}),zoomIn=btn('＋',()=>{zoom=Math.max(.25,zoom/1.5);draw();});
 zoomOut.setAttribute('aria-label','کوچک‌نمایی نقشه');zoomIn.setAttribute('aria-label','بزرگ‌نمایی نقشه');controls.className='pelak-geo-map-controls';
 const map=svg(doc,'svg',{viewBox:'0 0 420 320',role:'group','aria-label':'نقشه تعاملی شهرها و محله‌های شناخته‌شده'});map.classList.add('pelak-geo-map');
 const mapLabel=make('p'),note=make('p'),status=make('p');mapLabel.className='pelak-geo-caption';note.className='pelak-location-note';status.className='pelak-location-note';status.setAttribute('role','status');
 const search=make('input'),area=make('select'),radius=make('select'),manual=make('input'),manualApply=btn('انتخاب نام محله',()=>{const v=read(),n=manual.value.trim().slice(0,65);if(v.city&&n){onChoose({province:v.province,city:v.city,neighborhood:n,neighborhoodNames:selected()?.[5]?.map(x=>x[0])||[]});sync(true);status.textContent='نام محله انتخاب شد؛ اگر در نقشه ثبت نشده باشد، تطبیق فقط بر اساس نام اعلامی است.';}});manual.maxLength=65;manual.placeholder='نام محله‌ای که در فهرست نیست';manual.setAttribute('aria-label','نام محله دلخواه');search.type='search';search.placeholder='جستجوی محله';search.setAttribute('aria-label','جستجوی محله');area.setAttribute('aria-label','محله');radius.setAttribute('aria-label','شعاع جستجو');
 const label=(title,x)=>{const l=make('label',title);l.append(x);return l;};
 const opt=(target,value,text)=>{const o=make('option',text);o.value=String(value);target.append(o);};
 for(const n of [0,5,10,20,50,100])opt(radius,n,n?'شعاع '+n+' کیلومتر':'فقط شهر یا محلهٔ انتخابی');
 const attribution=make('div');attribution.className='pelak-geo-attribution';const a=make('a','GeoNames • CC BY 4.0'),b=make('a','Natural Earth');a.href='https://www.geonames.org/export/';b.href='https://www.naturalearthdata.com/about/terms-of-use/';for(const link of [a,b]){link.target='_blank';link.rel='noopener noreferrer';}attribution.append(a,doc.createTextNode(' | '),b);
 controls.append(near,zoomOut,zoomIn);panel.append(controls,map,mapLabel,label('محله (اختیاری)',search),area,label('محلهٔ دیگر (نام اعلامی)',manual),manualApply,...(registration?[]:[label('محدودهٔ جستجو',radius)]),status,note,attribution);root.replaceChildren(panel);
 let zoom=1,dead=false,generation=0,lastKey='';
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
  if(lastKey!==key){lastKey=key;zoom=1;search.value='';manual.value='';}
  const q=geoName(search.value);area.replaceChildren();opt(area,'','همهٔ محله‌های شهر');
  for(const a of c?.[5]??[])if(!q||geoName(a[0]).includes(q)||a[0]===v.neighborhood)opt(area,a[0],a[0]);
  area.value=Array.from(area.options).some(o=>o.value===v.neighborhood)?v.neighborhood:'';
  search.disabled=area.disabled=!c||!c[5].length;manual.disabled=manualApply.disabled=!v.city;manual.value=v.neighborhood||'';radius.disabled=!c||!!v.neighborhood&&!c[5].some(i=>geoName(i[0])===geoName(v.neighborhood));radius.value=String(v.radiusKm||0);
  note.textContent=!v.city?'روی یک شهر در نقشه بزن یا استان و شهر را از فهرست بالا انتخاب کن.':!c?'مختصات معتبر این شهر در مرجع فعلی موجود نیست؛ جستجوی معمول شهر همچنان فعال است.':c[5].length?'نقاط، مرکز تقریبی محدوده‌های عمومی هستند؛ مرز رسمی محله یا آدرس اشخاص نیستند. آگهی‌های بدون محله با برچسب جدا نمایش داده می‌شوند.':'محله‌های معتبر این شهر در مرجع فعلی موجود نیستند؛ جستجو در سطح شهر فعال است.';
  if(registration)note.textContent='با لمس شهر و محله، محل عمومی کسب‌وکار انتخاب می‌شود. نقشه شماتیک است و آدرس دقیق یا مختصات GPS ذخیره نمی‌شود.';
  else if(v.radiusKm)note.textContent+=' نتایج شعاع بر اساس مراکز شهر و محله تقریبی است؛ آگهی فاقد محله با برچسب موقعیت تقریبی می‌ماند.';
  if(redraw)draw();
 }
 function draw(){
  if(dead)return;map.replaceChildren();const v=read(),c=selected(),prov=idx.cities.filter(i=>!v.province||i[0]===v.province);
  let center,span;
  if(c){center=idx.anchor(v.province,v.city,v.neighborhood)||c.slice(2,4);span=Math.max(6,Number(v.radiusKm||0)*1.25, c[5].length?8:18)*zoom;}
  else if(v.province&&prov.length){const lats=prov.map(x=>x[2]),lons=prov.map(x=>x[3]);center=[(Math.min(...lats)+Math.max(...lats))/2,(Math.min(...lons)+Math.max(...lons))/2];span=Math.max(40,(Math.max(...lats)-Math.min(...lats))*70,(Math.max(...lons)-Math.min(...lons))*65)*zoom;}
  else{center=[32.5,53.7];span=1080*zoom;}
  const cos=Math.cos(center[0]*Math.PI/180),scale=149/span;
  const pos=(lat,lon)=>[210+(lon-center[1])*111*cos*scale,160-(lat-center[0])*111*scale];
  map.append(svg(doc,'rect',{x:0,y:0,width:420,height:320,rx:14,fill:'#e8f4f4'}));
  for(const ring of idx.outline){const coords=ring.map(([lo,la])=>pos(la,lo));const d=coords.map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join('')+'Z';map.append(svg(doc,'path',{d,fill:'#f7f5ea',stroke:'#9baea6','stroke-width':1.2,'vector-effect':'non-scaling-stroke'}));}
  for(let i=40;i<420;i+=60)map.append(svg(doc,'path',{d:'M'+i+' 0V320',stroke:'#9fbdba','stroke-opacity':'.18','stroke-width':1}));
  for(let i=35;i<320;i+=60)map.append(svg(doc,'path',{d:'M0 '+i+'H420',stroke:'#9fbdba','stroke-opacity':'.18','stroke-width':1}));
  if(c&&v.radiusKm){const [x,y]=pos(...center);map.append(svg(doc,'circle',{cx:x,cy:y,r:v.radiusKm*scale,fill:'#1b936320',stroke:'#187854','stroke-width':2,'stroke-dasharray':'7 5'}));}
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
   const action=()=>{if(p.provinceOnly){onChoose({province:p.i[0],city:''});sync(true);}else choose(p.i[0],p.i[1],p.area?p.name:'',v.radiusKm||0);};group.addEventListener('click',action);group.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();action();}});map.append(group);
  }
  mapLabel.textContent=(v.neighborhood||v.city||v.province||'ایران')+(v.radiusKm?' • شعاع تقریبی '+v.radiusKm+' کیلومتر':'')+' • نقشهٔ شماتیک، بدون نمایش آدرس شخصی';
  const scaleKm=Math.max(1,Math.round(span/3));const x=18,y=300;map.append(svg(doc,'path',{d:'M'+x+' '+y+'h'+(scaleKm*scale)+'m0 -4v8M'+x+' '+(y-4)+'v8',stroke:'#23483f','stroke-width':2}));const scaleLabel=svg(doc,'text',{x,y:y-9,'font-size':11,fill:'#23483f',direction:'ltr','text-anchor':'start'});scaleLabel.textContent=scaleKm+' km';map.append(scaleLabel);
 }
 function locate(){
  if(!navigator.geolocation){status.textContent='موقعیت مکانی در این مرورگر در دسترس نیست؛ شهر را دستی انتخاب کن.';return;}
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
 return Object.assign(()=>{dead=true;generation++;root.replaceChildren();},{refresh:()=>sync(true)});
}
