import {mountCategoryHeader} from './pelak-category-ticker.mjs';
import {categoryDirectoryLoaders} from './pelak-category-directory-loaders.mjs';
import {mountCategoryPublic} from './pelak-category-media.mjs';
import {mountCategorySeller,mountCategoryReview,categoryLabels} from './pelak-category-drafts.mjs';
import {mountStorefrontDirectory,mountStorefrontOwner,mountStorefrontReview} from './pelak-storefronts.mjs';
import {mountNewspaper} from './pelak-newspaper.mjs';
import {createPreviewDB} from './pelak-category-preview-fixture.mjs';
import './pelak-category-ticker.css';
import './pelak-newspaper.css';
import './pelak-category-owner-preview.css';
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(text,action)=>{const b=el('button',text);b.type='button';b.className='btn outline';b.onclick=action;return b;};
const types={auto:'نمایشگاه خودرو',motor:'فروشگاه موتورسیکلت',parts:'فروشگاه قطعات',property:'دفتر مشاور املاک',stay:'اقامتگاه',business:'کسب‌وکار'};
const previewNote='این صفحه برای بررسی ظاهر و گردش کار است. داده‌ها نمونه‌اند و بعد از خروج پاک می‌شوند؛ مشخصات واقعی وارد نکن.';
export function openOwnerPreview(root,realDB){
 let alive=true,stopUI=null;
 const check=realDB.rpc('pelak_my_admin_role');
 root.textContent='در حال بررسی دسترسی…';
 Promise.resolve(check).then(r=>{
  if(!alive)return;
  if(r.error||r.data!=='super_admin'){root.textContent='این صفحه فقط برای مدیر اصلی پلاک در دسترس است.';return;}
  stopUI=mountIntegrated(root);
 }).catch(()=>{if(alive)root.textContent='دسترسی بررسی نشد؛ این تب را دوباره باز کن.';});
 const sub=realDB.auth?.onAuthStateChange?.((event)=>{
  if(!alive||event!=='SIGNED_OUT')return;
  alive=false;stopUI?.();stopUI=null;root.textContent='از حساب خارج شدی.';
 });
 return ()=>{alive=false;stopUI?.();stopUI=null;sub?.data?.subscription?.unsubscribe?.();root.replaceChildren();};
}
function mountIntegrated(root){
 const db=createPreviewDB(),wrapper=el('div'),navigation=el('div'),area=el('div'),dashboard=el('div'),notice=el('p',previewNote);
 wrapper.className='pelak-category-owner-preview';notice.className='pelak-preview-note';notice.setAttribute('role','note');
 let activeCategory='auto',stop=null,childStop=null,view='browse',adminView='listings';
 const dispose=()=>{stop?.();childStop?.();stop=null;childStop=null;area.replaceChildren();dashboard.replaceChildren();};
 const top=btn('مشاهدهٔ سایت نمونه',()=>changeMode('browse'));const admin=btn('مدیریت پلاک (نمونه)',()=>changeMode('admin'));
 const modes=el('div');modes.className='pelak-preview-actions';modes.append(top,admin);wrapper.append(notice,modes,navigation,area,dashboard);root.replaceChildren(wrapper);
 const status=el('p');status.setAttribute('role','status');wrapper.append(status);
 wrapper.addEventListener('click',event=>{const a=event.target?.closest?.('a[href^="tel:"]');if(a){event.preventDefault();status.textContent='این شماره نمونه است؛ تماس برقرار نمی‌شود.';}});
 const realCar=()=>{const a=el('a','رفتن به فهرست واقعی خودرو');a.href='/ads/';return a;};
 function changeMode(mode){view=mode;display();}
 function owner(kind){
  view='owner';dispose();status.textContent='';modeUI();
  const heading=el('h2','پنل مالک · '+types[kind]);
  const actions=el('div'),body=el('div');actions.className='pelak-preview-actions';
  const p=btn('پروفایل من',()=>panel('profile')),ads=btn('آگهی‌های من',()=>panel('drafts'));
  actions.append(p,ads,btn('بازگشت به بخش',()=>changeMode('browse')));area.append(heading,actions,body);
  function panel(state){
   childStop?.();childStop=null;body.replaceChildren();
   p.setAttribute('aria-pressed',String(state==='profile'));ads.setAttribute('aria-pressed',String(state==='drafts'));
   if(state==='profile'){
    if(kind==='auto'){
     const a=el('a','پنل نمایشگاه‌دار فعلی');a.href='/?pelakView=dealer-manage';body.append(el('p','پنل نمایشگاه خودرو از قبل در پلاک وجود دارد.'),a);
    }else childStop=mountStorefrontOwner(body,db,{category:kind});
   }else if(kind==='auto'){
    const a=el('a','آگهی‌های خودرو در پلاک');a.href='/?pelakView=sell';body.append(a);
   }else childStop=mountCategorySeller(body,db,{category:kind==='business'?'newspaper':kind,mediaEnabled:true});
  }
  panel('profile');
 }
 function browse(k){
  if(view!=='browse')return;
  if(k==='auto'){
   area.append(el('h2','آگهی‌های خودرو'),el('p','فهرست و ثبت آگهی خودرو همان بخش فعلی پلاک است.'),realCar(),btn('پنل نمایشگاه‌دار',()=>owner(k)));
   return;
  }
  if(k==='payments'){
   const wrap=el('div');wrap.className='pelak-preview-actions';area.append(el('h2','خدمات پرداخت'),el('p','صفحه‌های قبضینو جدا از پلاک باز می‌شوند.'));
   for(const [label,url] of [['خلافی خودرو','https://ghabzino.com/trafficfines'],['پرداخت قبض','https://ghabzino.com/bills'],['خرید شارژ','https://ghabzino.com/topup']]){const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';wrap.append(a);}area.append(wrap);return;
  }
  if(k==='newspaper'){stop=mountNewspaper(area,db,{canSubmit:true});return;}
  const cards=el('div'),directory=el('div'),actions=el('div');actions.className='pelak-preview-actions';
  actions.append(btn('پنل مالک '+types[k],()=>owner(k)));
  area.append(actions,cards,directory);
  if(['motor','parts'].includes(k))stop=mountCategoryPublic(cards,db,{category:k});
  else if(['property','stay'].includes(k))cards.append(el('h2',categoryLabels[k]),el('p','در این نسخه، ثبت و بررسی خصوصی است و انتشار عمومی فعال نیست.'));
  childStop=mountStorefrontDirectory(directory,db,{category:k});
 }
 function modeUI(){
  top.setAttribute('aria-pressed',String(view!=='admin'));admin.setAttribute('aria-pressed',String(view==='admin'));navigation.hidden=view==='admin';area.hidden=view==='admin';
  dashboard.hidden=view!=='admin';
 }
 function display(){
  dispose();status.textContent='';modeUI();
  if(view==='admin'){
   const a=el('div'),b=el('div');a.className='pelak-preview-actions';
   const list=btn('صف آگهی‌ها',()=>{adminView='listings';display();}),shops=btn('صف دفتر، فروشگاه و اقامتگاه',()=>{adminView='shops';display();});
   list.setAttribute('aria-pressed',String(adminView==='listings'));shops.setAttribute('aria-pressed',String(adminView==='shops'));
   a.append(list,shops);dashboard.append(a,b);
   stop=adminView==='listings'?mountCategoryReview(b,db,{mediaEnabled:true}):mountStorefrontReview(b,db);return;
  }
  if(view==='browse')browse(activeCategory);
 }
 const ticker=mountCategoryHeader(navigation,{
  loaders:categoryDirectoryLoaders(db),
  onChange:k=>{activeCategory=k;view='browse';display();},
  onOpen:(k,id)=>{status.textContent=k==='auto'?'نمایشگاه نمونه است؛ فهرست واقعی خودرو از لینک همین بخش باز می‌شود.':'این فروشگاه نمونه است؛ کارت‌های این دسته زیر همین تب قرار دارند.';},
 });
 return ()=>{dispose();ticker.destroy();db.disconnect();root.replaceChildren();};
}
window.pelakMountCategoryPreview=openOwnerPreview;
