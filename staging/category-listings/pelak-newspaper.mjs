import {mountSearchableSelect} from './pelak-searchable-select.mjs';
import {restoreBrowseField} from './pelak-browse-filters.mjs';
import {geographicMatch,annotateGeography,withPublicPointFields} from '../../pelak-geography-core.mjs';
import {applySearchLocation} from './pelak-all-category-search.mjs';
import {bindNearEnd} from './pelak-near-end.mjs';
import {createCategoryCard,openCategoryDetail,closeCategoryDetail} from './pelak-category-card.mjs';
import {tradeGroups,tradeById,findTrades,normalizeTrade} from './pelak-trade-taxonomy.mjs';
import {createCategoryMediaAPI} from './pelak-category-media.mjs';
import {mountCategoryOwnerRoute} from './pelak-category-owner-route.mjs';
const e=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
function readFields(details){try{const x=JSON.parse(details);return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}catch{return {};}}
function bodyOf(details,kind){const x=readFields(details)[kind==='jobs'?'شرح موقعیت':kind==='newspaper'?'متن آگهی':'توضیحات'];return typeof x==='string'?x.trim():'';}
const names=Object.freeze({newspaper:'آگهی‌های روزنامه‌ای',jobs:'فرصت‌های شغلی',lost_items:'گمشده و پیداشده',roommates:'هم‌خانه'});
const glyphs={newspaper:'M5 3h14v18H5zM8 7h8v4H8zM8 15h8m-8 3h5',jobs:'M3 8h18v12H3zM8 8V5h8v3M3 13h18m-10 0v2h2v-2',lost_items:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 6 6',lost_documents:'M6 3h8l4 4v14H6zM14 3v5h4m-9 4h6m-6 4h6',roommates:'m3 11 9-7 9 7M5 10v10h14V10m-9 10v-6h4v6'};
function sectionIcon(k){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');path.setAttribute('d',glyphs[k]);svg.append(path);return svg;}
const registerLabels=Object.freeze({newspaper:'ثبت آگهی روزنامه‌ای',jobs:'ثبت فرصت شغلی',lost_items:'ثبت گمشده یا پیداشده',roommates:'ثبت آگهی هم‌خانه'});
const intros=Object.freeze({newspaper:'آگهی‌های منتشرشده در پلاک',jobs:'فرصت‌های شغلی اخیر؛ تماس مستقیم با کارفرما',lost_items:'آگهی‌های وسایل و مدارک گمشده یا پیداشده',roommates:'پیدا کردن هم‌خانه یا اتاق در خانهٔ مشترک'});
function noticeFacts(kind,data){
 const keys={lost_items:['وضعیت','نوع وسیله','محدودهٔ تقریبی'],lost_documents:['نوع مدرک','محدودهٔ تقریبی'],roommates:['نوع درخواست','محلهٔ تقریبی','سهم ماهانه (تومان)']};
 return (keys[kind]??[]).map(k=>data[k]).filter(v=>typeof v==='string'&&v.trim());
}
function jobFacts(data){return [tradeById[data['رستهٔ شغلی']]?.label,data['نام کارفرما'],data['نوع همکاری'],data['شیوهٔ کار']].filter(v=>typeof v==='string'&&v.trim());}
export function mountNewspaper(root,db,{canSubmit=false,openLogin,initialId=null,initialSection=null,location,onSectionChange,initialFilters={}}={}){
 const api=createCategoryMediaAPI(db),grid=e('div'),detail=e('section'),message=e('p'),controls=e('div'),editor=e('section');
 const wrapper=e('section');wrapper.className='pelak-paper-section';grid.className='pelak-paper-grid';detail.className='pelak-paper-detail';
 root.replaceChildren(wrapper);message.setAttribute('role','status');
 const button=(label,action)=>{const b=e('button',label);b.type='button';b.onclick=action;return b;};
 const h=e('h1','آگهی‌های روزنامه‌ای'),intro=e('p','آگهی‌های منتشرشده در پلاک'),sections=e('nav'),filters=e('div');
 sections.className='pelak-paper-subtabs';sections.setAttribute('aria-label','بخش‌های روزنامه');
 filters.className='pelak-paper-job-filters';filters.hidden=false;
 const jobSearch=e('input'),jobCity=e('select'),work=e('select'),trade=e('select');
 jobSearch.type='search';jobSearch.placeholder='عنوان شغل یا کارفرما';jobSearch.setAttribute('aria-label','جست‌وجوی عنوان شغل یا کارفرما');
 jobCity.setAttribute('aria-label','شهر');work.setAttribute('aria-label','شیوهٔ کار');trade.setAttribute('aria-label','رستهٔ شغلی');
 function opt(target,value,label){const a=e('option',label);a.value=value;target.append(a);}
 opt(work,'','همهٔ شیوه‌های کار');for(const mode of ['حضوری','دورکاری','ترکیبی'])opt(work,mode,mode);
 opt(trade,'','همهٔ رسته‌ها');for(const group of tradeGroups){const og=e('optgroup');og.label=group.label;for(const t of group.trades)opt(og,t.id,t.label);trade.append(og);}
 filters.append(jobSearch,...(!location?[jobCity]:[]),work,trade);const tradePicker=mountSearchableSelect(trade,{matches:q=>new Set(findTrades(q).map(t=>t.id))});
 const more=button('آگهی‌های بیشتر',()=>{});more.onclick=null;wrapper.append(h,intro,sections,filters,controls,message,grid,more,detail,editor);const pager=bindNearEnd(more,fetchPage);
 let firstChoose=true,alive=true,active=0,unmountEditor=null,kind='newspaper',displayedRows=[],cards=[],offset=0,hasMore=false;const seen=new Set();
 const modes=Object.fromEntries(Object.entries(names).map(([key,label])=>{const b=button(label,()=>choose(key));b.dataset.newspaperCategory=key;b.prepend(sectionIcon(key));return [key,b];}));
 sections.append(...Object.values(modes));
 function choose(key){
  if(!Object.hasOwn(modes,key))return;
  kind=key;unmountEditor?.();unmountEditor=null;
  for(const [id,b] of Object.entries(modes))b.setAttribute('aria-pressed',String(id===kind));
  filters.hidden=false;jobSearch.placeholder=kind==='jobs'?'عنوان شغل یا کارفرما':'جستجو در آگهی‌های روزنامه‌ای';jobSearch.setAttribute('aria-label',kind==='jobs'?'جست‌وجوی عنوان شغل یا کارفرما':'جستجو در آگهی‌های روزنامه‌ای');work.hidden=trade.hidden=kind!=='jobs';jobSearch.value='';work.value='';trade.value='';if(firstChoose)for(const field of [jobSearch,jobCity,work,trade])restoreBrowseField(field,initialFilters);firstChoose=false;tradePicker.sync();
  intro.textContent=intros[kind];
  if(register)register.textContent=registerLabels[kind];if(!initialId)void load();onSectionChange?.(kind);
 }
 let filterTimer;for(const field of [jobSearch,jobCity,work,trade])field.addEventListener(field===jobSearch?'input':'change',()=>{clearTimeout(filterTimer);++active;pager.reset(false);filterTimer=setTimeout(load,field===jobSearch?280:0);});
 const register=(canSubmit||openLogin)?button('ثبت آگهی روزنامه‌ای',()=>{
   if(!canSubmit){openLogin?.();return;}
   if(unmountEditor){unmountEditor();unmountEditor=null;return;}
   unmountEditor=mountCategoryOwnerRoute(editor,db,{params:new URLSearchParams({category:kind,panel:'listing',mode:'register'}),mediaEnabled:true,onSignIn:()=>openLogin?.({route:'category',category:kind,panel:'listing',initialIntent:'offer',marketGroup:''})});
  }):null;
 if(register){register.dataset.pelakPublicRegister='';controls.append(register);}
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
 async function view(id,sourceCard=null){
  const turn=++active;pager.reset(false);message.textContent='در حال دریافت آگهی…';
  try{
   const row=await api.detail(id);if(!alive||turn!==active)return;
   if(!row||!(row.category===kind||kind==='lost_items'&&row.category==='lost_documents')){message.textContent='آگهی در دسترس نیست.';return;}
   message.textContent='';openCategoryDetail(row,{db,sourceCard});if(!seen.size)load();else pager.reset(hasMore);

  }catch(error){if(alive&&turn===active)message.textContent=error.message;}
 }
 function draw(rows){
  for(const row of rows){if(seen.has(row.id)||geographicMatch(row,location)==='outside')continue;seen.add(row.id);const card=createCategoryCard(row,{db,category:row.category,onOpen:sourceCard=>void view(row.id,sourceCard)});annotateGeography(card.node,row,location);cards.push(card);grid.append(card.node);}
  message.textContent=seen.size?'':hasMore?'در حال بررسی آگهی‌های بیشتر…':kind==='jobs'?'فرصت شغلی با این فیلترها پیدا نشد.':'هنوز در این بخش آگهی منتشر نشده.';
 }
 async function fetchPage(){const turn=active,old=offset,k=kind;message.textContent='در حال دریافت آگهی‌ها…';
  try{let q=db.from('pelak_category_public_listings').select(withPublicPointFields('id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,published_at,expires_at,storefront_id',location));q=k==='lost_items'?q.in('category',['lost_items','lost_documents']):q.eq('category',k);
   if(location)q=applySearchLocation(q,location);else if(jobCity.value)q=q.eq('city',jobCity.value);
   {const term=String(jobSearch.value).normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100);if(term){const ids=(k==='jobs'?findTrades(term):[]).slice(0,8).map(x=>x.id).filter(x=>/^[a-z0-9-]+$/.test(x));q=q.or(['title','details'].map(f=>f+'.ilike.%'+term+'%').concat(ids.map(x=>'details.ilike.%'+x+'%')).join(','));}if(k==='jobs'&&trade.value)q=q.ilike('details','%'+trade.value+'%');if(k==='jobs'&&work.value)q=q.ilike('details','%'+work.value+'%');}
   const r=await q.order('published_at',{ascending:false}).order('id',{ascending:false}).range(old,old+9);if(!alive||turn!==active)return false;if(r.error||!Array.isArray(r.data))throw new Error('دریافت آگهی‌ها ناموفق بود.');const batch=r.data.slice(0,9);offset=old+batch.length;hasMore=r.data.length>9;draw(batch);return hasMore;
  }catch(e){if(alive&&turn===active)message.textContent=e.message;throw e;}
 }
 function load(){++active;offset=0;hasMore=false;seen.clear();displayedRows=[];grid.hidden=false;cards.splice(0).forEach(c=>c.dispose());grid.replaceChildren();detail.replaceChildren();pager.reset();void pager.start();}
 choose(initialSection==='lost_documents'?'lost_items':Object.hasOwn(names,initialSection)?initialSection:'newspaper');if(initialId&&/^[0-9a-f-]{36}$/i.test(initialId)){void view(initialId);initialId=null;}else if(initialId){initialId=null;load();}return ()=>{closeCategoryDetail();alive=false;++active;clearTimeout(filterTimer);pager.close();cards.splice(0).forEach(c=>c.dispose());observer?.disconnect();unmountEditor?.();tradePicker.dispose();root.replaceChildren();};
}
