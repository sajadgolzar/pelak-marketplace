// Geographic selector: city names are derived from SCI 1404 data; see attribution.
export const normalizeLocation=value=>String(value??'').normalize('NFKC').replace(/[يك]/g,ch=>ch==='ي'?'ی':'ک').replace(/[\u200c\u200d\u0640]/g,' ').replace(/\s+/g,' ').trim();
const aliases={بندرانزلی:['بندر انزلی','انزلی','بندر‌انزلی','کارخانه فیبر ایران منطقه آزاد انزلی'],خشکبیجار:['خشک بیجار'],رضوانشهر:['رضوان شهر'],'صومعه سرا':['صومعه‌سرا','صومعهسرا'],'آستانه اشرفیه':['آستانه‌اشرفیه'],'آب بر':['آب‌بر']};
// Object key must be quoted when name has spaces.
export function createLocationRegistry(raw){
 const map=Object.fromEntries(Object.entries(raw).map(([k,v])=>[normalizeLocation(k),[...new Set(v.map(normalizeLocation))]]));
 const provinces=Object.keys(map).sort((a,b)=>a.localeCompare(b,'fa'));
 const occurrences=new Map();for(const p of provinces)for(const city of map[p])occurrences.set(city,(occurrences.get(city)||0)+1);
 function state(value){const province=normalizeLocation(value?.province),city=normalizeLocation(value?.city);if(!map[province])return {province:'',city:'',cities:[],ambiguous:false};if(city&&!map[province].includes(city))return {province,city:'',cities:cityNames(map[province]),ambiguous:map[province].some(c=>occurrences.get(c)>1)};const list=city?[city]:map[province];return {province,city,cities:cityNames(list),ambiguous:list.some(c=>occurrences.get(c)>1)};}
 function cityNames(list){return [...new Set(list.flatMap(city=>[city,...(aliases[city]||[])]))];}
 return {provinces,cities:province=>map[normalizeLocation(province)]||[],state};
}
export function createLocationStore(registry,storage,key='pelakLocationV1'){
 let current;try{current=registry.state(JSON.parse(storage?.getItem(key)||'null'));}catch{current=registry.state(null);}
 const listeners=new Set();return {get:()=>({...current,cities:[...current.cities]}),set(value){const next=registry.state(value);if(current.province===next.province&&current.city===next.city)return false;current=next;try{storage?.setItem(key,JSON.stringify({province:next.province,city:next.city}));}catch{}for(const fn of [...listeners])fn({...current,cities:[...current.cities]});return true;},subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);}};
}
export function applyLocationQuery(query,location,column='city'){return Array.isArray(location?.cities)&&location.cities.length?query.in(column,location.cities):query;}

// Registration controls are deliberately separate from the optional browsing filter.
export function bindRegistrationLocation(registry,province,city){
 const option=(parent,value,label=value)=>{const a=parent.ownerDocument.createElement('option');a.value=value;a.textContent=label;parent.append(a);};
 province.required=city.required=true;
 province.replaceChildren();option(province,'','انتخاب استان');
 for(const p of registry.provinces)option(province,p);
 function fill(selected=''){
  city.replaceChildren();option(city,'',province.value?'انتخاب شهر':'ابتدا استان را انتخاب کنید');
  for(const c of registry.cities(province.value))option(city,c);
  city.disabled=!province.value;
  city.value=registry.cities(province.value).includes(selected)?selected:'';
 }
 province.addEventListener('change',()=>fill());
 function setCity(value,preferred=''){
  const name=normalizeLocation(value);
  let matches=[];
  if(name)for(const p of registry.provinces)for(const c of registry.cities(p)){
   if(c===name||registry.state({province:p,city:c}).cities.some(alias=>normalizeLocation(alias)===name))matches.push([p,c]);
  }
  const match=matches.find(([p])=>p===preferred)||(matches.length===1?matches[0]:null);
  province.value=match?.[0]??'';fill(match?.[1]??'');
 }
 const valid=()=>!!province.value&&!!city.value&&registry.cities(province.value).includes(city.value);
 fill();
 return {setCity,reset:()=>setCity(''),valid};
}
