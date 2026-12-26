// Interactive, on-demand OSM standard tiles. No bulk/offline tile prefetch.
// Leaflet 1.9.4 served locally, tile source attribution always visible.
import {map as makeMap,tileLayer,circleMarker} from './pelak-leaflet-1.9.4.mjs';
let stylePromise;
const bounds=[[24,43],[41,65]];
const valid=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=24&&lat<=41&&lon>=43&&lon<=65;
function style(doc){
 if(stylePromise)return stylePromise;
 stylePromise=new Promise((resolve,reject)=>{
  const link=doc.createElement('link');link.rel='stylesheet';link.href='/pelak-leaflet-1.9.4.css';
  let timer;const fail=()=>{clearTimeout(timer);link.remove();stylePromise=null;reject(Error('street map CSS'));};link.onload=()=>{clearTimeout(timer);resolve();};link.onerror=fail;timer=setTimeout(fail,4000);doc.head.append(link);
 });
 return stylePromise;
}
export async function mountStreetPointMap(root,{center,initialPoint,read,pointSelection,displayPoint=false,previewOnly=false,onFallback,startZoom=14}={}){
 const doc=root.ownerDocument;const base=initialPoint&&valid(initialPoint.latitude,initialPoint.longitude)?[initialPoint.latitude,initialPoint.longitude]:center;
 if(!Array.isArray(base)||!valid(...base))return null;
 await style(doc);if(!root.isConnected)return null;
 const make=(tag,text)=>{const a=doc.createElement(tag);if(text)a.textContent=text;return a;};
 const btn=(text,action)=>{const a=make('button',text);a.type='button';a.onclick=action;return a;};
 const panel=make('div');panel.className='pelak-geo-panel'+(!displayPoint?' pelak-street-picker':'');
 const controls=make('div');controls.className='pelak-geo-map-controls';
 const mapEl=make('div');mapEl.className='pelak-geo-map pelak-street-map';mapEl.setAttribute('aria-label','نقشه خیابانی OpenStreetMap');mapEl.style.height='min(400px,43vh)';mapEl.style.minHeight='248px';mapEl.style.touchAction='none';mapEl.style.direction='ltr';
 const status=make('p');status.className='pelak-location-note';status.setAttribute('role','status');status.textContent='در حال دریافت نقشه خیابانی…';
 const credit=make('div');credit.className='pelak-geo-attribution';const attribution=make('a','© OpenStreetMap contributors');attribution.href='https://www.openstreetmap.org/copyright';attribution.target='_blank';attribution.rel='noopener';credit.append(attribution);
 let disposed=false,marker=null,picked=initialPoint&&valid(initialPoint.latitude,initialPoint.longitude)?{latitude:initialPoint.latitude,longitude:initialPoint.longitude}:null;
 let pendingFallback=false,resolveFirst,gpsEpoch=0,gpsPending=null,gpsTimer=0,centeringGPS=false;const first=new Promise(r=>resolveFirst=r);
 const map=makeMap(mapEl,{minZoom:5,maxZoom:19,maxBounds:bounds,maxBoundsViscosity:0.65,zoomControl:true,attributionControl:false,scrollWheelZoom:false,zoomAnimation:true,fadeAnimation:false,preferCanvas:false,worldCopyJump:false,keyboard:true,dragging:true,touchZoom:true,boxZoom:false}).setView(base,picked?16:startZoom);
 const done=btn('ثبت و نمایش موقعیت',()=>{if(picked&&!done.hidden&&!disposed&&!displayPoint)pointSelection?.({...picked});});done.className='pelak-geo-point-confirm';done.hidden=true;
 const alt=btn('نقشه ساده',()=>{if(!disposed){dispose();onFallback?.();}});alt.hidden=true;
 const locate=btn('موقعیت من',locateDevice);locate.setAttribute('aria-label','موقعیت من');locate.disabled=true;
 if(!displayPoint&&(previewOnly||typeof pointSelection==='function'))controls.append(locate);
 controls.append(alt);
 panel.append(controls,mapEl,...(displayPoint||previewOnly?[]:[done]),status,credit);root.replaceChildren(panel);map.invalidateSize();
 function cancelGPS(){gpsEpoch++;gpsPending=null;clearTimeout(gpsTimer);locate.disabled=false;}
 function locateDevice(){
  if(disposed||pendingFallback||displayPoint)return;
  const geo=doc.defaultView?.navigator?.geolocation;
  if(!geo){status.textContent='GPS در این مرورگر در دسترس نیست؛ موقعیت را دستی انتخاب کن.';return;}
  cancelGPS();const epoch=gpsEpoch;locate.disabled=true;done.hidden=true;
  status.textContent='با اجازه شما، نقشه روی موقعیت دستگاه متمرکز می‌شود (ناحیه نقشه از OpenStreetMap دریافت می‌شود). '+(previewOnly?'نقطه فقط در همین پیش‌نمایش مشاهده می‌شود.':'انتخاب فقط با تأیید شما ثبت می‌شود.')+'';
  const fail=(message)=>{if(disposed||epoch!==gpsEpoch)return;cancelGPS();status.textContent=message;};
  try{geo.getCurrentPosition(({coords})=>{
   if(disposed||epoch!==gpsEpoch)return;
   const {latitude,longitude,accuracy}=coords;
   if(!valid(latitude,longitude)||!Number.isFinite(accuracy)||accuracy<0){fail('موقعیت معتبر در محدوده نقشه ایران دریافت نشد؛ دستی انتخاب کن.');return;}
   // Center only after explicit user action. Tile provider sees the displayed map area, not GPS data itself.
   const zoom=accuracy>100?15:18;
   centeringGPS=true;try{map.setView([latitude,longitude],zoom,{animate:false});}finally{centeringGPS=false;}
   if(accuracy>100){cancelGPS();status.textContent='دقت GPS حدود '+Math.round(accuracy).toLocaleString('fa-IR')+' متر است؛ روی نقشه موقعیت دقیق را دستی انتخاب کن.';return;}
   gpsPending={epoch,latitude,longitude,accuracy};status.textContent='در حال دریافت نقشه موقعیت شما…';
   gpsTimer=setTimeout(()=>fail('نقشه خیابانی این موقعیت دریافت نشد؛ موقعیت را دستی انتخاب کن یا دوباره تلاش کن.'),5500);
   finishGPS();
  },error=>fail(error?.code===1?'اجازه موقعیت داده نشد؛ می‌توانی دستی انتخاب کنی.':error?.code===3?'دریافت GPS زمان زیادی برد؛ دوباره تلاش کن یا دستی انتخاب کن.':'GPS در دسترس نیست؛ موقعیت را دستی انتخاب کن.'),{enableHighAccuracy:true,maximumAge:0,timeout:12000});}
  catch{fail('دریافت GPS ممکن نشد؛ موقعیت را دستی انتخاب کن.');}
 }
 function finishGPS(){
  const g=gpsPending;if(disposed||!g||g.epoch!==gpsEpoch||!visibleStreetAt({lat:g.latitude,lng:g.longitude}))return;
  cancelGPS();choose(g.latitude,g.longitude);status.textContent='دقت GPS حدود '+Math.round(g.accuracy).toLocaleString('fa-IR')+' متر است. '+(previewOnly?'این نقطه ذخیره یا منتشر نمی‌شود.':'در صورت نیاز نقطه را جابه‌جا کن و سپس تأیید کن.')+'';
 }
 function choose(latitude,longitude){if(!valid(latitude,longitude)||displayPoint)return;picked={latitude:+latitude.toFixed(5),longitude:+longitude.toFixed(5)};drawPin();done.hidden=previewOnly;}
 function drawPin(){if(!picked)return;if(marker)marker.setLatLng([picked.latitude,picked.longitude]);else marker=circleMarker([picked.latitude,picked.longitude],{radius:9,color:'#fff',weight:3,fillColor:'#147348',fillOpacity:1,interactive:false}).addTo(map);}
 drawPin();
 // A successful tile elsewhere is not evidence that the tapped location is visible.
 function visibleStreetAt(latlng){
  const pt=map.latLngToContainerPoint(latlng),box=mapEl.getBoundingClientRect(),x=box.left+pt.x,y=box.top+pt.y;
  if(pt.x<0||pt.y<0||pt.x>=box.width||pt.y>=box.height)return false;
  return Array.from(mapEl.querySelectorAll('img.leaflet-tile-loaded')).some(img=>{
   if(!img.complete||!img.naturalWidth||!img.src.includes('/'+map.getZoom()+'/'))return false;
   const r=img.getBoundingClientRect();return x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom;
  });
 }
 map.on('dragstart zoomstart',()=>{if(!centeringGPS&&locate.disabled&&!disposed){cancelGPS();status.textContent='موقعیت را دستی انتخاب کن.';}});
 map.on('click',e=>{if(!disposed&&!pendingFallback&&!displayPoint){
  cancelGPS();if(!visibleStreetAt(e.latlng)){status.textContent='این بخش نقشه دریافت نشد؛ کمی صبر کن یا جای دیگری را انتخاب کن.';return;}
  choose(e.latlng.lat,e.latlng.lng);status.textContent=previewOnly?'نقطه فقط در پیش‌نمایش است و ذخیره یا منتشر نمی‌شود.':'';
 }});
 // Browser HTTP cache is honored; no download or prefetch of off-screen tiles.
 const layer=tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{minZoom:5,maxZoom:19,noWrap:true,keepBuffer:0,updateWhenIdle:true,updateWhenZooming:false,bounds});
 let loaded=0,errors=0;
 layer.on('tileload',()=>{if(disposed)return;loaded++;resolveFirst(true);finishGPS();});
 layer.on('tileerror',()=>{if(disposed)return;errors++;if(loaded){alt.hidden=false;status.textContent='بعضی بخش‌های نقشه دریافت نشد.';}});
 layer.on('load',()=>{if(!loaded&&errors)resolveFirst(false);});
 let timer=setTimeout(()=>resolveFirst(loaded>0),4200);layer.addTo(map);
 function dispose(){if(disposed)return;disposed=true;cancelGPS();clearTimeout(timer);map.remove();panel.remove();}
 const ok=await first;clearTimeout(timer);if(!ok){pendingFallback=true;dispose();return null;}
 locate.disabled=false;if(status.textContent==='در حال دریافت نقشه خیابانی…')status.textContent='';if(!displayPoint&&(previewOnly||typeof pointSelection==='function')&&!status.textContent)status.textContent=previewOnly?'نقشه خیابانی برای مشاهده موقعیت است؛ نقطه دقیق ذخیره نمی‌شود. موقعیت من با اجازه شما نقشه را متمرکز می‌کند.':'برای یافتن موقعیت، روی «موقعیت من» بزن؛ ناحیه نقشه از OpenStreetMap دریافت می‌شود. ثبت فقط پس از تأیید شماست.';
 return Object.assign(dispose,{refresh:()=>map.invalidateSize()});
}
