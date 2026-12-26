// Interactive, on-demand OSM standard tiles. No bulk/offline tile prefetch.
// Leaflet 1.9.4 served locally, tile source attribution always visible.
import {map as makeMap,tileLayer,marker as leafletMarker,divIcon} from './pelak-leaflet-1.9.4.mjs';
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
export async function mountStreetPointMap(root,{center,initialPoint,read,pointSelection,displayPoint=false,previewOnly=false,confirmLabel='ثبت و نمایش موقعیت',onFallback,startZoom=14}={}){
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
 const interactive=!displayPoint&&!previewOnly&&typeof pointSelection==='function';
 let disposed=false,marker=null,picked=initialPoint&&valid(initialPoint.latitude,initialPoint.longitude)?{latitude:initialPoint.latitude,longitude:initialPoint.longitude}:null;
 let selectedIntent=!!picked,moving=false,ready=false;
 let pendingFallback=false,resolveFirst,gpsEpoch=0,gpsPending=null,gpsTimer=0,centeringGPS=false;const first=new Promise(r=>resolveFirst=r);
 const map=makeMap(mapEl,{minZoom:5,maxZoom:19,maxBounds:bounds,maxBoundsViscosity:0.65,zoomControl:true,attributionControl:false,scrollWheelZoom:false,zoomAnimation:true,fadeAnimation:false,preferCanvas:false,worldCopyJump:false,keyboard:true,dragging:true,touchZoom:true,boxZoom:false}).setView(base,picked?16:startZoom);
 const done=btn(confirmLabel,()=>{syncPin();if(picked&&!done.disabled&&!disposed&&interactive)pointSelection({...picked});});done.className='pelak-geo-point-confirm';done.disabled=true;done.hidden=!interactive;
 const alt=btn('نقشه ساده',()=>{if(!disposed){dispose();onFallback?.();}});alt.hidden=true;
 const locate=btn('موقعیت من',locateDevice);locate.setAttribute('aria-label','موقعیت من');locate.disabled=true;
 if(!displayPoint&&(previewOnly||typeof pointSelection==='function'))controls.append(locate);
 controls.append(alt);
 panel.append(controls,mapEl,...(interactive?[done]:[]),status,credit);root.replaceChildren(panel);map.invalidateSize();
 const pinSvg='<svg xmlns="http://www.w3.org/2000/svg" width="34" height="42" viewBox="0 0 34 42" aria-hidden="true"><path fill="#147348" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" d="M17 40C13 34 3 23 3 17a14 14 0 1 1 28 0c0 6-10 17-14 23Z"/><circle cx="17" cy="16" r="5" fill="#fff"/></svg>';
 const pin=make('div');pin.className='pelak-street-center-pin';pin.setAttribute('aria-hidden','true');pin.style.cssText='position:absolute;left:50%;top:50%;transform:translate(-50%,-100%);width:34px;height:42px;z-index:650;pointer-events:none;filter:drop-shadow(0 2px 3px #10233f55)';pin.innerHTML=pinSvg;if(!displayPoint)mapEl.append(pin);
 if(displayPoint&&picked)marker=leafletMarker([picked.latitude,picked.longitude],{icon:divIcon({className:'pelak-street-published-pin',html:pinSvg,iconSize:[34,42],iconAnchor:[17,42]}),interactive:false,keyboard:false}).addTo(map);
 function cancelGPS(){gpsEpoch++;gpsPending=null;clearTimeout(gpsTimer);locate.disabled=false;}
 function locateDevice(){
  if(disposed||pendingFallback||displayPoint)return;
  const geo=doc.defaultView?.navigator?.geolocation;
  if(!geo){status.textContent='GPS در این مرورگر در دسترس نیست؛ موقعیت را دستی انتخاب کن.';return;}
  cancelGPS();const epoch=gpsEpoch;locate.disabled=true;selectedIntent=false;done.disabled=true;picked=null;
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
  cancelGPS();selectedIntent=true;syncPin();status.textContent='دقت GPS حدود '+Math.round(g.accuracy).toLocaleString('fa-IR')+' متر است. '+(previewOnly?'این نقطه ذخیره یا منتشر نمی‌شود.':'در صورت نیاز نقطه را جابه‌جا کن و سپس تأیید کن.')+'';
 }
 // The tip is fixed at the actual map center. Pan, pinch and tap position it;
 // there is no selection callback until the explicit confirm button is activated.
 function syncPin(){
  if(disposed||displayPoint)return;
  const c=map.getCenter(),precise=ready&&!moving&&selectedIntent&&map.getZoom()>=14&&valid(c.lat,c.lng)&&visibleStreetAt(c)&&!gpsPending;
  picked=precise?{latitude:+c.lat.toFixed(5),longitude:+c.lng.toFixed(5)}:null;
  done.disabled=!interactive||!precise;
 }
 // A successful tile elsewhere is not evidence that the tapped location is visible.
 function visibleStreetAt(latlng){
  const pt=map.latLngToContainerPoint(latlng),box=mapEl.getBoundingClientRect(),x=box.left+pt.x,y=box.top+pt.y;
  if(pt.x<0||pt.y<0||pt.x>=box.width||pt.y>=box.height)return false;
  return Array.from(mapEl.querySelectorAll('img.leaflet-tile-loaded')).some(img=>{
   if(!img.complete||!img.naturalWidth||!img.src.includes('/'+map.getZoom()+'/'))return false;
   const r=img.getBoundingClientRect();return x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom;
  });
 }
 function beginMove(){moving=true;done.disabled=true;}
 function endMove(){moving=false;syncPin();}
 function userMove(){if(centeringGPS||disposed||displayPoint)return;cancelGPS();selectedIntent=true;status.textContent='';}
 map.on('movestart zoomstart',beginMove);map.on('moveend zoomend',endMove);
 map.on('dragstart zoomstart',()=>{if(!centeringGPS)userMove();});
 mapEl.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','-','='].includes(e.key))userMove();});
 map.on('click',e=>{if(!disposed&&!pendingFallback&&!displayPoint){
  cancelGPS();if(!visibleStreetAt(e.latlng)){status.textContent='این بخش نقشه دریافت نشد؛ کمی صبر کن یا جای دیگری را انتخاب کن.';done.disabled=true;selectedIntent=false;picked=null;return;}
  selectedIntent=true;map.setView(e.latlng,map.getZoom(),{animate:false});syncPin();status.textContent=previewOnly?'نقطه فقط در پیش‌نمایش است و ذخیره یا منتشر نمی‌شود.':map.getZoom()<14?'برای انتخاب دقیق‌تر، نقشه را بزرگ‌نمایی کن.':'';
 }});
 // Browser HTTP cache is honored; no download or prefetch of off-screen tiles.
 const layer=tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{minZoom:5,maxZoom:19,noWrap:true,keepBuffer:0,updateWhenIdle:true,updateWhenZooming:false,bounds});
 let loaded=0,errors=0;
 layer.on('tileload',()=>{if(disposed)return;loaded++;resolveFirst(true);finishGPS();syncPin();});
 layer.on('tileerror',()=>{if(disposed)return;errors++;if(loaded){alt.hidden=false;status.textContent='بعضی بخش‌های نقشه دریافت نشد.';}});
 layer.on('load',()=>{if(!loaded&&errors)resolveFirst(false);});
 let timer=setTimeout(()=>resolveFirst(loaded>0),4200);layer.addTo(map);
 function dispose(){if(disposed)return;disposed=true;cancelGPS();clearTimeout(timer);map.remove();panel.remove();}
 const ok=await first;clearTimeout(timer);if(!ok){pendingFallback=true;dispose();return null;}
 ready=true;locate.disabled=false;syncPin();if(status.textContent==='در حال دریافت نقشه خیابانی…')status.textContent='';if(!displayPoint&&(previewOnly||typeof pointSelection==='function')&&!status.textContent)status.textContent=previewOnly?'نقشه خیابانی برای مشاهده موقعیت است؛ نقطه دقیق ذخیره نمی‌شود. موقعیت من با اجازه شما نقشه را متمرکز می‌کند.':'نقشه را جابه‌جا کن یا روی نقطه بزن تا نوک پین روی موقعیت دقیق قرار گیرد؛ سپس تأیید کن.';
 return Object.assign(dispose,{refresh:()=>{map.invalidateSize();syncPin();}});
}
