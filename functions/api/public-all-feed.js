// Anonymous first page only; the two streams match the existing unified search.
// No caller parameters, credentials, private records, signed URLs or persistent cache.
const ORIGIN='https://wzhnkciopeqdbnbknwun.supabase.co';
const KEY='sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d';
const ORIGINS=new Set(['https://pelakauto.ir','https://pelakauto.com']);
const CATEGORIES=['motor','parts','services','newspaper','other','car_wanted','property','jobs','lost_items','lost_documents','roommates'];
const CAR='id,user_id,title,make,model,trim,year,mileage_km,price,price_negotiable,currency,country,city,description,vehicle_status,listing_status,created_at,published_at,image_paths,expires_at,engine_cc,engine_power_hp,body_condition,technical_condition,comprehensive_insurance,third_party_insurance,seller_phone,seller_whatsapp,seller_contact_consent';
const CATALOG='id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,published_at,expires_at,storefront_id';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const stamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;
const time=x=>typeof x==='string'&&stamp.test(x)&&Number.isFinite(Date.parse(x));
function cmp(a,b){const ta=a.published_at===null?-Infinity:Date.parse(a.published_at),tb=b.published_at===null?-Infinity:Date.parse(b.published_at);if(ta!==tb)return ta>tb?-1:1;const frac=s=>(String(s||'').match(/\.(\d+)/)?.[1]||'').padEnd(9,'0');const fa=frac(a.published_at),fb=frac(b.published_at);if(fa!==fb)return fa>fb?-1:1;return a.id.toLowerCase()===b.id.toLowerCase()?0:a.id.toLowerCase()>b.id.toLowerCase()?-1:1;}
const safePaths=x=>x===null||Array.isArray(x)&&x.every(p=>typeof p==='string'&&p.length<=500&&!/^[a-z][a-z0-9+.-]*:|[\\?#]/i.test(p)&&p.split('/').every(s=>s.trim()&&s!=='.'&&s!=='..'));
function validRows(rows,kind,now){const limit=kind==='car'?13:25;if(!Array.isArray(rows)||rows.length>limit)return false;const seen=new Set();for(let i=0;i<rows.length;i++){const r=rows[i];if(!r||!uuid.test(String(r.id))||seen.has(String(r.id).toLowerCase())||!Object.hasOwn(r,'published_at')||(r.published_at!==null&&!time(r.published_at))||!Object.hasOwn(r,'expires_at')||(r.expires_at!==null&&(!time(r.expires_at)||Date.parse(r.expires_at)<=now))||!safePaths(kind==='car'?r.image_paths:r.photo_paths)||(kind==='car'?r.listing_status!=='published':!CATEGORIES.includes(r.category))||(i>0&&cmp(rows[i-1],r)>0))return false;seen.add(String(r.id).toLowerCase());}return true;}
function pick(row,fields){return Object.fromEntries(fields.split(',').filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]));}
export async function publicAllFeed(request,upstream=(url,options)=>fetch(url,options),now=new Date(),clock=()=>performance.now()){
 const start=clock(),origin=request.headers.get('Origin'),timings={};const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex','Vary':'Origin'};if(ORIGINS.has(origin))headers['Access-Control-Allow-Origin']=origin;
 const round=x=>Math.round(Math.max(0,Math.min(60000,x))/10)*10;const reply=(payload,status=200)=>{headers['Server-Timing']=['pelak_all;dur='+round(clock()-start),...Object.entries(timings).map(([k,v])=>'pelak_'+k+';dur='+round(v))].join(', ');return new Response(JSON.stringify(payload),{status,headers});};
 if(request.method!=='GET'||new URL(request.url).search)return reply({error:'unsupported request'},405);
 const snapshot=now.toISOString(),expiry='(expires_at.is.null,expires_at.gt.'+snapshot+')',order='published_at.desc.nullslast,id.desc';
 const endpoint=(path,params)=>{const u=new URL('/rest/v1/'+path,ORIGIN);u.search=new URLSearchParams(params);return u.toString();};
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),3400);const get=async(kind,url,body)=>{const t=clock();try{const res=await upstream(url,{method:body===undefined?'GET':'POST',redirect:'manual',signal:ctrl.signal,headers:{apikey:KEY,Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});if(!res.ok)throw Error('upstream');return await res.json();}finally{timings[kind]=clock()-t;}};
 try{
  const [property,car,catalog]=await Promise.all([
   get('property',endpoint('rpc/pelak_property_market_ready_v1',{}),{}),
   get('cars',endpoint('rpc/pelak_search_public_v1',{select:CAR,or:expiry,order,limit:'13'}),{p_filters:{}}),
   get('catalog',endpoint('pelak_category_public_listings',{select:CATALOG,category:'in.('+CATEGORIES.join(',')+')',or:expiry,order,limit:'25'}))
  ]);
  if(property!==true||!validRows(car,'car',now.getTime())||!validRows(catalog,'catalog',now.getTime()))return reply({error:'unavailable'},503);
  // Respect disclosure consent; do not broaden the already-public projection.
  const cars=car.map(row=>{const out=pick(row,CAR);if(out.seller_contact_consent!==true){out.seller_phone=null;out.seller_whatsapp=false;}return out;});
  return reply({v:1,snapshot,propertyReady:true,columns:CAR,categoryKey:[...CATEGORIES].sort().join('|'),car:cars,catalog:catalog.map(row=>pick(row,CATALOG))});
 }catch{return reply({error:'unavailable'},503)}finally{clearTimeout(timer);}
}
export const onRequestGet=({request})=>publicAllFeed(request);
