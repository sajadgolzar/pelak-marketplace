import {listingShareTitle} from "./pelak-listing-share-title.mjs";
import {listingShareCover, publicListingPreview} from "./pelak-listing-preview.mjs";
import {detailBreadcrumbs} from "./pelak-detail-seo.mjs";
import {digits} from "./pelak-price-core.mjs";

const API="https://wzhnkciopeqdbnbknwun.supabase.co", KEY="sb_publishable_e-2nFIThVyoQPcNivWiPRg_qZjnVY3d", SITE='https://pelakauto.ir';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const FIELDS='id,make,model,trim,year,mileage_km,price,currency,city,country,vehicle_status,listing_status,price_negotiable,expires_at';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=v=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,100);
const fmt=new Intl.NumberFormat('fa-IR');
export function isPublic(row,now=Date.now()){return !!row&&UUID.test(row.id??'')&&row.listing_status==='published'&&(row.expires_at==null||(Number.isFinite(Date.parse(row.expires_at))&&Date.parse(row.expires_at)>now));}
const pathFor=id=>'/ads/'+id.toLowerCase()+'/';
// The listing form stores model years in its Gregorian representation, even for
// Iranian makes. Match the year shown in the marketplace rather than indexing a different year.
const keyFor=v=>digits(clean(v).normalize('NFKC')).toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c-]+/g,'');
const DOMESTIC_MAKES=new Set(['ایرانخودرو','سایپا','پارسخودرو','بهمنموتور','کرمانموتور','آرینپارسموتور','ikco','irankhodro','saipa','parskhodro','bahmanmotor','kermanmotor','arianparsmotor','arianparsmotors']);
function yearFor(r){
 if(!Number.isInteger(r.year)||r.year<1950||r.year>2100)return '';
 return DOMESTIC_MAKES.has(keyFor(r.make))?String(r.year-621).replace(/[0-9]/g,c=>'۰۱۲۳۴۵۶۷۸۹'[c]):String(r.year);
}
// Seller-entered city text can instead be a street, landmark or detailed location.
// Only promote a reviewed exact city name into the search title, never free-form text.
const SEARCH_CITIES=new Map(['تهران','مشهد','اصفهان','کرج','شیراز','تبریز','قم','اهواز','کرمانشاه','رشت','فومن','بندر انزلی','ارومیه','یزد','همدان','کرمان','ساری','بابل','قزوین','بندر عباس','اراک','اردبیل','گرگان','سنندج','زنجان','بوشهر','خرم آباد','سمنان','تفلیس','دبی','مسقط'].map(city=>[keyFor(city),city]));
const searchCity=r=>SEARCH_CITIES.get(keyFor(r.city))||'';
const titleFor=r=>[clean(r.make),clean(r.model),clean(r.trim),yearFor(r)].filter(Boolean).join(' ')||'آگهی خودرو';
// Only link exact, reviewed matches. A nearby model (e.g. Kia Sportage vs K5) is not a match.
const priceGuides=new Map([
 ['پژو207',['peugeot-207','پژو ۲۰۷']],
 ['راناپلاس',['runna-plus','رانا پلاس']],
 ['تارا',['tara','تارا']],
 ['دناپلاس',['dena-plus','دنا پلاس']],
 ['سورنپلاس',['soren-plus','سورن پلاس']],
 ['ریرا',['ikco-rira','ری‌را']],
]);
function buyerGuidance(r){
 const guide=['ایرانخودرو','irankhodro','ikco'].includes(keyFor(r.make))?priceGuides.get(keyFor(r.model)):null;
 return '<p class="hint">'+(guide?'<a href="/prices/'+guide[0]+'/">راهنمای قیمت '+guide[1]+'</a> · ':'')+'<a href="/car-price">تخمین قیمت خودروی کارکرده</a></p>';
}
function priceFor(r){if(r.price_negotiable)return 'توافقی';if(r.price==null||r.price===''||!Number.isFinite(Number(r.price))||Number(r.price)<0)return 'اعلام نشده';const units={IRR:'تومان',USD:'دلار',EUR:'یورو',AED:'درهم',OMR:'ریال عمان',GEL:'لاری'};return units[r.currency]?fmt.format(Number(r.price)/(r.currency==='IRR'?10:1))+' '+units[r.currency]:'اعلام نشده';}
async function query(params,fetcher,now){
 const u=new URL(API+'/rest/v1/listings');u.search=new URLSearchParams({select:FIELDS,listing_status:'eq.published',...params});
 for(let attempt=0;attempt<2;attempt++){
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),6000);
  try{
   const r=await fetcher(u.toString(),{method:'GET',headers:{apikey:KEY,Accept:'application/json','User-Agent':'PELAK-Public-SEO/1.0'},redirect:'manual',signal:controller.signal});
   if(!r.ok){const e=new Error('listing source HTTP '+r.status);e.safeCode='UPSTREAM_HTTP_'+r.status;e.permanent=r.status>=400&&r.status<500&&r.status!==429;throw e;}
   const rows=await r.json();if(!Array.isArray(rows)){const e=Error('invalid listing response');e.safeCode='UPSTREAM_FORMAT';throw e;}return rows;
  }catch(e){console.warn('pelak-public-ads upstream',attempt+1,e?.name,String(e?.message||'unknown').slice(0,160));if(e?.permanent||attempt===1)throw e;}
  finally{clearTimeout(timer);}
 }
}
function shell(title,description,canonical,body,{status=200,index=true,ogTitle=title,image=SITE+'/pelak-icon-512.png',structured=''}={}){return new Response('<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(title)+'</title><meta name="description" content="'+esc(description)+'">'+(index?'<link rel="canonical" href="'+esc(canonical)+'">':status===404?'<meta name="robots" content="noindex,follow">':'')+'<meta property="og:site_name" content="پلاک | PELAK"><meta property="og:title" content="'+esc(ogTitle)+'"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+esc(canonical)+'"><meta property="og:image" content="'+esc(image)+'"><link rel="icon" href="/pelak-icon-512.png"><link rel="stylesheet" href="/pelak-font.css?v=1"><link rel="stylesheet" href="/discovery.css?v=2">'+(index?'<script defer src="/pelak-google-sale-funnel.js?v=1"></script>':'') +structured+'</head><body><header><div><a class="brand" href="/">PEL<span>A</span>K | پلاک</a><nav class="topnav" aria-label="راهنما"><a href="/ads/">آگهی‌ها</a><a href="/car-price.html">تخمین قیمت</a><a href="/car-guide/">راهنمای خرید</a></nav></div></header><main>'+body+'</main><footer><a href="/">بازگشت به پلاک</a> · <a href="/about/">درباره پلاک</a></footer></body></html>',{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(status===404?{'X-Robots-Tag':'noindex, follow'}:{}),...(status===503?{'Retry-After':'60'}:{})}});}
function unavailable(status){return shell(status===404?'آگهی در دسترس نیست | پلاک':'دسترسی موقتاً ممکن نیست | پلاک','به بازار خودرو پلاک بازگردید.',SITE+'/ads/','<h1>'+(status===404?'این آگهی در دسترس نیست':'دریافت آگهی‌ها موقتاً ممکن نیست')+'</h1><p>برای مشاهده سایر آگهی‌ها به پلاک برگرد.</p><a class="button" href="/">بازگشت به پلاک</a>',{status,index:false});}
// The crawlable URL uses a listing ID, never a caller-provided storage path.
// Revalidate publication on every access before granting a short-lived URL.
export async function listingCover(id,fetcher=(...args)=>globalThis.fetch(...args),now=Date.now(),photoIndex=0){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const reply=(status)=>new Response(null,{status,headers});
 if(!UUID.test(id??'')||!Number.isInteger(photoIndex)||photoIndex<0||photoIndex>=8)return reply(404);
 try{
  const canonicalId=id.toLowerCase();
  const rows=await query({id:'eq.'+canonicalId,limit:'1',select:'id,listing_status,expires_at,image_paths'},fetcher,now);
  const row=rows.find(x=>isPublic(x,now)&&Object.hasOwn(x,'expires_at')&&x.id.toLowerCase()===canonicalId);
  if(!row||!Array.isArray(row.image_paths)||!row.image_paths[photoIndex])return reply(404);
  const paths=[row.image_paths[photoIndex]];
  const photo=await publicListingPreview(paths,fetcher,{thumbnail:true})||await publicListingPreview(paths,fetcher,{originalExpiresIn:120});
  if(!photo)return reply(503);
  return new Response(null,{status:307,headers:{...headers,Location:photo}});
 }catch{return reply(503);}
}
export async function detail(request,id,fetcher=(...args)=>globalThis.fetch(...args),now=Date.now()){
 if(!UUID.test(id??''))return unavailable(404);
 try{const rows=await query({id:'eq.'+id.toLowerCase(),limit:'1',select:FIELDS+',title,image_paths'},fetcher,now),r=rows.find(x=>isPublic(x,now)&&x.id.toLowerCase()===id.toLowerCase());if(!r)return unavailable(404);
 const canonical=SITE+pathFor(r.id),title=titleFor(r),location=[clean(r.city),clean(r.country)].filter(Boolean).join('، '),price=priceFor(r),status={ready:'آماده تحویل',abroad:'خارج از کشور',in_transit:'در مسیر',customs:'گمرک'}[r.vehicle_status]||'اعلام نشده';
 const city=searchCity(r),heading='فروش '+title+(city?' در '+city:'');
 const desc=['آگهی '+heading,price==='اعلام نشده'?'':price].filter(Boolean).join(' | ');
 const facts=[['برند',clean(r.make)],['مدل',clean(r.model)],['تیپ',clean(r.trim)],['سال مدل',yearFor(r)],['کارکرد',Number.isInteger(r.mileage_km)&&r.mileage_km>=0?fmt.format(r.mileage_km)+' کیلومتر':''],['موقعیت',location],['وضعیت خودرو',status],['قیمت اعلامی فروشنده',price]];
 const image=listingShareCover(r.id,r.image_paths);
 const photos=image?r.image_paths.slice(0,8).map((_,i)=>({i,src:pathFor(r.id)+'cover'+(i?'?photo='+(i+1):'')})):[];
 const cover=photos.length?'<figure '+(photos.length>1?'data-pelak-public-gallery ':'')+'style="margin:12px auto;max-width:640px;border-radius:16px;overflow:hidden;background:#e8edf2;position:relative;touch-action:pan-y pinch-zoom"><img src="'+photos[0].src+'" alt="'+esc('عکس '+title)+'" width="640" height="480" decoding="async" fetchpriority="high" style="display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:contain">'+(photos.length>1?'<span hidden data-pelak-public-count aria-live="polite" style="position:absolute;bottom:8px;left:50%;transform:translateX(-50%);background:#10233fe6;color:white;font-size:11px;padding:3px 7px;border-radius:12px">۱ از '+fmt.format(photos.length)+'</span>':'')+'</figure>':'';
 const gallery=photos.length>1?'<details><summary>مشاهدهٔ '+fmt.format(photos.length-1)+' عکس دیگر</summary><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:10px">'+photos.slice(1).map(({i,src})=>'<a data-pelak-gallery-alternative href="'+src+'" aria-label="باز کردن عکس '+fmt.format(i+1)+'"><img src="'+src+'" alt="'+esc('عکس '+fmt.format(i+1)+' '+title)+'" width="640" height="480" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:contain;background:#e8edf2;border-radius:8px"></a>').join('')+'</div></details><script>/** Horizontal gestures preserve normal page scroll and suppress only the drag\'s click. */\nfunction bindListingGallery(media,step){\n media.tabIndex=0;media.setAttribute(\'role\',\'group\');media.setAttribute(\'aria-label\',\'عکس‌های آگهی؛ با کشیدن تصویر یا کلیدهای جهت‌دار ورق بزنید\');media.classList.add(\'pelak-gallery-gesture\');\n const control=e=>e.target.closest?.(\'button,a,input,select,textarea,summary\');\n let start=null,suppress=false;\n media.addEventListener(\'dragstart\',e=>{if(e.target.tagName===\'IMG\')e.preventDefault();});\n media.addEventListener(\'pointerdown\',e=>{if(e.isPrimary===false||e.button!==0||control(e)){start=null;return;}suppress=false;start={id:e.pointerId,x:e.clientX,y:e.clientY};if(e.pointerType===\'mouse\'){e.preventDefault();media.focus({preventScroll:true});try{media.setPointerCapture(e.pointerId);}catch(_){}}});\n media.addEventListener(\'pointermove\',e=>{if(!start||start.id!==e.pointerId)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.abs(dy)>18&&Math.abs(dy)>Math.abs(dx)){start=null;return;}if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.25&&e.pointerType!==\'touch\'){try{media.setPointerCapture(e.pointerId);}catch(_){}}});\n media.addEventListener(\'pointerup\',e=>{if(!start||start.id!==e.pointerId)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(Math.abs(dx)>=35&&Math.abs(dx)>Math.abs(dy)*1.25){suppress=true;step(dx<0?1:-1);}});\n media.addEventListener(\'pointercancel\',()=>{start=null;});\n media.addEventListener(\'click\',e=>{if(suppress&&!control(e)){suppress=false;e.preventDefault();e.stopImmediatePropagation();}},true);\n media.addEventListener(\'keydown\',e=>{if(e.target!==media||![\'ArrowLeft\',\'ArrowRight\'].includes(e.key))return;e.preventDefault();e.stopPropagation();step(e.key===\'ArrowLeft\'?1:-1);});\n}\n\nconst media=document.querySelector(\'[data-pelak-public-gallery]\');\nconst imgs=[media.querySelector(\'img\').getAttribute(\'src\'),...document.querySelectorAll(\'[data-pelak-gallery-alternative]\')].map(x=>typeof x===\'string\'?x:x.getAttribute(\'href\'));\nconst img=media.querySelector(\'img\'),count=media.querySelector(\'[data-pelak-public-count]\');let current=0;count.hidden=false;\nbindListingGallery(media,delta=>{current=(current+delta+imgs.length)%imgs.length;img.src=imgs[current];count.textContent=(current+1).toLocaleString(\'fa-IR\')+\' از \'+imgs.length.toLocaleString(\'fa-IR\');});\n</script>':'';
 const contact='<div class="actions" style="margin:14px 0"><a class="button" style="width:100%;text-align:center;min-width:0" href="/?listing='+esc(r.id)+'">جزئیات کامل و تماس با فروشنده</a></div>';
 const body='<nav class="crumbs" aria-label="مسیر صفحه"><a href="/">پلاک</a> / <a href="/ads/">آگهی‌ها</a></nav><h1>'+esc(heading)+'</h1><p class="lead">آگهی فروش خودرو در بازار آنلاین پلاک</p>'+cover+contact+gallery+'<section class="panel"><h2>مشخصات خودرو</h2><dl style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;overflow-wrap:anywhere">'+facts.filter(x=>x[1]).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl><div class="actions"><a class="button" href="/?listing='+esc(r.id)+'">مشاهده جزئیات و ارتباط با فروشنده</a><a class="button secondary" href="/?q='+encodeURIComponent(clean(r.model))+'">جست‌وجوی آگهی‌های همین مدل</a></div><p class="hint">قیمت و مشخصات توسط فروشنده اعلام شده‌اند؛ پیش از معامله آن‌ها را مستقلاً بررسی کن.</p>'+buyerGuidance(r)+'</section>';
 return shell(heading+' | پلاک',desc,canonical,body,{ogTitle:listingShareTitle(r)+' | پلاک',structured:detailBreadcrumbs('آگهی‌ها','/ads/',heading,canonical),...(image?{image}:{})});
 }catch{return unavailable(503);}
}
export async function directory(request,fetcher=(...args)=>globalThis.fetch(...args),now=Date.now()){
 const u=new URL(request.url),after=u.searchParams.get('after');if(after&&!UUID.test(after))return unavailable(404);
 try{const rows=[];let cursor=after||'';for(let page=0;page<50&&rows.length<25;page++){const batch=await query({order:'id.asc',limit:'1000',...(cursor?{id:'gt.'+cursor}:{})},fetcher,now);for(const r of batch){if(!UUID.test(r?.id??'')||(cursor&&r.id<=cursor))throw Error('pagination order');cursor=r.id;if(isPublic(r,now))rows.push(r);if(rows.length===25)break;}if(batch.length<1000)break;if(page===49&&rows.length<25)throw Error('directory pagination limit');}
 const cards=rows.slice(0,24).map(r=>{
  const mileage=Number.isInteger(r.mileage_km)&&r.mileage_km>=0?(r.mileage_km===0?'صفر کیلومتر':fmt.format(r.mileage_km)+' کیلومتر'):'';
  const facts=[priceFor(r),searchCity(r),mileage].filter(Boolean).join(' · ');
  return '<a class="card" href="'+pathFor(r.id)+'"><h2>'+esc(titleFor(r))+'</h2><p>'+esc(facts)+'</p></a>';
 }).join('');
 const body='<h1>آگهی‌های فروش خودرو در پلاک</h1><p class="lead">فقط آگهی‌های منتشرشده و دارای اعتبار نمایش داده می‌شوند.</p>'+(cards?'<div class="cards">'+cards+'</div>':'<p class="note">در حال حاضر آگهی فعالی برای نمایش وجود ندارد.</p>')+(rows.length>24?'<p><a class="button secondary" href="/ads/?after='+rows[23].id+'">صفحه بعد</a></p>':'')+'<div class="actions"><a class="button" href="/">جست‌وجوی خودرو</a><a class="button secondary" href="/sell-car/">ثبت رایگان آگهی فروش خودرو</a></div><section><h2>راهنمای خرید و فروش خودرو</h2><p>برای مقایسه خودروهای داخلی، مونتاژی و وارداتی، قیمت، سال ساخت، کارکرد و موقعیت فروشنده را بررسی کنید. پیش از پرداخت، اصالت مدارک و وضعیت فنی خودرو را مستقلاً بررسی کنید.</p><p><a href="/prices/">قیمت روز خودرو</a> · <a href="/car-price.html">تخمین قیمت کارکرده</a> · <a href="/showrooms/">نمایشگاه مجازی</a></p></section>';
 return shell('آگهی‌های خرید و فروش خودرو | پلاک','آگهی‌های فعال فروش خودروهای صفر و کارکرده را در پلاک ببین و مدل، سال ساخت، کارکرد و قیمت اعلامی فروشنده را مقایسه کن.',SITE+'/ads/'+(after?'?after='+after:''),body);
 }catch{
 if(after)return unavailable(503);
 return shell('آگهی‌های خرید و فروش خودرو | پلاک','بازار خرید و فروش خودرو، جست‌وجو، ثبت آگهی و راهنمای قیمت خودرو در پلاک',SITE+'/ads/','<h1>آگهی‌های فروش خودرو در پلاک</h1><p class="lead">بازار خرید و فروش خودروهای داخلی، مونتاژی و وارداتی.</p><section class="panel"><h2>مشاهده آگهی‌ها</h2><p role="status">دریافت فهرست زنده آگهی‌ها موقتاً ممکن نیست. دوباره تلاش کنید یا وارد بازار پلاک شوید.</p><div class="actions"><a class="button" href="/ads/">تلاش مجدد</a><a class="button secondary" href="/">ورود به بازار پلاک</a></div></section><section class="panel"><h2>خدمات خرید و فروش خودرو</h2><p>پیش از خرید، قیمت روز و ارزش تقریبی خودرو را بررسی کنید. برای فروش خودرو نیز می‌توانید آگهی ثبت کنید.</p><div class="actions"><a href="/prices/">قیمت روز خودرو</a> · <a href="/car-price.html">تخمین قیمت خودرو</a> · <a href="/sell-car/">ثبت آگهی فروش</a> · <a href="/car-guide/">راهنمای خرید خودرو</a></div></section>',{status:503,index:false});
 }
}
// Only use a recorded public publish time when no later edit is indicated.
export function listingLastmod(row,now=Date.now()){
 const read=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(v)?Date.parse(v):NaN;
 const published=read(row.published_at),created=read(row.created_at),updated=read(row.updated_at);
 if(!Number.isFinite(published)||published>now||!Number.isFinite(created)||created>published||
    (row.updated_at!=null&&(!Number.isFinite(updated)||updated>published)))return null;
 return new Date(published).toISOString();
}
export async function sitemap(fetcher=(...args)=>globalThis.fetch(...args),now=Date.now()){
 try{const ids=[];let last='';for(let i=0;i<51;i++){const rows=await query({select:'id,listing_status,expires_at,created_at,published_at,updated_at',order:'id.asc',limit:'1000',...(last?{id:'gt.'+last}:{})},fetcher,now);if(!rows.length)break;for(const r of rows){if(last&&r.id<=last)throw Error('pagination order');if(!UUID.test(r?.id??''))throw Error('invalid listing id');if(isPublic(r,now))ids.push({id:r.id,lastmod:listingLastmod(r,now)});last=r.id;}if(ids.length>50000)throw Error('sitemap requires partitioning');if(rows.length<1000)break;if(i===50)throw Error('sitemap pagination limit');}
 return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+ids.map(({id,lastmod})=>'<url><loc>'+SITE+pathFor(id)+'</loc>'+(lastmod?'<lastmod>'+lastmod+'</lastmod>':'')+'</url>').join('')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){const code=/^UPSTREAM_(HTTP_[0-9]{3}|FORMAT)$/.test(e?.safeCode||'')?e.safeCode:e?.name==='AbortError'?'UPSTREAM_TIMEOUT':e?.name==='TypeError'?'UPSTREAM_NETWORK':'PROCESSING_ERROR';return new Response('Temporarily unavailable ('+code+')',{status:503,headers:{'Cache-Control':'no-store','Retry-After':'60'}});}
}
