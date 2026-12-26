// Geographic selector: city names are derived from SCI 1404 data; see attribution.
export const normalizeLocation=value=>String(value??'').normalize('NFKC').replace(/[يك]/g,ch=>ch==='ي'?'ی':'ک').replace(/[\u200c\u200d\u0640]/g,' ').replace(/\s+/g,' ').trim();
const aliases={بندرانزلی:['بندر انزلی','انزلی','بندر‌انزلی','کارخانه فیبر ایران منطقه آزاد انزلی'],خشکبیجار:['خشک بیجار'],رضوانشهر:['رضوان شهر'],'صومعه سرا':['صومعه‌سرا','صومعهسرا'],'آستانه اشرفیه':['آستانه‌اشرفیه'],'آب بر':['آب‌بر']};
// Object key must be quoted when name has spaces.
export function createLocationRegistry(raw){
 const map=Object.fromEntries(Object.entries(raw).map(([k,v])=>[normalizeLocation(k),[...new Set(v.map(normalizeLocation))]]));
 const provinces=Object.keys(map).sort((a,b)=>a.localeCompare(b,'fa'));
 const occurrences=new Map();for(const p of provinces)for(const city of map[p])occurrences.set(city,(occurrences.get(city)||0)+1);
 function state(value){
 const province=normalizeLocation(value?.province),requested=normalizeLocation(value?.city);if(!map[province])return {province:'',city:'',cities:[],ambiguous:false};
 const city=map[province].includes(requested)?requested:'';
 const neighborhood=city?normalizeLocation(value?.neighborhood).slice(0,65):'';
 const radiusKm=city&&[5,10,20,50,100].includes(Number(value?.radiusKm))?Number(value.radiusKm):0;
 const rangeCities=radiusKm&&Array.isArray(value?.rangeCities)?value.rangeCities.slice(0,180).filter(x=>Array.isArray(x)&&x.length===2&&map[normalizeLocation(x[0])]?.includes(normalizeLocation(x[1]))).map(x=>[normalizeLocation(x[0]),normalizeLocation(x[1])]):[];
 // Range is anchored at a public city/locality; never trust raw coordinates or arbitrary SQL filter values.
 const list=city?[city,...rangeCities.map(x=>x[1])]:map[province];
 const result={province,city,cities:cityNames(list),ambiguous:list.some(c=>occurrences.get(c)>1)};
 if(neighborhood){result.neighborhood=neighborhood;if(Array.isArray(value.neighborhoodNames))result.neighborhoodNames=value.neighborhoodNames.slice(0,500).filter(n=>typeof n==='string'&&n.length<=65);}
 if(radiusKm&&rangeCities.length){
  result.radiusKm=radiusKm;result.rangeCities=rangeCities;
  const p=value?.searchPoint,a=Number(p?.latitude),b=Number(p?.longitude);if(p&&p.latitude!=null&&p.longitude!=null&&Number.isFinite(a)&&Number.isFinite(b)&&a>=24&&a<=41&&b>=43&&b<=65)result.searchPoint={latitude:+a.toFixed(5),longitude:+b.toFixed(5)};
  const allowed=new Set(rangeCities.map(x=>x.join('\0')));
  if(Array.isArray(value.rangeAreas))result.rangeAreas=value.rangeAreas.slice(0,180).filter(x=>Array.isArray(x)&&x.length===4&&allowed.has([x[0],x[1]].join('\0'))).map(([p,c,yes,no])=>[p,c,...[yes,no].map(a=>Array.isArray(a)?a.slice(0,500).filter(n=>typeof n==='string'&&n.length<=65):[])]);
 }
 return result;
 }
 function cityNames(list){return [...new Set(list.flatMap(city=>[city,...(aliases[city]||[])]))];}
 return {provinces,cities:province=>map[normalizeLocation(province)]||[],state};
}
export function createLocationStore(registry,storage,key='pelakLocationV1'){
 let current;try{current=registry.state({...JSON.parse(storage?.getItem(key)||'null'),searchPoint:undefined});}catch{current=registry.state(null);}
 const listeners=new Set();const copy=()=>({...current,cities:[...current.cities],...(current.searchPoint?{searchPoint:{...current.searchPoint}}:{}),...(current.neighborhoodNames?{neighborhoodNames:[...current.neighborhoodNames]}:{}),...(current.rangeCities?{rangeCities:current.rangeCities.map(x=>[...x]),rangeAreas:current.rangeAreas?.map(x=>[x[0],x[1],[...x[2]],[...x[3]]])}:{})});
 return {get:copy,set(value){const next=registry.state(value);if(JSON.stringify(current)===JSON.stringify(next))return false;current=next;
 // Only chosen public place names are persisted. GPS readings and device accuracy never enter this store.
 try{storage?.setItem(key,JSON.stringify({province:next.province,city:next.city,neighborhood:next.neighborhood,neighborhoodNames:next.neighborhoodNames,radiusKm:next.radiusKm,rangeCities:next.rangeCities,rangeAreas:next.rangeAreas}));}catch{}for(const fn of [...listeners])fn(copy());return true;},subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);}};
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
