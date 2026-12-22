import {createCategoryMediaAPI} from './pelak-category-media.mjs';
import {mountCategorySeller} from './pelak-category-drafts.mjs';
const e=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
function bodyOf(details){try{const x=JSON.parse(details)?.['متن آگهی'];return typeof x==='string'?x.trim():'';}catch{return '';}}
export function mountNewspaper(root,db,{canSubmit=false,openLogin}={}){
 const api=createCategoryMediaAPI(db),grid=e('div'),detail=e('section'),message=e('p'),controls=e('div'),editor=e('section');
 const wrapper=e('section');wrapper.className='pelak-paper-section';grid.className='pelak-paper-grid';detail.className='pelak-paper-detail';
 root.replaceChildren(wrapper);message.setAttribute('role','status');
 const button=(label,action)=>{const b=e('button',label);b.type='button';b.onclick=action;return b;};
 const h=e('h1','آگهی‌های روزنامه‌ای'),intro=e('p','آگهی‌های منتشرشده در پلاک');
 wrapper.append(h,intro,controls,message,grid,detail,editor);
 let alive=true,active=0,unmountEditor=null;
 if(canSubmit||openLogin){
  controls.append(button('ثبت آگهی روزنامه‌ای',()=>{
   if(!canSubmit){openLogin?.();return;}
   if(unmountEditor){unmountEditor();unmountEditor=null;return;}
   unmountEditor=mountCategorySeller(editor,db,{category:'newspaper',mediaEnabled:true});
  }));
 }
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
   if(!row||row.category!=='newspaper'){message.textContent='آگهی در دسترس نیست.';return;}
   grid.hidden=true;message.textContent='';
   const headline=e('h2',row.title);headline.tabIndex=-1;
   const back=button('بازگشت به آگهی‌ها',()=>{++active;detail.replaceChildren();grid.hidden=false;grid.querySelector('button')?.focus();});
   const gallery=e('div');gallery.className='pelak-paper-gallery';
   for(const path of (row.photo_paths??[]).slice(0,8)){const figure=e('div');figure.className='pelak-paper-photo';gallery.append(figure);photo(path,row.id,'عکس آگهی '+row.title,figure);}
   const body=e('p',bodyOf(row.details));body.className='pelak-paper-body';
   detail.replaceChildren(back,headline,e('p',row.city),gallery,body);
   if(/^\+98[0-9]{10}$/.test(row.contact_phone??'')){const a=e('a','تماس با آگهی‌دهنده');a.href='tel:'+row.contact_phone;detail.append(a);}
   headline.focus();
  }catch(error){if(alive&&turn===active)message.textContent=error.message;}
 }
 async function load(){
  const turn=++active;grid.hidden=false;grid.replaceChildren();detail.replaceChildren();message.textContent='در حال دریافت آگهی‌ها…';
  try{
   const rows=await api.list('newspaper');if(!alive||turn!==active)return;
   message.textContent=rows.length?'':'هنوز آگهی روزنامه‌ای منتشر نشده.';
   grid.replaceChildren(...rows.map(row=>{
    const card=e('article');card.className='pelak-paper-card';
    const b=button('',()=>void view(row.id));b.className='pelak-paper-card-link';
    const image=e('div');image.className='pelak-paper-photo';
    const copy=e('div');copy.className='pelak-paper-copy';const date=new Date(row.published_at);
    const cityDate=[row.city,Number.isFinite(date.valueOf())?new Intl.DateTimeFormat('fa-IR',{dateStyle:'medium'}).format(date):''].filter(Boolean).join(' · ');
    copy.append(e('small',cityDate),e('h2',row.title),e('p',bodyOf(row.details)),e('span','مشاهدهٔ آگهی کامل'));
    b.append(image,copy);card.append(b);photo(row.photo_paths?.[0],row.id,'عکس آگهی '+row.title,image);return card;
   }));
  }catch(error){if(alive&&turn===active)message.replaceChildren(e('span',error.message+' '),button('تلاش دوباره',()=>void load()));}
 }
 void load();return ()=>{alive=false;++active;observer?.disconnect();unmountEditor?.();root.replaceChildren();};
}
