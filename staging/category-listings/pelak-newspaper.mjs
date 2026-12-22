import {tradeGroups,tradeById,findTrades,normalizeTrade} from './pelak-trade-taxonomy.mjs';
import {createCategoryMediaAPI} from './pelak-category-media.mjs';
import {mountCategorySeller} from './pelak-category-drafts.mjs';
const e=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
function readFields(details){try{const x=JSON.parse(details);return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}catch{return {};}}
function bodyOf(details,kind){const x=readFields(details)[kind==='jobs'?'شرح موقعیت':'متن آگهی'];return typeof x==='string'?x.trim():'';}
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
 const modes=Object.fromEntries([['newspaper','آگهی‌های روزنامه‌ای'],['jobs','فرصت‌های شغلی']].map(([key,label])=>[key,button(label,()=>choose(key))]));
 sections.append(...Object.values(modes));
 function choose(key){
  if(!Object.hasOwn(modes,key))return;
  kind=key;unmountEditor?.();unmountEditor=null;
  for(const [id,b] of Object.entries(modes))b.setAttribute('aria-pressed',String(id===kind));
  filters.hidden=kind!=='jobs';jobSearch.value='';work.value='';trade.value='';
  intro.textContent=kind==='jobs'?'فرصت‌های شغلی اخیر؛ تماس مستقیم با کارفرما':'آگهی‌های منتشرشده در پلاک';
  if(register)register.textContent=kind==='jobs'?'ثبت فرصت شغلی':'ثبت آگهی روزنامه‌ای';void load();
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
   for(const path of (row.photo_paths??[]).slice(0,8)){const figure=e('div');figure.className='pelak-paper-photo';gallery.append(figure);photo(path,row.id,'عکس آگهی '+row.title,figure);}
   const body=e('p',bodyOf(row.details,kind));body.className='pelak-paper-body';
   detail.replaceChildren(back,headline,e('p',[row.city,...(kind==='jobs'?jobFacts(readFields(row.details)):[])].filter(Boolean).join(' · ')),gallery,body);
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
  message.textContent=rows.length?'':kind==='jobs'?'فرصت شغلی با این فیلترها پیدا نشد.':'هنوز آگهی روزنامه‌ای منتشر نشده.';
  grid.replaceChildren(...rows.map(row=>{
   const card=e('article');card.className='pelak-paper-card';
   const b=button('',()=>void view(row.id));b.className='pelak-paper-card-link';
   const image=e('div');image.className='pelak-paper-photo';const copy=e('div');copy.className='pelak-paper-copy';
   const date=new Date(row.published_at), d=readFields(row.details);
   const facts=[row.city,...(kind==='jobs'?jobFacts(d):[]),Number.isFinite(date.valueOf())?new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium'}).format(date):''].filter(Boolean).join(' · ');
   copy.append(e('small',facts),e('h2',row.title),e('p',bodyOf(row.details,kind)),e('span','مشاهدهٔ آگهی کامل'));
   if(kind!=='jobs'||row.photo_paths?.[0]){b.append(image);photo(row.photo_paths?.[0],row.id,'عکس آگهی '+row.title,image);}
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
