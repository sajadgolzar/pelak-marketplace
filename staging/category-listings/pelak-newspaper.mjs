import {tradeGroups,tradeById,findTrades,normalizeTrade} from './pelak-trade-taxonomy.mjs';
import {createCategoryMediaAPI} from './pelak-category-media.mjs';
import {mountCategorySeller} from './pelak-category-drafts.mjs';
const e=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
function readFields(details){try{const x=JSON.parse(details);return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}catch{return {};}}
function bodyOf(details,kind){const x=readFields(details)[kind==='jobs'?'شرح موقعیت':kind==='newspaper'?'متن آگهی':'توضیحات'];return typeof x==='string'?x.trim():'';}
const names=Object.freeze({newspaper:'آگهی‌های روزنامه‌ای',jobs:'فرصت‌های شغلی',lost_items:'گمشده و پیداشده',lost_documents:'مدارک مفقودی',roommates:'هم‌خانه'});
const glyphs={newspaper:'M5 3h14v18H5zM8 7h8v4H8zM8 15h8m-8 3h5',jobs:'M3 8h18v12H3zM8 8V5h8v3M3 13h18m-10 0v2h2v-2',lost_items:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 6 6',lost_documents:'M6 3h8l4 4v14H6zM14 3v5h4m-9 4h6m-6 4h6',roommates:'m3 11 9-7 9 7M5 10v10h14V10m-9 10v-6h4v6'};
function sectionIcon(k){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');path.setAttribute('d',glyphs[k]);svg.append(path);return svg;}
const registerLabels=Object.freeze({newspaper:'ثبت آگهی روزنامه‌ای',jobs:'ثبت فرصت شغلی',lost_items:'ثبت گمشده یا پیداشده',lost_documents:'ثبت اطلاعیهٔ مفقودی',roommates:'ثبت آگهی هم‌خانه'});
const intros=Object.freeze({newspaper:'آگهی‌های منتشرشده در پلاک',jobs:'فرصت‌های شغلی اخیر؛ تماس مستقیم با کارفرما',lost_items:'آگهی وسایل گمشده و پیداشده',lost_documents:'اطلاعیهٔ مردمی مفقودی؛ جایگزین اعلام رسمی نیست',roommates:'پیدا کردن هم‌خانه یا اتاق در خانهٔ مشترک'});
function noticeFacts(kind,data){
 const keys={lost_items:['وضعیت','نوع وسیله','محدودهٔ تقریبی'],lost_documents:['نوع مدرک','محدودهٔ تقریبی'],roommates:['نوع درخواست','محلهٔ تقریبی','سهم ماهانه (تومان)']};
 return (keys[kind]??[]).map(k=>data[k]).filter(v=>typeof v==='string'&&v.trim());
}
function jobFacts(data){return [tradeById[data['رستهٔ شغلی']]?.label,data['نام کارفرما'],data['نوع همکاری'],data['شیوهٔ کار']].filter(v=>typeof v==='string'&&v.trim());}
export function mountNewspaper(root,db,{canSubmit=false,openLogin}={}){
 const api=createCategoryMediaAPI(db),grid=e('div'),detail=e('section'),message=e('p'),controls=e('div'),editor=e('section');
 const wrapper=e('section');wrapper.className='pelak-paper-section';grid.className='pelak-paper-grid';detail.className='pelak-paper-detail';
 root.replaceChildren(wrapper);message.setAttribute('role','status');
 const button=(label,action)=>{const b=e('button',label);b.type='button';b.onclick=action;return b;};
 const h=e('h1','آگهی‌های روزنامه‌ای'),intro=e('p','آگهی‌های منتشرشده در پلاک'),sections=e('nav'),filters=e('div');
 sections.className='pelak-paper-subtabs';sections.setAttribute('aria-label','بخش‌های روزنامه');
 filters.className='pelak-paper-job-filters';filters.hidden=true;
 const jobSearch=e('input'),jobCity=e('select'),work=e('select'),trade=e('select');
 jobSearch.type='search';jobSearch.placeholder='عنوان شغل یا کارفرما';jobSearch.setAttribute('aria-label','جست‌وجوی عنوان شغل یا کارفرما');
 jobCity.setAttribute('aria-label','شهر');work.setAttribute('aria-label','شیوهٔ کار');trade.setAttribute('aria-label','رستهٔ شغلی');
 function opt(target,value,label){const a=e('option',label);a.value=value;target.append(a);}
 opt(work,'','همهٔ شیوه‌های کار');for(const mode of ['حضوری','دورکاری','ترکیبی'])opt(work,mode,mode);
 opt(trade,'','همهٔ رسته‌ها');for(const group of tradeGroups){const og=e('optgroup');og.label=group.label;for(const t of group.trades)opt(og,t.id,t.label);trade.append(og);}
 filters.append(jobSearch,jobCity,work,trade);
 wrapper.append(h,intro,sections,filters,controls,message,grid,detail,editor);
 let alive=true,active=0,unmountEditor=null,kind='newspaper',displayedRows=[];
 const modes=Object.fromEntries(Object.entries(names).map(([key,label])=>{const b=button(label,()=>choose(key));b.prepend(sectionIcon(key));return [key,b];}));
 sections.append(...Object.values(modes));
 function choose(key){
  if(!Object.hasOwn(modes,key))return;
  kind=key;unmountEditor?.();unmountEditor=null;
  for(const [id,b] of Object.entries(modes))b.setAttribute('aria-pressed',String(id===kind));
  filters.hidden=kind!=='jobs';jobSearch.value='';work.value='';trade.value='';
  intro.textContent=intros[kind];
  if(register)register.textContent=registerLabels[kind];void load();
 }
 for(const field of [jobSearch,jobCity,work,trade])field.addEventListener(field===jobSearch?'input':'change',draw);
 const register=(canSubmit||openLogin)?button('ثبت آگهی روزنامه‌ای',()=>{
   if(!canSubmit){openLogin?.();return;}
   if(unmountEditor){unmountEditor();unmountEditor=null;return;}
   unmountEditor=mountCategorySeller(editor,db,{category:kind,mediaEnabled:true});
  }):null;
 if(register)controls.append(register);
 const observer='IntersectionObserver' in window?new IntersectionObserver(es=>{
  for(const entry of es)if(entry.isIntersecting){
   observer.unobserve(entry.target);const ready=waiting.get(entry.target);waiting.delete(entry.target);void ready?.();
  }
 },{rootMargin:'160px'}):null;
 const waiting=new WeakMap();
 function photo(path,id,alt,container){
  if(!path){container.append(e('span','عکس در دسترس نیست'));return;}
  const img=e('img');img.alt=alt;img.loading='lazy';img.decoding='async';img.width=480;img.height=300;
  img.addEventListener('error',()=>{if(img.isConnected)img.replaceWith(e('span','عکس در دسترس نیست'));},{once:true});
  container.append(img);
  const load=async()=>{try{const src=await api.preview(path,id);if(alive&&img.isConnected)img.src=src;}catch{if(alive&&img.isConnected)img.replaceWith(e('span','عکس در دسترس نیست'));}};
  if(observer){waiting.set(img,load);observer.observe(img);}else void load();
 }
 async function view(id){
  const turn=++active;message.textContent='در حال دریافت آگهی…';
  try{
   const row=await api.detail(id);if(!alive||turn!==active)return;
   if(!row||row.category!==kind){message.textContent='آگهی در دسترس نیست.';return;}
   grid.hidden=true;message.textContent='';
   const headline=e('h2',row.title);headline.tabIndex=-1;
   const back=button('بازگشت به آگهی‌ها',()=>{++active;detail.replaceChildren();grid.hidden=false;grid.querySelector('button')?.focus();});
   const gallery=e('div');gallery.className='pelak-paper-gallery';
   for(const path of (kind==='lost_documents'?[]:(row.photo_paths??[])).slice(0,8)){const figure=e('div');figure.className='pelak-paper-photo';gallery.append(figure);photo(path,row.id,'عکس آگهی '+row.title,figure);}
   const body=e('p',bodyOf(row.details,kind));body.className='pelak-paper-body';
   detail.replaceChildren(back,headline,e('p',[row.city,...(kind==='jobs'?jobFacts(readFields(row.details)):noticeFacts(kind,readFields(row.details)))].filter(Boolean).join(' · ')),...(gallery.children.length?[gallery]:[]),body);
   if(/^\+98[0-9]{10}$/.test(row.contact_phone??'')){const a=e('a',kind==='jobs'?'تماس با کارفرما':'تماس با آگهی‌دهنده');a.href='tel:'+row.contact_phone;detail.append(a);}
   headline.focus();
  }catch(error){if(alive&&turn===active)message.textContent=error.message;}
 }
 function draw(){
  const q=normalizeTrade(jobSearch.value), matches=new Set(findTrades(jobSearch.value).map(x=>x.id));
  const rows=kind==='jobs'?displayedRows.filter(r=>{
   const d=readFields(r.details), k=d['رستهٔ شغلی'];
   return (!q||normalizeTrade([r.title,d['نام کارفرما']].join(' ')).includes(q)||matches.has(k))
    &&(!jobCity.value||r.city===jobCity.value)&&(!work.value||d['شیوهٔ کار']===work.value)&&(!trade.value||k===trade.value);
  }):displayedRows;
  message.textContent=rows.length?'':kind==='jobs'?'فرصت شغلی با این فیلترها پیدا نشد.':'هنوز در این بخش آگهی منتشر نشده.';
  grid.replaceChildren(...rows.map(row=>{
   const card=e('article');card.className='pelak-paper-card';
   const b=button('',()=>void view(row.id));b.className='pelak-paper-card-link';
   const image=e('div');image.className='pelak-paper-photo';const copy=e('div');copy.className='pelak-paper-copy';
   const date=new Date(row.published_at), d=readFields(row.details);
   const facts=[row.city,...(kind==='jobs'?jobFacts(d):noticeFacts(kind,d)),Number.isFinite(date.valueOf())?new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium'}).format(date):''].filter(Boolean).join(' · ');
   const badge=e('span',names[kind]);badge.className='pelak-paper-badge';
   const more=e('span','مشاهدهٔ آگهی کامل');more.className='pelak-paper-card-more';
   copy.append(badge,e('h2',row.title),e('small',facts),e('p',bodyOf(row.details,kind)),more);
   if(kind==='newspaper'||(kind!=='lost_documents'&&row.photo_paths?.[0])){b.append(image);photo(row.photo_paths?.[0],row.id,'عکس آگهی '+row.title,image);}
   b.append(copy);card.append(b);return card;
  }));
 }
 async function load(){
  const turn=++active;displayedRows=[];grid.hidden=false;grid.replaceChildren();detail.replaceChildren();message.textContent='در حال دریافت آگهی‌ها…';
  try{
   const rows=await api.list(kind);if(!alive||turn!==active)return;
   displayedRows=rows;jobCity.replaceChildren();opt(jobCity,'','همهٔ شهرها');for(const city of [...new Set(rows.map(r=>r.city).filter(Boolean))])opt(jobCity,city,city);draw();
  }catch(error){if(alive&&turn===active)message.replaceChildren(e('span',error.message+' '),button('تلاش دوباره',()=>void load()));}
 }
 choose('newspaper');return ()=>{alive=false;++active;observer?.disconnect();unmountEditor?.();root.replaceChildren();};
}
