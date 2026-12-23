import {showCategoryReport} from './pelak-category-reports.mjs';
import {categoryPhotoOptions,createCategoryPhotoSigner} from './pelak-category-photo.mjs';
const coverSources=new WeakMap();
const paths={auto:'/ads/',car_wanted:'/wanted-cars/',motor:'/motorcycles/',parts:'/parts/',services:'/services/',business:'/businesses/',newspaper:'/newspaper/',jobs:'/newspaper/',lost_items:'/newspaper/',lost_documents:'/newspaper/',roommates:'/newspaper/',property:'/property/'};
const names={auto:'خودرو',car_wanted:'درخواست خرید خودرو',motor:'موتورسیکلت',parts:'لوازم یدکی',services:'خدمات',business:'کسب‌وکار',newspaper:'آگهی روزنامه‌ای',jobs:'فرصت شغلی',lost_items:'وسیلهٔ گمشده یا پیداشده',lost_documents:'مدرک گمشده یا پیداشده',roommates:'هم‌خانه',property:'املاک',stay:'اقامت'};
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
export function createCategoryCard(row,{db,category=row.category,store=false,onOpen,share=true,full=false,prime=false,sourceCard=null}={}){
 if(!document.getElementById('pelak-category-card-style')){const style=el('style');style.id='pelak-category-card-style';style.textContent='.pelak-category-card{min-width:0;background:#fff;border:1px solid #d6e0eb;border-radius:16px;overflow:hidden;padding:0!important;box-shadow:0 6px 18px #10233f0a}.pelak-category-card-media{position:relative;display:grid;place-items:center;aspect-ratio:16/10;max-height:250px;overflow:hidden;background:#eaf0f6;touch-action:pan-y}.pelak-category-card-media img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.pelak-category-card [hidden]{display:none!important}.pelak-category-card-fallback{height:100%;display:grid;place-content:center;justify-items:center;gap:7px;color:#49627f;font-weight:700;font-size:13px}.pelak-category-card-fallback svg{width:52px;height:52px;fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round}.pelak-category-card-copy{padding:10px 12px}.pelak-category-card-copy h3{margin:0 0 4px;font-size:17px;font-weight:850;overflow-wrap:anywhere}.pelak-category-card-copy p{margin:4px 0;color:#51657e;font-size:13px}.pelak-category-card-copy strong{display:block;color:#10233f;margin-top:8px;font-size:17px}.pelak-category-card-actions{display:flex;gap:6px;flex-wrap:wrap;border-top:1px solid #e6edf2;padding:8px 10px}.pelak-category-card-actions>:is(a,button){min-height:44px;min-width:0;background:#eef3f8;color:#193450;text-decoration:none;border:0;border-radius:9px;font:inherit;font-weight:700;font-size:12px;padding:8px;display:grid;place-items:center;flex:1}.pelak-category-card-actions>input{width:100%}.pelak-category-card .pelak-card-count{position:absolute;bottom:8px;left:8px;background:#10233fe6;color:#fff;padding:3px 8px;border-radius:12px}.pelak-category-card :is(.pelak-card-next,.pelak-card-prev){position:absolute;top:50%;transform:translateY(-50%);border:0;border-radius:50%;width:44px;height:44px;min-width:44px;color:white;background:#10233fb3;font-size:23px}.pelak-card-count{z-index:2}.pelak-card-next,.pelak-card-prev{z-index:3}.pelak-card-next{left:6px}.pelak-card-prev{right:6px}.pelak-category-card>details{padding:8px 12px}.pelak-paper-grid .pelak-category-card{width:100%}';style.textContent+=`
.pelak-category-card{display:flex;flex-direction:column;border:1px solid #dfe6ee;border-radius:19px;color:#10233f;font:inherit;box-shadow:0 10px 28px #10243b10}
.pelak-category-card-copy h3{line-height:1.55}.pelak-category-car-chips{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}.pelak-category-car-chips span{background:#edf2f7;border-radius:8px;padding:3px 6px;font-size:12px;color:#51657e}.pelak-category-card--auto .pelak-category-card-copy strong{font-size:clamp(15px,4vw,18px)}.pelak-category-card-copy time{display:block;color:#68778a;font-size:11px;margin-top:3px}
.pelak-category-card-actions{margin-top:auto;grid-column:1/-1;background:#f8fafc}.pelak-category-card-actions>:is(a,button){min-height:44px;background:#edf2f7;font-size:13px;font-weight:800}
.pelak-category-dialog{direction:rtl;width:min(760px,calc(100% - 24px));max-height:calc(100dvh - 24px);overflow:auto;border:1px solid #dfe6ee;border-radius:16px;background:white;color:#10233f;padding:12px;box-shadow:0 20px 70px #10233f55;font:inherit}
.pelak-category-dialog::backdrop{background:#10233f99}.pelak-category-dialog header{position:sticky;top:0;z-index:2;display:flex;gap:8px;align-items:center;background:white;border-bottom:1px solid #e8edf3;padding:0 0 8px;margin-bottom:8px}.pelak-category-dialog header h2{flex:1;margin:0;font-size:clamp(16px,4vw,21px);line-height:1.55;overflow-wrap:anywhere}.pelak-category-dialog header button{width:44px;height:44px;border:1px solid #dfe6ee;border-radius:9px;background:#f8fafc;color:#173451;font-size:24px}
.pelak-category-card--full{display:block!important;border:0;box-shadow:none;background:white}.pelak-category-card--full .pelak-category-card-media{aspect-ratio:4/3;max-height:370px}.pelak-category-card--full .pelak-category-card-media img{object-fit:contain}.pelak-category-card--full .pelak-category-card-copy h3{display:none}.pelak-category-specs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:8px 0}.pelak-category-specs>div{background:#f7f9fc;border:1px solid #dfe6ee;border-radius:10px;padding:8px;min-width:0}.pelak-category-specs dt{font-size:12px;color:#68778a}.pelak-category-specs dd{margin:0;font-weight:700;overflow-wrap:anywhere}.pelak-category-description{padding:10px 0;white-space:pre-wrap;overflow-wrap:anywhere}.pelak-category-description h3{font-size:15px;margin:8px 0 0}.pelak-category-description p{margin:4px 0}.pelak-category-contact{flex:1 0 100%;text-align:center}.pelak-category-contact summary{background:#16836b;color:white;padding:10px;border-radius:9px;min-height:44px;font-weight:750;cursor:pointer}.pelak-category-contact a{display:inline-block;padding:10px;color:#173451;font-weight:700}
@media(max-width:720px){.pelak-category-catalog-grid,.pelak-paper-grid{grid-template-columns:minmax(0,1fr)!important}.pelak-category-card:not(.pelak-category-card--full){display:grid;grid-template-columns:112px minmax(0,1fr);align-items:start;padding:8px!important;border-radius:15px;box-shadow:none}.pelak-category-card:not(.pelak-category-card--full) .pelak-category-card-media{width:112px;height:128px;aspect-ratio:auto;border-radius:10px;max-height:none}.pelak-category-card:not(.pelak-category-card--full) .pelak-category-card-copy{padding:0 8px!important}.pelak-category-card-copy h3{font-size:14px}.pelak-category-card:not(.pelak-category-card--full) .pelak-category-card-actions{padding:5px 0 0;background:transparent}.pelak-category-card:not(.pelak-category-card--full) .pelak-card-count{font-size:10px;padding:2px 4px;bottom:3px;left:3px}.pelak-category-card:not(.pelak-category-card--full) :is(.pelak-card-next,.pelak-card-prev){width:28px;min-width:28px;height:36px;font-size:19px}.pelak-category-dialog{width:calc(100% - 12px);max-height:calc(100dvh - 12px);padding:10px}}
`;document.head.append(style);}
 const card=el('article');card.className='pelak-category-card'+(category==='auto'?' pelak-category-card--auto':'')+(full?' pelak-category-card--full':'');
 const media=el('div');media.className='pelak-category-card-media';const image=el('img');image.alt='عکس آگهی '+(row.title??row.name??'');image.loading='eager';image.decoding='async';image.hidden=true;
 const fallback=el('div');fallback.className='pelak-category-card-fallback';fallback.append(symbol(category),el('span',names[category]??'پلاک'));media.append(fallback,image);
 const source=(store?[row.avatar_path]:category==='lost_documents'?[]:category==='auto'?row.image_paths??[]:row.photo_paths??[]).filter(path=>typeof path==='string'&&!path.includes('..')&&(category==='auto'&&!store||path.startsWith(row.id+'/'))).slice(0,8);
 let index=0,epoch=0,closed=false,observer=null,touch=null,loadedPath=null,loadedScope=null,poster=null;
 const signer=createCategoryPhotoSigner(db,row,{category,store});
 // Display already-painted pixels of exactly the same published first photo
 // while the fresh full-size URL is authorized. No URL/bytes are stored.
 const previous=full&&sourceCard?.isConnected?coverSources.get(sourceCard)?.():null;
 if(previous&&signer.scope()!==null&&previous.id===row.id&&previous.category===category&&previous.path===source[0]&&previous.image.complete&&previous.image.naturalWidth){
  const painted=previous.image,canvas=el('canvas'),scale=Math.min(1,640/Math.max(painted.naturalWidth,painted.naturalHeight));
  canvas.width=Math.max(1,Math.round(painted.naturalWidth*scale));canvas.height=Math.max(1,Math.round(painted.naturalHeight*scale));
  canvas.setAttribute('aria-hidden','true');canvas.className='pelak-category-instant-cover';canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none';
  try{const ctx=canvas.getContext('2d');if(ctx){ctx.drawImage(painted,0,0,canvas.width,canvas.height);media.append(canvas);poster=canvas;fallback.hidden=true;}}catch{}
 }
 const discardPoster=()=>{poster?.remove();poster=null;};
 if(!full&&!store)coverSources.set(card,()=>!closed&&card.isConnected&&!image.hidden&&loadedPath===source[0]&&source[0]&&loadedScope!==null&&loadedScope===signer.scope()?{id:row.id,category,path:loadedPath,image}:null);
 const counter=el('small');counter.className='pelak-card-count';
 const show=async()=>{
  if(closed||!source.length||!db?.storage?.from)return;
  observer?.disconnect();observer=null;const seq=++epoch;counter.textContent=(index+1).toLocaleString('fa-IR')+' از '+source.length.toLocaleString('fa-IR');
  if(index!==0)discardPoster();loadedPath=null;loadedScope=null;image.hidden=true;fallback.hidden=!!poster;
  const path=source[index],options=categoryPhotoOptions({full,narrow:globalThis.matchMedia?.('(max-width:720px)').matches,connection:globalThis.navigator?.connection});
  const active=()=>!closed&&seq===epoch&&card.isConnected;
  const paint=async(original=false)=>{
   const opts=original?undefined:options,requestedScope=signer.scope();let task;
   try{
    task=signer.sign(path,opts);const url=await task;if(!active())return;
    const failed=()=>{if(!active())return;signer.invalidate(path,opts,task);image.hidden=true;fallback.hidden=false;discardPoster();if(!original)void paint(true);};
    const loaded=()=>{if(!active()||image.getAttribute('src')!==url||!image.complete||!image.naturalWidth||image.currentSrc!==new URL(url,document.baseURI).href)return;loadedPath=path;loadedScope=requestedScope!==null&&requestedScope===signer.scope()?requestedScope:null;image.hidden=false;fallback.hidden=true;discardPoster();};
    image.onload=loaded;image.onerror=failed;
    if(image.getAttribute('src')!==url)image.src=url;
    if(image.complete&&image.naturalWidth)loaded();
   }catch{if(active()){if(!original)void paint(true);else{discardPoster();fallback.hidden=false;}}}
  };
  void paint(full);
 };
 function step(delta){if(source.length<2)return;index=(index+delta+source.length)%source.length;void show();}
 if(source.length){counter.textContent='۱ از '+source.length.toLocaleString('fa-IR');media.append(counter);if(source.length>1){const prev=btn('‹',()=>step(-1)),next=btn('›',()=>step(1));prev.className='pelak-card-prev';next.className='pelak-card-next';prev.setAttribute('aria-label','عکس قبلی');next.setAttribute('aria-label','عکس بعدی');media.append(prev,next);media.addEventListener('pointerdown',e=>{touch={x:e.clientX,y:e.clientY};});media.addEventListener('pointerup',e=>{if(!touch)return;const dx=e.clientX-touch.x,dy=e.clientY-touch.y;touch=null;if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)*1.2)step(dx>0?1:-1);});media.addEventListener('pointercancel',()=>{touch=null;});}
  if(!prime&&!full&&typeof IntersectionObserver==='function'){observer=new IntersectionObserver(entries=>{if(observer&&entries.some(e=>e.isIntersecting))void show();},{rootMargin:'160px'});observer.observe(card);}else queueMicrotask(()=>{void show();});
 }

 const copy=el('div');copy.className='pelak-category-card-copy';copy.append(el('h3',row.title??row.name??''));if(category!=='auto')copy.append(el('p',[row.city,names[category],row.intent==='wanted'?(category==='services'?'درخواست خدمات':'درخواست خرید'):null].filter(Boolean).join(' · ')));
 if(category==='auto'&&!full){const specs=[row.make,row.model,row.year].filter(Boolean);if(specs.length)copy.append(el('p',specs.join(' · ')));const chips=el('div');chips.className='pelak-category-car-chips';for(const value of [row.country,row.city,({'ready_delivery':'آماده تحویل','preorder':'پیش‌فروش'}[row.vehicle_status]||(/^[\u0600-\u06ff\s]+$/.test(row.vehicle_status||'')?row.vehicle_status:null)),row.mileage_km==null?null:Number(row.mileage_km).toLocaleString('fa-IR')+' کیلومتر'].filter(Boolean)){const label=el('span',value);chips.append(label);}copy.append(chips);}const price=amount(row);if(price)copy.append(el('strong',price));if(category==='property'&&!store&&!full){let facts;try{facts=JSON.parse(row.details)}catch{}if(facts&&typeof facts==='object'){const extra=['نوع معامله','نوع درخواست خرید یا اجاره','نوع ملک','متراژ (متر مربع)','تعداد اتاق','مبلغ رهن یا ودیعه (تومان)','اجاره ماهانه (تومان)'].map(k=>typeof facts[k]==='string'&&facts[k]?k+': '+facts[k]:null).filter(Boolean);if(extra.length)copy.append(el('p',extra.slice(0,5).join(' · ')));}}
 if(row.published_at&&Number.isFinite(Date.parse(row.published_at))){const time=el('time','انتشار: '+new Date(row.published_at).toLocaleDateString('fa-IR'));time.dateTime=row.published_at;copy.append(time);}
 const actions=el('div');actions.className='pelak-category-card-actions';
 const url=publicAdURL(row,{store});
 // Use canonical .ir links only for sharing new categories; preserve the gallery click paths.
 const shareUrl=url&&row.category!=='auto'?'https://pelakauto.ir/market/'+(store?'shop':'ad')+'/'+String(row.id).toLowerCase()+'/':url;
 if(!full&&onOpen)actions.append(btn(store?'مشاهدهٔ فروشگاه':'مشاهدهٔ آگهی کامل ←',()=>onOpen(card)));
 else if(!full&&!store&&category!=='auto')actions.append(btn('مشاهدهٔ آگهی کامل ←',()=>openCategoryDetail(row,{db,sourceCard:card})));
 else if(!full&&url){const a=el('a',store?'مشاهدهٔ فروشگاه':'مشاهدهٔ آگهی کامل');a.href=url;actions.append(a);}
 if(full&&/^\+98[0-9]{10}$/.test(row.contact_phone??'')){const group=el('details'),summary=el('summary','تماس با آگهی‌دهنده'),a=el('a','تماس تلفنی'),sms=el('a','ارسال پیامک');group.className='pelak-category-contact';a.href='tel:'+row.contact_phone;sms.href='sms:'+row.contact_phone;group.append(summary,a,sms);actions.append(group);}
 if((full||store||category==='auto')&&share&&shareUrl){const b=btn('اشتراک‌گذاری',async()=>{const link=new URL(shareUrl,category==='auto'?'https://pelakauto.ir':location.origin).href;try{if(navigator.share){await navigator.share({title:row.title??row.name,url:link});return;}if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(link);b.textContent='لینک کپی شد';return;}}catch(e){if(e?.name==='AbortError')return;}const field=el('input');field.readOnly=true;field.value=link;field.setAttribute('aria-label','لینک آگهی');actions.append(field);field.select();});actions.append(b);}
 let reportButton=null;const enableReport=()=>{if(closed||reportButton||!full||store||category==='auto'||!idPattern.test(String(row.id))||!window.PelakCategorySafetyReady)return;reportButton=btn('گزارش',()=>void showCategoryReport(db,row.id));reportButton.setAttribute('aria-label','گزارش تخلف آگهی');actions.append(reportButton);};
 enableReport();if(!reportButton)window.addEventListener('pelak:category-safety-ready',enableReport,{once:true});
 card.append(media,copy);
 if(full){let facts={};try{facts=JSON.parse(row.details)||{}}catch{}const specs=el('dl'),desc=el('div');specs.className='pelak-category-specs';desc.className='pelak-category-description';for(const [key,val] of Object.entries(facts)){if(typeof val!=='string'||!val.trim())continue;if(/توضیحات|شرح|متن آگهی/.test(key)){desc.append(el('h3',key),el('p',val));}else{const item=el('div');item.append(el('dt',key),el('dd',val));specs.append(item);}}if(specs.children.length)card.append(specs);if(desc.children.length)card.append(desc);if(category==='property')card.append(el('p','مالکیت ملک توسط پلاک استعلام نشده است.'));}
 card.append(actions);
 return {node:card,dispose(){closed=true;epoch++;observer?.disconnect();signer.clear();coverSources.delete(card);discardPoster();window.removeEventListener('pelak:category-safety-ready',enableReport);}};
}

let opened=null;
export function closeCategoryDetail(){opened?.close();}
export function openCategoryDetail(row,{db,sourceCard=null}={}){
 closeCategoryDetail();
 const prior=document.activeElement,dialog=el('dialog'),head=el('header'),title=el('h2',row.title??row.name??'آگهی'),close=btn('×',()=>dialog.close());
 dialog.className='pelak-category-dialog';title.id='pelak-category-detail-title';dialog.setAttribute('aria-labelledby',title.id);close.setAttribute('aria-label','بستن جزئیات آگهی');head.append(title,close);
 const card=createCategoryCard(row,{db,full:true,sourceCard});dialog.append(head,card.node);document.body.append(dialog);opened=dialog;
 dialog.addEventListener('close',()=>{card.dispose();dialog.remove();if(opened===dialog)opened=null;if(prior?.isConnected)prior.focus();},{once:true});
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
 dialog.showModal();close.focus();
 return ()=>{if(dialog.open)dialog.close();};
}

