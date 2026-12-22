import {showCategoryReport} from './pelak-category-reports.mjs';
const paths={auto:'/ads/',car_wanted:'/wanted-cars/',motor:'/motorcycles/',parts:'/parts/',services:'/services/',business:'/businesses/',newspaper:'/newspaper/',jobs:'/newspaper/',lost_items:'/newspaper/',lost_documents:'/newspaper/',roommates:'/newspaper/',property:'/property/'};
const names={auto:'خودرو',car_wanted:'درخواست خرید خودرو',motor:'موتورسیکلت',parts:'لوازم یدکی',services:'خدمات',business:'کسب‌وکار',newspaper:'آگهی روزنامه‌ای',jobs:'فرصت شغلی',lost_items:'گمشده',lost_documents:'مدارک مفقودی',roommates:'هم‌خانه',property:'املاک',stay:'اقامت'};
const car='M3 16v-4l2-5h14l2 5v4M3 12h18M5 16v3m14-3v3';
const icons={auto:car,car_wanted:car,motor:'M7 16a3 3 0 1 1-6 0 3 3 0 1 1 6 0m15 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0M4 16l6-7h4l5 7',parts:'M14 6 18 2a6 6 0 0 1-7 9l-7 7a2 2 0 0 0 3 3l7-7a6 6 0 0 0 8-8l-4 4z',services:'M14 6 18 2a6 6 0 0 1-7 9l-7 7a2 2 0 0 0 3 3l7-7a6 6 0 0 0 8-8l-4 4z',business:'M4 10l2-5h12l2 5v3h-2v7H6v-7H4Zm2 3h12m-8 7v-4h4v4',newspaper:'M5 3h14v18H5zM8 7h8v4H8zM8 15h8m-8 3h5',jobs:'M3 7h18v13H3zM8 7V4h8v3M3 12h18',lost_items:'M4 7h16v13H4zM8 7V3h8v4M9 12h6',lost_documents:'M5 3h11l3 3v15H5zM8 10h8m-8 4h8m-8 3h5',roommates:'M3 11l9-8 9 8v10H3zM9 21v-7h6v7',property:'M3 11l9-8 9 8v10H3zM9 21v-7h6v7',stay:'M3 6v14m18-7v7M3 16h18v-3a2 2 0 0 0-2-2h-7v5M3 16v-5h6v5'};
const idPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
function symbol(category){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',icons[category]||icons.newspaper);svg.append(p);return svg;}
export function publicAdURL(row,{store=false}={}){
 const category=store?(row.category==='motor'?'motor':row.category==='parts'?'parts':row.category==='property'?'property':'business'):row.category;
 if(!paths[category]||!idPattern.test(String(row.id)))return null;
 if(category==='auto')return '/ads/'+String(row.id).toLowerCase()+'/';
 const params=new URLSearchParams(store?{store:row.id}:{ad:row.id});
 if(['jobs','lost_items','lost_documents','roommates'].includes(category))params.set('section',category);
 return paths[category]+'?'+params;
}
function amount(row){
 if(row.category==='auto'){if(row.price_negotiable)return 'قیمت توافقی';if(row.price==null||!Number.isFinite(Number(row.price)))return null;return (row.currency==='IRR'?Number(row.price)/10:Number(row.price)).toLocaleString('fa-IR')+' '+(row.currency==='IRR'?'تومان':row.currency||'');}
 if(row.amount_toman==null||!Number.isFinite(Number(row.amount_toman)))return null;
 return (row.intent==='wanted'?'بودجه: ':'')+Number(row.amount_toman).toLocaleString('fa-IR')+' تومان';
}
export function createCategoryCard(row,{db,category=row.category,store=false,onOpen,share=true}={}){
 if(!document.getElementById('pelak-category-card-style')){const style=el('style');style.id='pelak-category-card-style';style.textContent='.pelak-category-card{min-width:0;background:#fff;border:1px solid #d6e0eb;border-radius:16px;overflow:hidden;padding:0!important;box-shadow:0 6px 18px #10233f0a}.pelak-category-card-media{position:relative;display:grid;place-items:center;aspect-ratio:16/10;max-height:250px;overflow:hidden;background:#eaf0f6;touch-action:pan-y}.pelak-category-card-media img{width:100%;height:100%;object-fit:cover}.pelak-category-card [hidden]{display:none!important}.pelak-category-card-fallback{height:100%;display:grid;place-content:center;justify-items:center;gap:7px;color:#49627f;font-weight:700;font-size:13px}.pelak-category-card-fallback svg{width:52px;height:52px;fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round}.pelak-category-card-copy{padding:10px 12px}.pelak-category-card-copy h3{margin:0 0 4px;font-size:17px;font-weight:850;overflow-wrap:anywhere}.pelak-category-card-copy p{margin:4px 0;color:#51657e;font-size:13px}.pelak-category-card-copy strong{display:block;color:#10233f;margin-top:8px;font-size:17px}.pelak-category-card-actions{display:flex;gap:6px;flex-wrap:wrap;border-top:1px solid #e6edf2;padding:8px 10px}.pelak-category-card-actions>:is(a,button){min-height:44px;min-width:0;background:#eef3f8;color:#193450;text-decoration:none;border:0;border-radius:9px;font:inherit;font-weight:700;font-size:12px;padding:8px;display:grid;place-items:center;flex:1}.pelak-category-card-actions>input{width:100%}.pelak-category-card .pelak-card-count{position:absolute;bottom:8px;left:8px;background:#10233fe6;color:#fff;padding:3px 8px;border-radius:12px}.pelak-category-card :is(.pelak-card-next,.pelak-card-prev){position:absolute;top:50%;transform:translateY(-50%);border:0;border-radius:50%;width:44px;height:44px;min-width:44px;color:white;background:#10233fb3;font-size:23px}.pelak-card-next{left:6px}.pelak-card-prev{right:6px}.pelak-category-card>details{padding:8px 12px}.pelak-paper-grid .pelak-category-card{width:100%}';document.head.append(style);}
 const card=el('article');card.className='pelak-category-card';
 const media=el('div');media.className='pelak-category-card-media';const image=el('img');image.alt='عکس آگهی '+(row.title??row.name??'');image.loading='lazy';image.decoding='async';image.hidden=true;
 const fallback=el('div');fallback.className='pelak-category-card-fallback';fallback.append(symbol(category),el('span',names[category]??'پلاک'));media.append(fallback,image);
 const source=(category==='lost_documents'?[]:category==='auto'?row.image_paths??[]:row.photo_paths??[]).filter(path=>typeof path==='string'&&!path.includes('..')&&(category==='auto'||path.startsWith(row.id+'/'))).slice(0,8);
 let index=0,epoch=0,closed=false,observer=null,touch=null,ready=false;
 const counter=el('small');counter.className='pelak-card-count';
 const show=async()=>{if(closed||!source.length||!db?.storage?.from)return;const seq=++epoch;counter.textContent=(index+1).toLocaleString('fa-IR')+' از '+source.length.toLocaleString('fa-IR');image.hidden=true;fallback.hidden=false;
  try{const res=await db.storage.from(category==='auto'?'car-images':'pelak-category-photos').createSignedUrl(source[index],120);if(closed||seq!==epoch||res.error||!res.data?.signedUrl)return;image.src=res.data.signedUrl;image.hidden=false;fallback.hidden=true;}catch{}
 };
 function step(delta){if(source.length<2)return;index=(index+delta+source.length)%source.length;void show();}
 if(source.length){counter.textContent='۱ از '+source.length.toLocaleString('fa-IR');media.append(counter);if(source.length>1){const prev=btn('‹',()=>step(-1)),next=btn('›',()=>step(1));prev.className='pelak-card-prev';next.className='pelak-card-next';prev.setAttribute('aria-label','عکس قبلی');next.setAttribute('aria-label','عکس بعدی');media.append(prev,next);media.addEventListener('pointerdown',e=>{touch={x:e.clientX,y:e.clientY};});media.addEventListener('pointerup',e=>{if(!touch)return;const dx=e.clientX-touch.x,dy=e.clientY-touch.y;touch=null;if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)*1.2)step(dx>0?1:-1);});media.addEventListener('pointercancel',()=>{touch=null;});}
  if(typeof IntersectionObserver==='function'){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();ready=true;void show();}},{rootMargin:'160px'});observer.observe(card);}else queueMicrotask(()=>{ready=true;void show();});
 }
 image.addEventListener('error',()=>{image.hidden=true;fallback.hidden=false;});
 const copy=el('div');copy.className='pelak-category-card-copy';copy.append(el('h3',row.title??row.name??''),el('p',[row.city,names[category],row.intent==='wanted'?(category==='services'?'درخواست خدمات':'درخواست خرید'):null].filter(Boolean).join(' · ')));
 const price=amount(row);if(price)copy.append(el('strong',price));if(category==='property'&&!store){copy.append(el('p','مالکیت ملک توسط پلاک استعلام نشده است.'));let facts;try{facts=JSON.parse(row.details)}catch{}if(facts&&typeof facts==='object'){const extra=['نوع معامله','نوع درخواست خرید یا اجاره','نوع ملک','متراژ (متر مربع)','تعداد اتاق','مبلغ رهن یا ودیعه (تومان)','اجاره ماهانه (تومان)'].map(k=>typeof facts[k]==='string'&&facts[k]?k+': '+facts[k]:null).filter(Boolean);if(extra.length)copy.append(el('p',extra.slice(0,5).join(' · ')));}}
 const actions=el('div');actions.className='pelak-category-card-actions';
 const url=publicAdURL(row,{store});
 // Use canonical .ir links only for sharing new categories; preserve the gallery click paths.
 const shareUrl=url&&row.category!=='auto'?'https://pelakauto.ir/market/'+(store?'shop':'ad')+'/'+String(row.id).toLowerCase()+'/':url;
 if(onOpen)actions.append(btn(store?'مشاهدهٔ فروشگاه':'مشاهدهٔ آگهی کامل',onOpen));
 else if(url){const a=el('a',store?'مشاهدهٔ فروشگاه':'مشاهدهٔ آگهی کامل');a.href=url;actions.append(a);}
 if(/^\+98[0-9]{10}$/.test(row.contact_phone??'')){const a=el('a','تماس');a.href='tel:'+row.contact_phone;actions.append(a);}
 if(share&&shareUrl){const b=btn('اشتراک‌گذاری',async()=>{const link=new URL(shareUrl,location.origin).href;try{if(navigator.share){await navigator.share({title:row.title??row.name,url:link});return;}if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(link);b.textContent='لینک کپی شد';return;}}catch(e){if(e?.name==='AbortError')return;}const field=el('input');field.readOnly=true;field.value=link;field.setAttribute('aria-label','لینک آگهی');actions.append(field);field.select();});actions.append(b);}
 let reportButton=null;const enableReport=()=>{if(closed||reportButton||store||category==='auto'||!idPattern.test(String(row.id))||!window.PelakCategorySafetyReady)return;reportButton=btn('گزارش',()=>void showCategoryReport(db,row.id));reportButton.setAttribute('aria-label','گزارش تخلف آگهی');actions.append(reportButton);};
 enableReport();if(!reportButton)window.addEventListener('pelak:category-safety-ready',enableReport,{once:true});
 card.append(media,copy,actions);
 return {node:card,dispose(){closed=true;epoch++;observer?.disconnect();window.removeEventListener('pelak:category-safety-ready',enableReport);}};
}
