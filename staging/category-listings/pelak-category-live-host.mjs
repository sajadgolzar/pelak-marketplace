import {mountCompactCategory} from './pelak-compact-browse.mjs';
import {captureBrowseFilters} from './pelak-browse-filters.mjs';
import {categoryShellDescriptors,installCategoryShellStyles} from './pelak-category-shell.mjs';
import {mountLiveCategoryEntry,publicRoutes,categoryViews} from './pelak-category-live-entry.mjs';
import {mountAllCategorySearch} from './pelak-all-category-search.mjs';
import {mountCategoryCatalog} from './pelak-category-catalog.mjs';
import {categoryDirectoryLoaders} from './pelak-category-directory-loaders.mjs';

// Host receives PELAK's actual initialized authenticated db. No synthetic data or
// new auth client. A release must supply an explicit capability allowlist.
export function attachPelakCategoryHome({db,capabilities={},doc=document,win=window}={}){
 if(!db?.auth?.getUser||!Array.isArray(capabilities.public)||!capabilities.public.length)return ()=>{};
 const cars=doc.getElementById('cars'),home=doc.getElementById('home'),header=doc.querySelector('header.nav.pelak-premium-header');
 if(!cars||!home||!header||doc.getElementById('pelakRealCategoryTabs'))return ()=>{};
 const make=(tag,label)=>{const a=doc.createElement(tag);if(label!==undefined)a.textContent=label;return a;};
 const tabs=make('nav');tabs.id='pelakRealCategoryTabs';tabs.className='pelak-real-category-tabs';tabs.setAttribute('aria-label','دسته‌بندی آگهی‌های پلاک');
 const host=make('section');host.id='pelakRealCategoryHost';host.hidden=true;host.dir='rtl';
 const banner=make('div'),contents=make('div');banner.className='pelak-real-category-banner';host.append(banner,contents);
 installCategoryShellStyles(doc);const descriptors=categoryShellDescriptors;
 const routes=Object.fromEntries(Object.entries(publicRoutes).map(([p,k])=>[k,p]));
 const live=Object.keys(descriptors).filter(k=>k==='all'||k==='auto'||k==='payments'||capabilities.public.includes(k)||capabilities.privateDrafts?.includes(k));
 const byCategory={},selectedViews={};const vehicleTabs=doc.getElementById('pelakVehicleSubtabs');let current='auto',activeView='ads',marketSection='all',newspaperSection='newspaper',stop=null,compactStop=null,version=0,closed=false,carouselTimer=null,loadingStores=false,bannerVersion=0;
 const nav=win.pelakNavigate;const getLocation=()=>win.PelakLocation?.get();const payment=doc.getElementById('pelakPaymentServices'),originalPaymentHidden=payment?.hidden??false;if(payment)payment.hidden=true;
 const loaders=categoryDirectoryLoaders(db);
 function close(){++version;clearInterval(carouselTimer);carouselTimer=null;compactStop?.();compactStop=null;stop?.();stop=null;contents.replaceChildren();banner.replaceChildren();host.hidden=true;doc.documentElement.classList.remove('pelak-real-category-active','pelak-payments-active');if(payment)payment.hidden=true;current='auto';paint();}
 function paint(){for(const [k,b] of Object.entries(byCategory))b.setAttribute('aria-pressed',String(k===(current==='car_wanted'?'auto':current)));if(vehicleTabs)vehicleTabs.hidden=current!=='auto'||tabs.hidden;}
 function modal(view,category='motor',initialIntent='offer',panel='listing',registrationOnly=false,marketGroup=''){
  if(view==='owner'&&!capabilities.owner||view==='admin'&&!capabilities.review)return;
  const dialog=make('dialog');dialog.className='pelak-real-category-dialog'+(registrationOnly?' pelak-real-category-dialog--register':'');
  const closeButton=make('button','بستن');closeButton.type='button';closeButton.onclick=()=>dialog.close();
  const body=make('section');dialog.append(closeButton,body);doc.body.append(dialog);
  const cleanup=mountLiveCategoryEntry(body,db,{view,capabilities,params:new URLSearchParams({category,panel,mode:registrationOnly?'register':'manage',marketGroup}),initialIntent,openLogin:()=>{if(view==='owner'&&registrationOnly)win.pelakRememberListingLogin?.({route:'category',category,initialIntent,panel,marketGroup});dialog.close();nav?.('auth');}});
  dialog.addEventListener('close',()=>{cleanup();dialog.remove();},{once:true});try{dialog.showModal();}catch{cleanup();dialog.remove();}
 }
 const resumeAfterLogin=intent=>{
  if(closed||!capabilities.owner||intent?.route!=='category')return false;
  const {category,initialIntent,panel,marketGroup}=intent;
  const active=capabilities.public.includes(category)||capabilities.privateDrafts?.includes(category)||(['jobs','lost_items','lost_documents','roommates'].includes(category)&&capabilities.public.includes('newspaper'));
  const validPanel=panel==='listing'||panel==='store'&&['motor','parts','business','property'].includes(category);
  if(!active||!validPanel||!['offer','wanted'].includes(initialIntent)||!['','goods','services','business','parts'].includes(marketGroup??''))return false;
  nav?.('listings',{noHistory:true,scroll:false});close();modal('owner',category,initialIntent,panel,true,marketGroup??'');return true;
 };
 win.pelakResumeCategoryAfterLogin=resumeAfterLogin;
 if(win.pelakDeferredCategoryLogin){const intent=win.pelakDeferredCategoryLogin;delete win.pelakDeferredCategoryLogin;queueMicrotask(()=>resumeAfterLogin(intent));}
 async function showStores(k,v){
  const request=++bannerVersion;clearInterval(carouselTimer);banner.replaceChildren();
  if(!['motor','parts','business','services','property'].includes(k)||!loaders[k==='services'?'business':k])return;
  try{const rows=(await loaders[k==='services'?'business':k](getLocation())).filter(x=>x.approved===true&&x.category===(k==='services'?'business':k));if(closed||v!==version||request!==bannerVersion||!rows.length)return;
   let i=0;const name=make('button');name.type='button';name.className='pelak-real-store-pill';name.onclick=()=>{if(current!==k&&!(current==='services'&&k==='parts'))return;void showShop(k==='services'?'business':k,rows[i].id);};
   function draw(){name.textContent=rows[i].name+(rows[i].city?' · '+rows[i].city:'');if(!matchMedia('(prefers-reduced-motion: reduce)').matches)name.animate?.([{opacity:.55,transform:'rotateX(15deg)'},{opacity:1,transform:'rotateX(0)'}],{duration:420});}banner.append(name);draw();
   carouselTimer=setInterval(()=>{if(!doc.hidden){i=(i+1)%rows.length;draw();}},6500);
  }catch{}
 }
 function showShop(k,id){
  if(!['motor','parts','business','property'].includes(k)||!/^([a-f0-9-]{36})$/i.test(id))return;
  const target=['business','parts'].includes(k)?'services':k;
  selectedViews[target]='stores';select(target,id,['business','parts'].includes(k)?k:null);
 }
 const newspaperSections=new Set(['jobs','lost_items','lost_documents','roommates']);
 function select(k,storeId=null,section=null,initialTerm='',initialFilters={}){
  if(['business','parts'].includes(k)){section=k;if(k==='parts'&&!storeId)selectedViews.services='ads';k='services';}if(closed||!live.includes(k)&&k!=='car_wanted')return;
  if(k==='auto'){close();nav?.('listings',{scroll:false});return;}
  if(k==='payments'){close();nav?.('listings',{scroll:false});current='payments';paint();doc.documentElement.classList.add('pelak-real-category-active','pelak-payments-active');if(payment){payment.hidden=false;payment.open=true;payment.scrollIntoView({block:'center'});}return;}
  if(k!=='all'&&!capabilities.public.includes(k)&&!capabilities.privateDrafts?.includes(k))return;
  nav?.('listings',{scroll:false});close();current=k;if(k==='services')marketSection=['all','services','goods','business','parts'].includes(section)?section:'all';if(k==='newspaper')newspaperSection=section==='lost_documents'?'lost_items':newspaperSections.has(section)?section:'newspaper';paint();host.hidden=false;doc.documentElement.classList.add('pelak-real-category-active');const v=++version;
  if(k==='all'){stop=mountAllCategorySearch(contents,db,{capabilities,location:getLocation(),initialTerm,onOpenCategory:k=>newspaperSections.has(k)?select('newspaper',null,k):select(k),onOpenStore:(c,id)=>showShop(c,id)});compactStop=mountCompactCategory(contents,{home:true});return;}
  activeView=selectedViews[k]||'ads';stop=mountLiveCategoryEntry(contents,db,{path:routes[k],capabilities,initialFilters,params:new URLSearchParams({mode:activeView,...(storeId?{store:storeId}:{}),...(k==='newspaper'?{section:newspaperSection}:k==='services'?{section:marketSection}:{})}),onMarketSectionChange:(group,mode)=>{marketSection=group;activeView=mode;selectedViews[k]=mode;if(group==='parts')void showStores('parts',v);else void showStores('services',v);},onSectionChange:section=>{newspaperSection=section;},onModeChange:mode=>{activeView=mode;selectedViews[k]=mode;},geography:getLocation(),openLogin:intent=>{if(intent?.route==='category')win.pelakRememberListingLogin?.(intent);close();nav?.('auth');},onOpenOwner:(c,i,g)=>modal('owner',c,i,'listing',true,g),onOpenStore:c=>modal('owner',c,'offer','store',true)});
  compactStop=mountCompactCategory(contents,{home:true});if(k!=='services')void showStores(k,v);
 }
 for(const k of live){const [label,path]=descriptors[k],b=make('button');b.type='button';b.dataset.category=k;
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),stroke=doc.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');stroke.setAttribute('d',path);svg.append(stroke);b.append(svg,make('span',label));b.onclick=()=>select(k);tabs.append(b);byCategory[k]=b;}
 const initialTabs=doc.getElementById('pelakInitialCategoryTabs');if(initialTabs)initialTabs.replaceWith(tabs);else (doc.getElementById('pelakLocationBar')||header).after(tabs);cars.before(host);paint();
 const style=make('style');style.textContent='.pelak-real-category-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:6px auto;padding:0 10px;max-width:1120px}.pelak-real-category-tabs button{min-height:44px;background:#eef0f3;border:1px solid #d5dbe3;color:#42546a;border-radius:10px;font:inherit;font-weight:700;font-size:12px;padding:4px 2px;display:grid;justify-items:center;gap:2px}.pelak-real-category-tabs button[aria-pressed=true]{background:#e2f5e9;border-color:#228351;color:#14633a}.pelak-real-category-tabs svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}.pelak-real-category-active #cars,.pelak-real-category-active #pelakApprovedTools,.pelak-real-category-active .pelak-new-intro,.pelak-real-category-active .pelak-next-search,.pelak-real-category-active #pelakShowroomStrip,.pelak-real-category-active:not(.pelak-payments-active) #pelakPaymentServices,#pelakPaymentServices[hidden]{display:none!important}#pelakRealCategoryHost{padding:8px;max-width:1100px;margin:auto}#pelakRealCategoryHost[hidden],#pelakRealCategoryTabs[hidden]{display:none!important}.pelak-real-category-banner:empty{display:none}.pelak-real-category-banner{margin:4px auto}.pelak-real-store-pill{width:100%;min-height:40px;border:1px solid #d6e0eb;background:#f4f7fb;border-radius:12px;font:inherit;color:#193450}.pelak-category-catalog-controls{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.pelak-category-catalog-controls>*{min-height:44px;min-width:0;flex:1;padding:6px;font:inherit;border:1px solid #d6e0eb;border-radius:10px;background:white}.pelak-category-catalog-grid{display:grid;gap:10px}.pelak-category-catalog-card{background:white;border:1px solid #d6e0eb;border-radius:14px;padding:10px}.pelak-category-catalog-card img{width:100%;height:auto;max-height:200px;object-fit:cover;border-radius:10px}.pelak-real-category-dialog{max-width:min(96vw,900px);max-height:90vh;overflow:auto;direction:rtl;border:1px solid #d6e0eb;border-radius:14px;padding:12px;color:#10233f;background:white}.pelak-real-category-dialog label{display:grid;gap:4px;margin:8px 0}.pelak-real-category-dialog :is(input,textarea,select,button){font:inherit;min-height:44px;max-width:100%}.pelak-real-category-dialog button{border:1px solid #d6e0eb;border-radius:8px;background:#f4f7fb;color:#10233f;padding:5px;margin:3px}.pelak-real-category-dialog::backdrop{background:#10233f77}@media(min-width:761px){.pelak-real-category-tabs{grid-template-columns:repeat(7,minmax(0,1fr))}.pelak-category-catalog-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}';
 doc.head.append(style);
 const wantedBtn=make('button','درخواست خرید خودرو');wantedBtn.setAttribute('aria-label','درخواست خرید خودرو');wantedBtn.type='button';wantedBtn.className='pelak-menu-wanted';wantedBtn.onclick=()=>{win.pelakSetMenuOpen?.(false);select('car_wanted');};
 const accountBtn=make('button','مدیریت آگهی و فروشگاه');accountBtn.type='button';accountBtn.className='btn outline';accountBtn.onclick=()=>modal('owner');
 const legacyReviewBtn=make('button','بررسی دسته‌های تازه');legacyReviewBtn.type='button';legacyReviewBtn.className='btn outline mini';legacyReviewBtn.onclick=()=>modal('admin');
 function relocate(){
  const account=doc.querySelector('#pelakPwaAccount .wrap')||doc.getElementById('pelakMineSection');
  if(capabilities.owner&&account&&!account.contains(accountBtn))account.append(accountBtn);
  const adm=doc.getElementById('pelakListingStatusTabs'),owner=doc.getElementById('adminOwnerTools');if(!win.pelakUnifiedCategoryReviewV2&&capabilities.review&&adm&&owner&&!owner.classList.contains('hidden')&&!adm.contains(legacyReviewBtn))adm.append(legacyReviewBtn);if(win.pelakUnifiedCategoryReviewV2||owner?.classList.contains('hidden'))legacyReviewBtn.remove();
  const menu=doc.getElementById('pelakMenuItems');if(capabilities.public.includes('car_wanted')&&menu&&!menu.contains(wantedBtn)){const sell=menu.querySelector('button[data-target="sell"]');if(sell)sell.after(wantedBtn);else menu.append(wantedBtn);}
 }
 const ob=new MutationObserver(relocate);ob.observe(home,{childList:true,subtree:true});relocate();
 const watcher=new MutationObserver(()=>{if(cars.classList.contains('hidden')){close();tabs.hidden=true;}else tabs.hidden=false;paint();});watcher.observe(cars,{attributes:true,attributeFilter:['class']});
 const onRoute=e=>{const show=e.detail?.view==='listings';const locationBar=doc.getElementById('pelakLocationBar');if(locationBar)locationBar.hidden=!show;if(!show){close();tabs.hidden=true;}else tabs.hidden=false;paint();};win.addEventListener('pelak:pwa-route',onRoute);const onLocation=()=>{if(current!=='auto'&&current!=='payments')select(current,null,current==='newspaper'?newspaperSection:current==='services'?marketSection:null,current==='all'?contents.querySelector('.pelak-all-search-input')?.value??'':'',captureBrowseFilters(contents));};win.addEventListener('pelak:location-change',onLocation);
 if(win.location?.hash==='#pelakPaymentServices')queueMicrotask(()=>select('payments'));
 const linkedNav=new URLSearchParams(win.location?.search||'').get('pelakCategoryNav');
 if(['account','favorites'].includes(linkedNav))queueMicrotask(()=>{const target=doc.querySelector('#pelakPwaBottomNav [data-route="'+linkedNav+'"]');if(target)target.click();else if(linkedNav==='favorites')doc.querySelector('.pelak-shortcuts .pelak-fav-launch')?.click();else nav?.('mine');});
 function chooseRegistration(onlyAuto=false){const dialog=make('dialog');dialog.className='pelak-real-category-dialog';const closeButton=make('button','بستن');closeButton.type='button';closeButton.onclick=()=>dialog.close();dialog.append(make('h2','نوع آگهی را انتخاب کن'),closeButton);const options=make('div');options.className='pelak-category-registration-options';for(const [k,text,panel,g] of [['auto','فروش خودرو','listing'],['car_wanted','درخواست خرید خودرو','listing'],['property','ثبت آگهی ملک','listing'],['motor','موتورسیکلت','listing'],['parts','لوازم یدکی','listing'],['services','ارائه و درخواست خدمات','listing','services'],['services','فروش کالا و محصولات','listing','goods'],['newspaper','آگهی روزنامه‌ای','listing'],['business','ثبت کسب‌وکار','store']]){if(onlyAuto&&!['auto','car_wanted'].includes(k))continue;if(k!=='auto'&&!capabilities.public.includes(k)&&!capabilities.privateDrafts?.includes(k))continue;const b=make('button',text);b.type='button';b.onclick=()=>{dialog.close();if(k==='auto'){close();nav?.('sell');}else modal('owner',k,k==='car_wanted'?'wanted':'offer',panel,true,g);};options.append(b);}dialog.append(options);doc.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();}
 if(linkedNav==='register')queueMicrotask(()=>chooseRegistration());
 const click=e=>{const target=e.target.closest?.('[data-route="sell"],[data-pelak-view="sell"],[data-target="sell"]');if(capabilities.owner&&target&&current==='auto'&&target.id==='pelakHomeFreeListing'){e.preventDefault();e.stopImmediatePropagation();chooseRegistration();return;}if(capabilities.owner&&target&&current==='auto'&&target.matches('[data-route="sell"]')){e.preventDefault();e.stopImmediatePropagation();chooseRegistration(true);return;}if(capabilities.owner&&current!=='auto'&&target){e.preventDefault();e.stopImmediatePropagation();if(['all','payments'].includes(current)||current==='services'&&marketSection==='all')chooseRegistration();else if(current==='services'&&marketSection==='parts')modal('owner','parts','offer',activeView==='stores'?'store':'listing',true);else if(categoryViews[current]&&activeView==='stores')modal('owner',categoryViews[current].store,'offer','store',true);else if(current==='services')modal('owner','services','offer','listing',true,marketSection);else{const k=current==='newspaper'?(contents.querySelector('[data-newspaper-category][aria-pressed="true"]')?.dataset.newspaperCategory||'newspaper'):current;modal('owner',k,k==='car_wanted'?'wanted':'offer','listing',true);}return;}if(current!=='auto'&&e.target.closest?.('[data-target],[data-route]')&&!tabs.contains(e.target))close();};doc.addEventListener('click',click,true);
 return ()=>{closed=true;if(win.pelakResumeCategoryAfterLogin===resumeAfterLogin)delete win.pelakResumeCategoryAfterLogin;close();ob.disconnect();watcher.disconnect();doc.removeEventListener('click',click,true);win.removeEventListener('pelak:pwa-route',onRoute);win.removeEventListener('pelak:location-change',onLocation);accountBtn.remove();legacyReviewBtn.remove();wantedBtn.remove();tabs.remove();host.remove();style.remove();if(payment)payment.hidden=originalPaymentHidden;};
}

