// Public locality reference only. No user coordinates are stored, uploaded or returned from a listing.
export const geoName=s=>String(s??'').normalize('NFKC').replace(/[يىكأإ]/g,c=>({'ي':'ی','ى':'ی','ك':'ک','أ':'ا','إ':'ا'})[c]).replace(/[\p{M}\u0640]/gu,'').replace(/[\u200c\u200d\s-]+/g,' ').trim().replace(/^محله(?:ٔ|‌ی)?\s*/,'').replace(/\s/g,'');
export const kmBetween=(a,b)=>{if(!Array.isArray(a)||!Array.isArray(b)||[...a,...b].some(x=>!Number.isFinite(x)))return Infinity;const [la,lo,lb,lp]=[...a,...b].map(x=>x*Math.PI/180),h=Math.sin((lb-la)/2)**2+Math.cos(la)*Math.cos(lb)*Math.sin((lp-lo)/2)**2;return 6371*2*Math.asin(Math.min(1,Math.sqrt(h)));};
export function localityIndex(data){
 if(data?.version!==1||!Array.isArray(data.cities)||!Array.isArray(data.outline))throw Error('داده نقشه معتبر نیست.');
 const cities=data.cities.filter(i=>Array.isArray(i)&&i.length===6&&typeof i[0]==='string'&&typeof i[1]==='string'&&Number.isFinite(i[2])&&Number.isFinite(i[3])&&Array.isArray(i[5]));
 const byKey=new Map(cities.map(i=>[i[0]+'\0'+i[1],i]));
 const find=(province,city)=>byKey.get(province+'\0'+city)||null;
 const nearest=(point,province='')=>{let best=null,min=Infinity;for(const c of cities){if(province&&c[0]!==province)continue;const d=kmBetween(point,c.slice(2,4));if(d<min){best=c;min=d;}}return best?{city:best,distance:min}:null;};
 const anchor=(province,city,neighborhood='')=>{const c=find(province,city);if(!c)return null;const a=neighborhood&&c[5].find(i=>geoName(i[0])===geoName(neighborhood));return a?a.slice(1,3):c.slice(2,4);};
 const scopedRangeAt=(province,city,a,radiusKm)=>{
  const radius=Number(radiusKm);if(!a||![5,10,20,50,100].includes(radius))return {rangeCities:[],rangeAreas:[]};
  const items=cities.map(c=>{const d=kmBetween(a,c.slice(2,4)),inside=[],outside=[];for(const ar of c[5]){(kmBetween(a,ar.slice(1,3))<=radius?inside:outside).push(ar[0]);}return {c,d,inside,outside};})
   .filter(x=>x.d<=radius||x.inside.length||x.c[0]===province&&x.c[1]===city).sort((a,b)=>a.d-b.d).slice(0,180);
  return {rangeCities:items.map(x=>x.c.slice(0,2)),rangeAreas:items.filter(x=>x.inside.length||x.outside.length).map(x=>[x.c[0],x.c[1],x.inside,x.outside])};
 };
 const scopedRange=(province,city,neighborhood,radiusKm)=>scopedRangeAt(province,city,anchor(province,city,neighborhood),radiusKm);
 const range=(...args)=>scopedRange(...args).rangeCities;
 return {cities,outline:data.outline,find,nearest,anchor,range,scopedRange,scopedRangeAt};
}
function publicArea(row){
 if(typeof row?.neighborhood==='string'&&row.neighborhood.trim())return row.neighborhood;
 if(typeof row?.details!=='string'||row.details.length>10000)return '';
 try{const x=JSON.parse(row.details);if(!x||typeof x!=='object'||Array.isArray(x))return '';for(const k of ['محله','محلهٔ تقریبی','محله تقریبی','محدودهٔ تقریبی','محدوده تقریبی','محدودهٔ خدمت','محدوده خدمت'])if(typeof x[k]==='string'&&x[k].trim())return x[k];}catch{}
 return '';
}
// Existing listings often have only a city. Keep them available and explicitly distinguish unknown area.
export function exactGeoPoint(latitude,longitude){const a=Number(latitude),b=Number(longitude);return latitude!=null&&longitude!=null&&latitude!==''&&longitude!==''&&Number.isFinite(a)&&Number.isFinite(b)&&a>=24&&a<=41&&b>=43&&b<=65?[a,b]:null;}
export function withPublicPointFields(columns,location){return location?.searchPoint?columns==='*'||columns.includes('public_latitude')?columns:columns+',public_latitude,public_longitude':columns;}
export function geographicMatch(row,location){
 const center=exactGeoPoint(location?.searchPoint?.latitude,location?.searchPoint?.longitude),point=exactGeoPoint(row?.public_latitude,row?.public_longitude);
 if(center&&point&&[5,10,20,50,100].includes(Number(location.radiusKm)))return kmBetween(center,point)<=Number(location.radiusKm)?'exact':'outside';
 if(!location?.neighborhood&&!location?.radiusKm)return 'ordinary';
 if(location.radiusKm){
  const area=geoName(publicArea(row));if(!area)return 'city-only';
  const matches=(location.rangeAreas??[]).filter(x=>geoName(x[1])===geoName(row?.city));
  const inside=matches.some(x=>x[2].some(n=>geoName(n)===area));
  if(inside)return 'match';
  if(matches.length===1&&matches[0][3].some(n=>geoName(n)===area))return 'outside';
  return 'city-only';
 }
 const v=geoName(publicArea(row)),wanted=geoName(location.neighborhood);
 if(!v)return 'unknown';
 // Do not infer address or extract a precise position from descriptions.
 return v===wanted?'match':(location.neighborhoodNames??[]).some(n=>geoName(n)===v)?'outside':'unknown';
}
export function annotateGeography(node,row,location){
 const match=geographicMatch(row,location);if(match==='ordinary'||match==='outside'||!node?.ownerDocument||node.querySelector('.pelak-geography-badge'))return;
 const badge=node.ownerDocument.createElement('span');badge.className='pelak-geography-badge';
 badge.textContent=match==='exact'?'موقعیت دقیق در محدوده انتخابی':match==='match'?location.radiusKm?'محله در محدوده تقریبی':'محله مطابق جستجو':match==='unknown'?'محله نامشخص؛ نمایش بر اساس شهر':'مکان تقریبی در سطح شهر';
 (node.querySelector('.pelak-category-card-copy,.card-body,.pelak-card-main,.car-body')||node).append(badge);
}
