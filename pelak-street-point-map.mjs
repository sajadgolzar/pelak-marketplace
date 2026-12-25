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
export async function mountStreetPointMap(root,{center,initialPoint,read,pointSelection,displayPoint=false,onFallback,allowGPS,startZoom=14}={}){
 const doc=root.ownerDocument;const base=initialPoint&&valid(initialPoint.latitude,initialPoint.longitude)?[initialPoint.latitude,initialPoint.longitude]:center;
 if(!Array.isArray(base)||!valid(...base))return null;
 await style(doc);if(!root.isConnected)return null;
 const make=(tag,text)=>{const a=doc.createElement(tag);if(text)a.textContent=text;return a;};
 const btn=(text,action)=>{const a=make('button',text);a.type='button';a.onclick=action;return a;};
 const panel=make('div');panel.className='pelak-geo-panel';
 const controls=make('div');controls.className='pelak-geo-map-controls';
 const mapEl=make('div');mapEl.className='pelak-geo-map pelak-street-map';mapEl.setAttribute('aria-label','نقشه خیابانی OpenStreetMap');mapEl.style.height='min(400px,43vh)';mapEl.style.minHeight='248px';mapEl.style.touchAction='none';mapEl.style.direction='ltr';
 const status=make('p');status.className='pelak-location-note';status.setAttribute('role','status');
 const credit=make('div');credit.className='pelak-geo-attribution';const attribution=make('a','© OpenStreetMap contributors');attribution.href='https://www.openstreetmap.org/copyright';attribution.target='_blank';attribution.rel='noopener';credit.append(attribution);
 let disposed=false,marker=null,picked=initialPoint&&valid(initialPoint.latitude,initialPoint.longitude)?{latitude:initialPoint.latitude,longitude:initialPoint.longitude}:null;
 let pendingFallback=false,resolveFirst;const first=new Promise(r=>resolveFirst=r);
 const map=makeMap(mapEl,{minZoom:5,maxZoom:19,maxBounds:bounds,maxBoundsViscosity:0.65,zoomControl:true,attributionControl:false,scrollWheelZoom:false,zoomAnimation:true,fadeAnimation:false,preferCanvas:false,worldCopyJump:false,keyboard:true,dragging:true,touchZoom:true,boxZoom:false}).setView(base,picked?16:startZoom);
 const done=btn('ثبت و نمایش موقعیت',()=>{if(picked&&!disposed&&!displayPoint)pointSelection?.({...picked});});done.className='pelak-geo-point-confirm';done.hidden=displayPoint||!picked;
 const near=btn('موقعیت فعلی من',()=>{
  if(!navigator.geolocation){status.textContent='موقعیت در این مرورگر در دسترس نیست؛ روی نقشه انتخاب کن.';return;}
  near.disabled=true;status.textContent='در حال دریافت موقعیت…';
  navigator.geolocation.getCurrentPosition(({coords})=>{if(disposed)return;near.disabled=false;
   const {latitude,longitude,accuracy}=coords;
   if(!valid(latitude,longitude)||allowGPS?.(latitude,longitude)===false){status.textContent='موقعیت با شهر انتخابی سازگار نیست؛ روی نقشه انتخاب کن.';return;}
   choose(latitude,longitude);map.setView([latitude,longitude],17);status.textContent='دقت تقریبی '+Math.round(accuracy||0)+' متر؛ برای نمایش، ثبت موقعیت را بزن.';
  },()=>{if(!disposed){near.disabled=false;status.textContent='موقعیت دریافت نشد؛ روی نقشه انتخاب کن.';}},{enableHighAccuracy:true,maximumAge:0,timeout:12000});
 });
 const alt=btn('نقشه ساده',()=>{if(!disposed){const value=picked;dispose();onFallback?.(value);}});alt.hidden=true;
 if(!displayPoint)controls.append(near);controls.append(alt);
 panel.append(controls,mapEl,...(displayPoint?[]:[done]),status,credit);root.replaceChildren(panel);map.invalidateSize();
 function choose(latitude,longitude){if(!valid(latitude,longitude)||displayPoint)return;picked={latitude:+latitude.toFixed(5),longitude:+longitude.toFixed(5)};drawPin();done.hidden=false;}
 function drawPin(){if(!picked)return;if(marker)marker.setLatLng([picked.latitude,picked.longitude]);else marker=circleMarker([picked.latitude,picked.longitude],{radius:9,color:'#fff',weight:3,fillColor:'#147348',fillOpacity:1,interactive:false}).addTo(map);}
 drawPin();
 map.on('click',e=>{if(!disposed&&!pendingFallback&&!displayPoint){choose(e.latlng.lat,e.latlng.lng);status.textContent='';}});
 // Browser HTTP cache is honored; no download or prefetch of off-screen tiles.
 const layer=tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{minZoom:5,maxZoom:19,noWrap:true,keepBuffer:0,updateWhenIdle:true,updateWhenZooming:false,bounds});
 let loaded=0,errors=0;
 layer.on('tileload',()=>{if(disposed)return;loaded++;resolveFirst(true);});
 layer.on('tileerror',()=>{if(disposed)return;errors++;if(loaded){alt.hidden=false;status.textContent='بعضی بخش‌های نقشه دریافت نشد.';}});
 layer.on('load',()=>{if(!loaded&&errors)resolveFirst(false);});
 let timer=setTimeout(()=>resolveFirst(loaded>0),4200);layer.addTo(map);
 function dispose(){if(disposed)return;disposed=true;clearTimeout(timer);map.remove();panel.remove();}
 const ok=await first;clearTimeout(timer);if(!ok){pendingFallback=true;dispose();return null;}
 return Object.assign(dispose,{refresh:()=>map.invalidateSize()});
}
