/* Anonymous read-only SSR and sitemap for approved marketplace projections. */
const SITE='https://pelakauto.ir';
const API='https://wzhnkciopeqdbnbknwun.supabase.co';
const KEY='sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const META=Object.freeze({
 services:['خدمات','/services/',['شرح خدمات','محدودهٔ خدمت']],
 motor:['موتورسیکلت','/motorcycles/',['مدل','مدل موردنظر','سال ساخت','حدود سال ساخت','کارکرد (کیلومتر)','توضیحات']],
 property:['املاک','/property/',['نوع معامله','نوع درخواست خرید یا اجاره','نوع ملک','محله','متراژ (متر مربع)','تعداد اتاق','سال ساخت','طبقه','پارکینگ','آسانسور','انباری','مبلغ رهن یا ودیعه (تومان)','اجاره ماهانه (تومان)','توضیحات ملک']],
 parts:['لوازم یدکی','/parts/',['نام قطعه','سازگار با چه خودرویی؟','وضعیت قطعه','وضعیت موردنظر','توضیحات']],
 car_wanted:['درخواست خرید خودرو','/wanted-cars/',['برند و مدل موردنظر','حدود سال ساخت','توضیحات']],
 business:['کسب‌وکار','/businesses/',[]],
 newspaper:['آگهی روزنامه‌ای','/newspaper/',['متن آگهی']],
 jobs:['فرصت شغلی','/newspaper/',['نام کارفرما','نوع همکاری','شیوهٔ کار','شرح موقعیت']],
 lost_items:['گمشده و پیداشده','/newspaper/',['وضعیت','نوع وسیله']],
 lost_documents:['مدارک مفقودی','/newspaper/',['نوع مدرک']],
 roommates:['هم‌خانه','/newspaper/',['نوع درخواست']]
});
const NOINDEX=new Set(['lost_items','lost_documents','roommates']);
const SHOP_CATEGORIES=new Set(['business','motor','parts','property']);
const AD_CATEGORIES=new Set(Object.keys(META).filter(k=>k!=='business'));
const PAPER_SECTIONS=new Set(['jobs','lost_items','lost_documents','roommates']);
const TABLES={ad:'pelak_category_public_listings',shop:'pelak_public_category_storefronts'};
const META_FIELDS={ad:'id,category,intent,storefront_id,published_at,expires_at',shop:'id,category,published_at'};
const DISPLAY_FIELDS={ad:'title,city,details,amount_toman',shop:'name,city,neighborhood,description'};
const HTML_HEADERS={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'};
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const clean=(s,n=180)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim().slice(0,n):'';
const digits=new Intl.NumberFormat('fa-IR');
const published=(r,now)=>Number.isFinite(Date.parse(r.published_at))&&Date.parse(r.published_at)<=now;
const utcTime=ms=>new Date(ms).toISOString();
const pathFor=(kind,id)=>'/market/'+kind+'/'+id.toLowerCase()+'/';
const validId=id=>typeof id==='string'&&UUID.test(id);
const validShop=(r,now)=>r&&validId(r.id)&&SHOP_CATEGORIES.has(r.category)&&published(r,now);
function validAd(r,now,shop){
 if(!r||!validId(r.id)||!AD_CATEGORIES.has(r.category)||!published(r,now)||!['offer','wanted'].includes(r.intent))return false;
 if(r.expires_at!==null)return Number.isFinite(Date.parse(r.expires_at))&&Date.parse(r.expires_at)>now;
 return r.intent==='offer'&&validId(r.storefront_id)&&validShop(shop,now)&&shop.id.toLowerCase()===r.storefront_id.toLowerCase()&&(r.category===shop.category||(r.category==='services'&&shop.category==='business'));
}
function browseURL(kind,row){
 const search=new URLSearchParams(kind==='shop'?{store:row.id}:{ad:row.id});
 if(PAPER_SECTIONS.has(row.category))search.set('section',row.category);
 return META[row.category][1]+'?'+search;
}
const defaultFetch=(...args)=>globalThis.fetch(...args);
async function query(kind,params,fetcher,signal){
 const url=new URL(API+'/rest/v1/'+TABLES[kind]);
 url.search=new URLSearchParams(params);
 const res=await fetcher(url.toString(),{method:'GET',headers:{apikey:KEY,Accept:'application/json'},redirect:'manual',signal});
 if(!res.ok)throw Error('Marketplace source unavailable');
 const data=await res.json();
 if(!Array.isArray(data))throw Error('Invalid marketplace response');
 return data;
}
const signal=()=>AbortSignal.timeout(7000);
async function exact(kind,id,fetcher,abort,display=false){
 const rows=await query(kind,{select:META_FIELDS[kind]+(display?','+DISPLAY_FIELDS[kind]:''),id:'eq.'+id,limit:'1'},fetcher,abort);
 return rows.find(row=>validId(row?.id)&&row.id.toLowerCase()===id);
}
function shell({title,description='',canonical='',body,status=200,index=true}){
 const noindex=!index&&status!==503?'<meta name="robots" content="noindex,follow">':'';
 const meta=status===200?'<meta name="description" content="'+escape(description)+'"><link rel="canonical" href="'+escape(canonical)+'"><meta property="og:type" content="website"><meta property="og:site_name" content="پلاک"><meta property="og:title" content="'+escape(title)+'"><meta property="og:description" content="'+escape(description)+'"><meta property="og:url" content="'+escape(canonical)+'"><meta property="og:image" content="'+SITE+'/pelak-icon-512.png">':'';
 return new Response('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+'</title>'+noindex+meta+'<link rel="stylesheet" href="/pelak-font.css?v=1"><link rel="stylesheet" href="/discovery.css?v=2"><header><div><a class="brand" href="/" aria-label="بازگشت به پلاک"><img width="170" height="39" alt="پلاک" src="/pelak-wordmark-original-20261208.png"></a><nav class="topnav" aria-label="دسته‌ها"><a href="/all/">همهٔ آگهی‌ها</a><a href="/businesses/">کسب‌وکارها</a></nav></div></header><main>'+body+'</main><footer><a href="/">بازگشت به پلاک</a></footer></html>',{status,headers:{...HTML_HEADERS,...(!index&&status!==503?{'X-Robots-Tag':'noindex, follow'}:{}),...(status===503?{'Retry-After':'60'}:{})}});
}
function failed(status){
 const title=status===404?'این آگهی یا فروشگاه در دسترس نیست':'دریافت اطلاعات موقتاً ممکن نیست';
 return shell({title:title+' | پلاک',body:'<h1>'+title+'</h1><p><a class="button" href="/all/">مشاهدهٔ آگهی‌های پلاک</a></p>',status,index:false});
}
function detailFacts(row){
 if(typeof row.details!=='string'||row.details.length>10000)return [];
 let attributes;
 try{attributes=JSON.parse(row.details)}catch{return [];}
 if(!attributes||typeof attributes!=='object'||Array.isArray(attributes))return [];
 return META[row.category][2].map(label=>[label,clean(attributes[label],900)]).filter(([,v])=>v);
}
function price(row){
 if(!['services','motor','parts','car_wanted','property'].includes(row.category)||row.amount_toman==null||row.amount_toman==='')return [];
 const n=Number(row.amount_toman);
 return Number.isSafeInteger(n)&&n>=0?[row.intent==='wanted'?'بودجه پیشنهادی':row.category==='services'?'دستمزد تقریبی':'قیمت اعلامی',digits.format(n)+' تومان']:[];
}
export async function marketDetail(request,kind,rawId,fetcher=defaultFetch,now=Date.now()){
 if(!Object.hasOwn(TABLES,kind)||!validId(rawId))return failed(404);
 const id=rawId.toLowerCase(),path=pathFor(kind,id);
 try{
  const abort=signal();
  const row=await exact(kind,id,fetcher,abort,true);
  let shop=null;
  if(kind==='ad'&&row?.expires_at===null&&validId(row.storefront_id))shop=await exact('shop',row.storefront_id.toLowerCase(),fetcher,abort);
  if(!(kind==='ad'?validAd(row,now,shop):validShop(row,now)))return failed(404);
  const title=clean(kind==='shop'?row.name:row.title,120),city=clean(row.city,80);
  if(!title||!city)return failed(404);
  const incoming=new URL(request.url);
  // Only redirect after proving this ID still has a public object.
  if(incoming.pathname!==path)return new Response(null,{status:308,headers:{Location:SITE+path,'Cache-Control':'no-store'}});
  const [category,categoryPath]=META[row.category];
  const facts=[['دسته',category],['شهر',city]];if(kind==='ad'&&row.category==='property')facts.push(['وضعیت مالکیت','مالکیت ملک توسط پلاک استعلام نشده است.']);
  if(kind==='shop'){
   const area=clean(row.neighborhood,80),details=clean(row.description,900);
   if(area)facts.push(['محله',area]);
   if(details)facts.push(['معرفی فروشگاه',details]);
  }else{
   if(row.intent==='wanted')facts.push(['نوع آگهی',row.category==='services'?'درخواست خدمات':'درخواست خرید']);
   const cost=price(row);if(cost.length)facts.push(cost);
   facts.push(...detailFacts(row));
  }
  // Verified phone numbers remain in the interactive contact flow; not in search metadata or HTML.
  const button=kind==='shop'?'مشاهده فروشگاه و آگهی‌های آن':'مشاهدهٔ کامل و راه ارتباط';
  const desc=[title,category,city].join(' · ');
  const info=facts.map(([k,v])=>'<dt>'+escape(k)+'</dt><dd>'+escape(v)+'</dd>').join('');
  const storeLink=shop?'<p><a href="'+pathFor('shop',shop.id)+'">نمایش فروشگاه منتشرکننده</a></p>':'';
  const body='<nav class="crumbs" aria-label="مسیر صفحه"><a href="/">پلاک</a> / <a href="'+categoryPath+'">'+category+'</a></nav><h1>'+escape(title)+'</h1><p class="lead">'+escape(desc)+'</p><section class="panel"><h2>مشخصات '+(kind==='shop'?'فروشگاه':'آگهی')+'</h2><dl>'+info+'</dl><div class="actions"><a class="button" href="'+escape(browseURL(kind,row))+'">'+button+'</a></div>'+storeLink+'</section>';
  return shell({title:title+' | '+category+' پلاک',description:desc,canonical:SITE+path,body,index:!NOINDEX.has(row.category)});
 }catch{return failed(503);}
}
async function scan(kind,fetcher,abort,now){
 const found=[];let cursor='';
 const categories=[...(kind==='ad'?AD_CATEGORIES:SHOP_CATEGORIES)];
 if(kind==='ad')for(const c of NOINDEX)categories.splice(categories.indexOf(c),1);
 for(let page=0;page<20;page++){
  const result=await query(kind,{select:META_FIELDS[kind]+(kind==='ad'?',title,city':',name,city'),category:'in.('+categories.join(',')+')',published_at:'lte.'+utcTime(now),order:'id.asc',limit:'1000',...(kind==='ad'?{or:'(expires_at.is.null,expires_at.gt.'+utcTime(now)+')'}:{}),...(cursor?{id:'gt.'+cursor}:{})},fetcher,abort);
  for(const row of result){
   if(!validId(row?.id)||row.id.toLowerCase()<=cursor)throw Error('Invalid pagination');
   cursor=row.id.toLowerCase();found.push(row);
  }
  if(result.length<1000)return found;
 }
 throw Error('Marketplace sitemap should be split before approaching 20000 rows per projection');
}
export async function marketSitemap(fetcher=defaultFetch,now=Date.now()){
 const headers={'Content-Type':'application/xml; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 try{
  const abort=signal();
  const [ads,shops]=await Promise.all([scan('ad',fetcher,abort,now),scan('shop',fetcher,abort,now)]);
  const active=new Map(shops.filter(row=>validShop(row,now)&&clean(row.name)&&clean(row.city)).map(row=>[row.id.toLowerCase(),row]));
  const urls=[...active.values()].map(row=>pathFor('shop',row.id));
  for(const row of ads)if(!NOINDEX.has(row.category)&&validAd(row,now,active.get(String(row.storefront_id).toLowerCase()))&&clean(row.title)&&clean(row.city))urls.push(pathFor('ad',row.id));
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.sort().map(path=>'  <url><loc>'+SITE+path+'</loc></url>\n').join('')+'</urlset>\n';
  // The XML endpoint is deliberately undisclosed while there is no inventory.
  return new Response(xml,{headers});
 }catch{return new Response('Marketplace sitemap temporarily unavailable',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Retry-After':'60','X-Robots-Tag':'noindex'}});}
}
export async function pagesRef(request,render){
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD','Cache-Control':'no-store'}});
 const response=await render();
 if(request.method!=='HEAD')return response;
 return new Response(null,{status:response.status,headers:response.headers});
}
