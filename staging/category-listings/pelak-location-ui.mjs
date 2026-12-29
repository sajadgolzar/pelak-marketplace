import {mountSearchableSelect} from './pelak-searchable-select.mjs';
import {annotateGeography,geographicMatch} from '../../pelak-geography-core.mjs';
import {createLocationRegistry,createLocationStore,normalizeLocation,applyLocationQuery,bindRegistrationLocation} from './pelak-location-core.mjs';
import provinces from './iran-provinces-cities.json';
const registry=createLocationRegistry(provinces);
// Browsing geography belongs to an intentional visit, not a remembered account/device preference.
// Reloads, direct/external entries and fresh tabs start nationwide; same-origin navigation and Back
// retain a deliberate choice for the visit. Exact search coordinates remain in memory only.
let storage;
const visitKey='pelakLocationVisitV1';
try{
 storage=window.sessionStorage;
 const kind=window.performance?.getEntriesByType?.('navigation')?.[0]?.type;
 const resume=kind==='back_forward'||(kind==='navigate'&&!!document.referrer&&new URL(document.referrer).origin===location.origin);
 if(!resume)storage.removeItem(visitKey);
}catch{storage=undefined;}
const store=createLocationStore(registry,storage,visitKey);const legacy=new WeakMap();
function bindSearchableRegistration(province,city){
 const picker=bindRegistrationLocation(registry,province,city);let pp=null,cp=null;
 const sync=()=>{pp?.sync();cp?.sync();};queueMicrotask(()=>{if(!province.isConnected||!city.isConnected)return;pp=mountSearchableSelect(province,{label:province.getAttribute('aria-label')||'استان'});cp=mountSearchableSelect(city,{label:city.getAttribute('aria-label')||'شهر'});sync();});
 return {setCity(...args){picker.setCity(...args);sync();},reset(){picker.reset();sync();},valid:picker.valid};
}

function bindCityInput(input){
 if(!input?.parentNode)return null;if(legacy.has(input))return legacy.get(input);
 const doc=input.ownerDocument,wrap=doc.createElement('div'),province=doc.createElement('select'),city=doc.createElement('select'),country=input.id==='city'?doc.getElementById('country'):null;
 wrap.className='pelak-registration-location';province.id=input.id+'Province';city.id=input.id+'Selection';
 const field=(title,a)=>{const label=doc.createElement('label'),name=doc.createElement('span'),star=doc.createElement('span');name.textContent=title.replace(/\s*\*\s*$/,'');star.textContent=' *';star.className='pelak-required-star';star.setAttribute('aria-hidden','true');name.append(star);label.htmlFor=a.id;a.setAttribute('aria-label',title);label.append(name,a);return label;};
 wrap.append(field('استان *',province),field('شهر *',city));input.after(wrap);
 const picker=bindSearchableRegistration(province,city);let domestic=null;
 const title=doc.querySelector('label[for="'+input.id+'"]');
 function sync(){
  const iran=!country||country.value==='ایران';
  if(domestic!==iran){domestic=iran;wrap.hidden=!iran;input.hidden=iran;province.required=city.required=iran;input.required=!iran;province.disabled=!iran;city.disabled=!iran||!province.value;if(title)title.hidden=iran;const guide=doc.getElementById('guide-city');if(country&&guide)guide.textContent=iran?'استان و شهر محل فعلی خودرو را از فهرست انتخاب کنید.':'شهر محل فعلی خودرو را وارد کنید.';}
  if(iran&&(input.value!==city.value||(!province.value&&input.value)))picker.setCity(input.value,province.value);
 }
 function write(){input.value=city.value;input.dispatchEvent(new Event('input',{bubbles:true}));}
 province.addEventListener('change',write);city.addEventListener('change',write);
 input.addEventListener('change',sync);
 country?.addEventListener('change',()=>{input.value='';picker.reset();sync();});
 input.form?.addEventListener('reset',()=>queueMicrotask(()=>{picker.reset();sync();}));
 function invalid(){sync();if(domestic&&!picker.valid())return !province.value?province:city;if(!domestic&&!input.value.trim())return input;return null;}
 const control={sync,invalid};legacy.set(input,control);sync();return control;
}
function legacyInvalid(id){const input=document.getElementById(id);return input?bindCityInput(input)?.invalid()??null:null;}
function syncLegacy(id){const input=document.getElementById(id);if(input)bindCityInput(input)?.sync();}
window.PelakLocation=Object.freeze({...store,applyQuery:applyLocationQuery,bindCityInput,bindRegistrationSelect:bindSearchableRegistration,legacyInvalid,syncLegacy,annotate:(node,row)=>annotateGeography(node,row,store.get()),matches:row=>geographicMatch(row,store.get())!=='outside'});
window.PelakSearchableSelect=mountSearchableSelect;document.dispatchEvent(new Event('pelak:searchable-select-ready'));
document.addEventListener('focusin',e=>{if(['city','pelakProfileCity'].includes(e.target?.id))syncLegacy(e.target.id);});
function mountRegistrationFields(){for(const id of ['city','pelakProfileCity'])syncLegacy(id);}
function mount(){
 mountRegistrationFields();
 if(document.getElementById('pelakLocationBar'))return;
 const header=document.querySelector('header.nav.pelak-premium-header')||document.querySelector('header');if(!header)return;
 const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
 const bar=el('div'),select=el('button'),label=el('span'),reset=el('button','همهٔ مناطق');bar.id='pelakLocationBar';bar.className='pelak-location-bar';select.type=reset.type='button';select.className='pelak-location-trigger';reset.className='pelak-location-reset';select.setAttribute('aria-haspopup','dialog');
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(icon.namespaceURI,'path');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');p.setAttribute('d','M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13zM12 12a3 3 0 1 0 0-6 3 3 0 1 0 0 6z');icon.append(p);select.append(icon,label);bar.append(select,reset);const initial=document.getElementById('pelakInitialLocationBar');if(initial)initial.replaceWith(bar);else header.after(bar);
 function paint(){const v=store.get();const full=v.city?[v.province,v.city,v.neighborhood,v.radiusKm?'شعاع '+v.radiusKm+' کیلومتر':''].filter(Boolean).join(' • '):v.province||'انتخاب استان و شهر';label.textContent=bar.closest('.pelak-compact-toolbar')?(v.city||v.province||'موقعیت'):full;select.title=full;select.setAttribute('aria-label','موقعیت مکانی: '+full);reset.hidden=!v.province;}
 reset.onclick=()=>store.set({});store.subscribe(v=>{paint();window.dispatchEvent(new CustomEvent('pelak:location-change',{detail:v}));});paint();if(store.get().province)queueMicrotask(()=>window.dispatchEvent(new CustomEvent('pelak:location-change',{detail:store.get()})));
 select.onclick=()=>{
  if(document.getElementById('pelakLocationDialog'))return;
  const dialog=el('dialog');dialog.id='pelakLocationDialog';dialog.dir='rtl';dialog.className='pelak-location-dialog';dialog.setAttribute('aria-labelledby','pelakLocationTitle');const title=el('h2','محدودهٔ جستجو'),close=el('button','بستن');title.id='pelakLocationTitle';close.type='button';close.onclick=()=>dialog.close();const province=el('select'),city=el('select');province.setAttribute('aria-label','استان');city.setAttribute('aria-label','شهر');let pp=null,cp=null;const note=el('p');note.className='pelak-location-note';const apply=el('button','نمایش آگهی‌ها');apply.type='button';apply.className='pelak-location-apply';
  const add=(target,key,text)=>{const o=el('option',text??key);o.value=key;target.append(o);};add(province,'','همهٔ مناطق');for(const p of registry.provinces)add(province,p);let chosen=store.get();province.value=chosen.province;
  function updateCities(keep=''){city.replaceChildren();add(city,'','همهٔ شهرهای استان');for(const c of registry.cities(province.value))add(city,c);city.disabled=!province.value;if(Array.from(city.options).some(o=>o.value===keep))city.value=keep;note.textContent=registry.state({province:province.value,city:city.value}).ambiguous?'ممکن است بعضی آگهی‌های قدیمیِ شهرهای هم‌نام به‌دقت تفکیک نشوند.':'';pp?.sync();cp?.sync();}
  let scope={...chosen},disposeMap=null,loadingMap=false;const mapRoot=el('section'),mapButton=el('button','انتخاب محله یا روی نقشه');mapButton.type='button';mapButton.className='pelak-map-launch';mapRoot.hidden=true;
  const read=()=>({...scope,province:province.value,city:city.value});
  const clearScope=()=>{scope={province:province.value,city:city.value};disposeMap?.refresh?.();};
  function onChoose(next){province.value=next.province;updateCities(next.city);scope={...next};}
  province.onchange=()=>{updateCities();clearScope();};city.onchange=()=>{note.textContent=registry.state({province:province.value,city:city.value}).ambiguous?'برخی آگهی‌های قدیمی شهرهای هم‌نام به‌دقت تفکیک نمی‌شوند.':'';clearScope();};updateCities(chosen.city);
  mapButton.onclick=async()=>{if(loadingMap)return;mapRoot.hidden=!mapRoot.hidden;if(mapRoot.hidden){mapButton.textContent='انتخاب محله یا روی نقشه';return;}mapButton.textContent='بستن نقشه';if(disposeMap){disposeMap.refresh();return;}loadingMap=true;mapRoot.textContent='در حال آماده‌سازی نقشه محلی…';try{const m=await import('/pelak-geography-map.mjs?v=7');if(!dialog.isConnected)return;disposeMap=await m.mountGeographyMap(mapRoot,{read,onChoose,registry,onPointConfirm:()=>{store.set(read());dialog.close();}});}catch{mapRoot.textContent='نقشه فعلاً در دسترس نیست؛ انتخاب استان و شهر همچنان قابل استفاده است.';}finally{loadingMap=false;}};
  apply.onclick=()=>{store.set(read());dialog.close();};const head=el('div');head.className='pelak-location-dialog-head';head.append(title,close);dialog.append(head,el('label','استان'),province,el('label','شهر'),city,note,mapButton,mapRoot,apply);document.body.append(dialog);pp=mountSearchableSelect(province,{label:'استان'});cp=mountSearchableSelect(city,{label:'شهر'});dialog.addEventListener('close',()=>{disposeMap?.();pp?.dispose();cp?.dispose();dialog.remove();select.focus();},{once:true});dialog.showModal();
  if(chosen.neighborhood||chosen.radiusKm)mapButton.click();};
 if(new URLSearchParams(location.search).get('pelakGeo')==='1')queueMicrotask(()=>{select.click();const u=new URL(location.href);u.searchParams.delete('pelakGeo');history.replaceState(null,'',u.pathname+u.search+u.hash);});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
