import {mountCompactCategory} from './pelak-compact-browse.mjs';
import {captureBrowseFilters} from './pelak-browse-filters.mjs';
import {categoryShellDescriptors,installCategoryShellStyles} from './pelak-category-shell.mjs';
import {mountLiveCategoryEntry,publicRoutes,categoryViews} from './pelak-category-live-entry.mjs';
import {mountAllCategorySearch} from './pelak-all-category-search.mjs';
import {closeCategoryDetail} from './pelak-category-card.mjs';
import {RESUME_HINT_KEY,makePublicResumeHint,decodePublicResumeHint} from './pelak-browse-return-hint.mjs';
import {mountCategoryCatalog} from './pelak-category-catalog.mjs';
import {categoryDirectoryLoaders} from './pelak-category-directory-loaders.mjs';
import {mountStorefrontStrip} from './pelak-storefront-strip.mjs';
import {mountOwnerCategoryList} from './pelak-owner-category-list.mjs';
import {createLocalDraftRecovery} from '../../pelak-local-draft-recovery.mjs';

// Host receives PELAK's actual initialized authenticated db. No synthetic data or
// new auth client. A release must supply an explicit capability allowlist.
export function attachPelakCategoryHome({db,capabilities={},initialPage=null,doc=document,win=window}={}){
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
 const byCategory={},selectedViews={};const vehicleTabs=doc.getElementById('pelakVehicleSubtabs');let current='auto',activeView='ads',marketSection='all',newspaperSection='newspaper',stop=null,compactStop=null,version=0,closed=false,stripStop=null,loadingStores=false;
 const root=doc.documentElement,defaultAll=root.classList.contains('pelak-home-all-pending'),initialCategory=new URLSearchParams(win.location?.search||'').get('pelakCategory')==='vehicles'?'vehicles':'all';const nav=win.pelakNavigate;const getLocation=()=>win.PelakLocation?.get();const payment=doc.getElementById('pelakPaymentServices'),originalPaymentHidden=payment?.hidden??false;if(payment)payment.hidden=true;
 const loaders=categoryDirectoryLoaders(db);
 // Same-document public All state only. Never persist rows, signed URLs, or account data.
 let browseSuspended=null,parkedAt=0,browseIdentity;
 const SHORT_RETURN_MS=20000;
 const hasExpired=()=>[...contents.querySelectorAll('[data-pelak-public-expiry]')].some(n=>n.dataset.pelakPublicExpiry!=='never'&&(!Number.isFinite(Number(n.dataset.pelakPublicExpiry))||Number(n.dataset.pelakPublicExpiry)<=Date.now()));
 const stale=s=>!s||s.invalid||Date.now()-s.time>SHORT_RETURN_MS||Date.now()<s.time||hasExpired();
 const refreshAll=term=>{select('all',null,null,term,captureBrowseFilters(contents),false);win.scrollTo(0,0);};
 const browseTerm=()=>contents.querySelector('.pelak-all-search-input')?.value??'';
 function suspendBrowse(){
  if(browseSuspended){tabs.hidden=true;return;}
  if(current!=='all'||!stop){close();tabs.hidden=true;return;}
  browseSuspended={time:Date.now(),scroll:win.scrollY,term:browseTerm(),invalid:false};
  closeCategoryDetail();host.hidden=true;tabs.hidden=true;root.classList.remove('pelak-real-category-active','pelak-home-all-active','pelak-home-all-pending');paint();
 }
 function resumeBrowse({fallback=false}={}){
  tabs.hidden=false;const saved=browseSuspended;browseSuspended=null;
  if(saved){if(stale(saved)){refreshAll(saved.term);return;}host.hidden=false;root.classList.add('pelak-real-category-active','pelak-home-all-active');paint();win.requestAnimationFrame(()=>{if(!closed&&current==='all'&&!host.hidden&&!browseSuspended)win.scrollTo({top:saved.scroll,behavior:'instant'});});return;}
  if(fallback&&defaultAll&&current==='auto')select(initialCategory,null,null,'',{},false);paint();
 }
 const browseCanResume=()=>Boolean(browseSuspended);win.pelakBrowseCanResume=browseCanResume;
 function invalidateBrowse(){if(browseSuspended){browseSuspended.invalid=true;return;}if(current==='all'&&!host.hidden)refreshAll(browseTerm());else if(current==='vehicles'&&!host.hidden)select('vehicles',null,null,browseTerm(),{},false);}
 // Restore a fresh document ONLY when browser history explicitly says back_forward.
 // An ordinary new/reloaded/PWA launch continues to default All and fresh data.
 let pendingHint=null,hintTimer=null,hintObserver=null,hintAlignTimer=null,hintAligning=false;
 const clearHint=()=>{pendingHint=null;hintAligning=false;clearTimeout(hintTimer);clearTimeout(hintAlignTimer);hintObserver?.disconnect();hintObserver=null;try{win.sessionStorage.removeItem(RESUME_HINT_KEY);}catch{}};
 const anonymousUnfiltered=()=>{const l=getLocation();return !!l&&browseIdentity===null&&!browseTerm().trim()&&!l.province&&!l.city&&!l.neighborhood&&!l.radiusKm&&!(l.cities?.length);};
 function storeHint(){
  // Never save any private or signed state, and never remember a filtered or owner view.
  try{win.sessionStorage.removeItem(RESUME_HINT_KEY);}catch{}
  if(current!=='all'||host.hidden||browseSuspended||!anonymousUnfiltered())return;
  for(const n of contents.querySelectorAll('[data-pelak-all-id][data-pelak-public-kind]')){
   const r=n.getBoundingClientRect();if(!(r.bottom>0&&r.top<win.innerHeight&&r.height>0))continue;
   const candidate={key:n.dataset.pelakAllId,kind:n.dataset.pelakPublicKind,offset:Math.round(r.top)};
   const hint=makePublicResumeHint(candidate);if(!hint)continue;try{win.sessionStorage.setItem(RESUME_HINT_KEY,JSON.stringify(hint));}catch{}break;
  }
 }
 function restoreHint(){
  if(!pendingHint||hintAligning||browseIdentity===undefined||current!=='all'||host.hidden)return;
  if(!getLocation())return;
  if(!anonymousUnfiltered()){clearHint();return;}
  const wanted=pendingHint,node=[...contents.querySelectorAll('[data-pelak-all-id][data-pelak-public-kind]')].find(n=>n.dataset.pelakAllId===wanted.key&&n.dataset.pelakPublicKind===wanted.kind);
  // Only a freshly queried/currently published matching card can be restored.
  if(!node||!node.getClientRects().length)return;
  if(node.dataset.pelakPublicExpiry!=='never'&&(!Number.isFinite(Number(node.dataset.pelakPublicExpiry))||Number(node.dataset.pelakPublicExpiry)<=Date.now())){clearHint();return;}
  // A freshly reconstructed document can receive native history restoration,
  // late layout, and font reflow after the initial card append. Correct only
  // this anchor for a bounded settling window, unless the user interacts.
  hintAligning=true;clearTimeout(hintAlignTimer);hintObserver?.disconnect();const until=Date.now()+1000;
  const align=()=>{
   if(!pendingHint||pendingHint!==wanted||closed||current!=='all'||host.hidden||!node.isConnected||!anonymousUnfiltered()){clearHint();return;}
   if(node.dataset.pelakPublicExpiry!=='never'&&(!Number.isFinite(Number(node.dataset.pelakPublicExpiry))||Number(node.dataset.pelakPublicExpiry)<=Date.now())){clearHint();return;}
   const viewport=doc.scrollingElement,limit=Math.max(0,(viewport?.scrollHeight??0)-(viewport?.clientHeight??win.innerHeight));
   const target=Math.min(limit,Math.max(0,win.scrollY+node.getBoundingClientRect().top-wanted.offset));
   if(Math.abs(win.scrollY-target)>1)win.scrollTo({top:target,behavior:'instant'});
   if(Date.now()>=until){clearHint();return;}
   hintAlignTimer=setTimeout(()=>win.requestAnimationFrame(align),60);
  };
  win.requestAnimationFrame(align);
 }
 try{const navigationType=win.performance?.getEntriesByType?.('navigation')?.[0]?.type;pendingHint=decodePublicResumeHint(win.sessionStorage.getItem(RESUME_HINT_KEY),navigationType);win.sessionStorage.removeItem(RESUME_HINT_KEY);}catch{}
 if(pendingHint){hintObserver=new MutationObserver(restoreHint);hintObserver.observe(contents,{childList:true,subtree:true});hintTimer=setTimeout(clearHint,20000);const retry=()=>{if(!pendingHint||hintAligning)return;restoreHint();if(pendingHint&&!hintAligning)hintAlignTimer=setTimeout(retry,150);};hintAlignTimer=setTimeout(retry,150);}
 const cancelHint=e=>{if(pendingHint&&(!e||e.isTrusted))clearHint();};
 for(const name of ['pointerdown','touchstart','wheel','keydown','input'])doc.addEventListener(name,cancelHint,true);
 const onLeaveBrowse=()=>{cancelHint();suspendBrowse();};win.addEventListener('pelak:browse-leaving',onLeaveBrowse);
 // A short background/BFCache return keeps the already-mounted card and its decoded frame.
 // A long or expired return must revalidate via the existing anonymous query pipeline.
 const onHidePage=()=>{if(!parkedAt)parkedAt=Date.now();};
 const onShowPage=()=>{if(!parkedAt)return;const t=parkedAt;parkedAt=0;if(stale({time:t}))invalidateBrowse();};
 const onVisibility=()=>{if(doc.hidden)onHidePage();else onShowPage();};
 const onPageShow=e=>{if(e.persisted){clearHint();onShowPage();}};
 doc.addEventListener('visibilitychange',onVisibility);const onPageHide=()=>{onHidePage();storeHint();};win.addEventListener('pagehide',onPageHide);win.addEventListener('pageshow',onPageShow);
 const browseAuth=db.auth.onAuthStateChange?.((event,session)=>{const identity=session?.user?.id??null;if(event==='INITIAL_SESSION'){browseIdentity=identity;if(identity!==null)clearHint();else queueMicrotask(restoreHint);return;}if(!['SIGNED_IN','SIGNED_OUT','USER_UPDATED','PASSWORD_RECOVERY'].includes(event))return;if(event==='SIGNED_IN'&&browseIdentity===identity)return;browseIdentity=identity;clearHint();queueMicrotask(()=>{if(!closed)invalidateBrowse();});});
 function close(){browseSuspended=null;parkedAt=0;++version;stripStop?.();stripStop=null;compactStop?.();compactStop=null;stop?.();stop=null;contents.replaceChildren();banner.replaceChildren();host.hidden=true;root.classList.remove('pelak-real-category-active','pelak-payments-active','pelak-home-all-active','pelak-home-all-pending','pelak-home-vehicles-active');if(payment)payment.hidden=true;current='auto';paint();}
 function paint(){for(const [k,b] of Object.entries(byCategory))b.setAttribute('aria-pressed',String(k===(['car_wanted','motor','vehicles'].includes(current)?'auto':current)));if(vehicleTabs)vehicleTabs.hidden=current!=='auto'||tabs.hidden;}
 function modal(view,category='motor',initialIntent='offer',panel='listing',registrationOnly=false,marketGroup='',intakeOptions={}){
  if(view==='owner'&&!capabilities.owner||view==='admin'&&!capabilities.review)return;
  const dialog=make('dialog');dialog.className='pelak-real-category-dialog'+(registrationOnly?' pelak-real-category-dialog--register':'');
  const closeButton=make('button','بستن');closeButton.type='button';closeButton.onclick=()=>dialog.close();
  const body=make('section');dialog.append(closeButton,body);doc.body.append(dialog);
  const cleanup=mountLiveCategoryEntry(body,db,{view,capabilities,params:new URLSearchParams({category,panel,mode:registrationOnly?'register':'manage',marketGroup}),initialIntent,...intakeOptions,onOpenShowroom:view==='owner'&&!registrationOnly?()=>{dialog.close();nav?.('dealer-manage');}:undefined,openLogin:()=>{if(view==='owner'&&registrationOnly)win.pelakRememberListingLogin?.({route:'category',category,initialIntent,panel,marketGroup});else if(view==='owner'&&panel==='store')win.pelakRememberListingLogin?.({route:'business-management'});dialog.close();nav?.('auth');}});
  dialog.addEventListener('close',()=>{cleanup();dialog.remove();if(view==='owner')win.pelakReloadMyListings?.();},{once:true});try{dialog.showModal();}catch{cleanup();dialog.remove();}
 }
 const resumeAfterLogin=intent=>{
  if(closed||!capabilities.owner||intent?.route!=='category')return false;
  const {category,initialIntent,panel,marketGroup}=intent;
  const active=capabilities.public.includes(category)||capabilities.privateDrafts?.includes(category)||(['jobs','lost_items','lost_documents','roommates'].includes(category)&&capabilities.public.includes('newspaper'));
  const validPanel=panel==='listing'||panel==='store'&&['motor','parts','business','property'].includes(category);
  if(!active||!validPanel||!['offer','wanted'].includes(initialIntent)||!['','goods','services','business','parts'].includes(marketGroup??''))return false;
  if(category==='business'&&panel==='store'&&initialIntent==='offer'){win.location.assign('/businesses/?register=1');return true;}
  nav?.('listings',{noHistory:true,scroll:false});select('all',null,null,'',{},false);modal('owner',category,initialIntent,panel,true,marketGroup??'');return true;
 };
 win.pelakResumeCategoryAfterLogin=resumeAfterLogin;
 if(win.pelakDeferredCategoryLogin){const intent=win.pelakDeferredCategoryLogin;delete win.pelakDeferredCategoryLogin;queueMicrotask(()=>resumeAfterLogin(intent));}
 function showStores(k,v){
  stripStop?.();stripStop=null;if(v!==version||closed)return;
  stripStop=mountStorefrontStrip(banner,db,{kind:k==='services'?'business':k,location:getLocation(),loaders,onOpen:showShop});
 }
 function showShop(k,id){
  if(!['motor','parts','business','property'].includes(k)||!/^([a-f0-9-]{36})$/i.test(id))return;
  if(k==='business'){win.location.assign('/businesses/?store='+encodeURIComponent(id));return;}
  const target=['business','parts'].includes(k)?'services':k;
  selectedViews[target]='stores';select(target,id,['business','parts'].includes(k)?k:null);
 }
 function chooseVehicleType(k){if(['vehicles','auto','motor'].includes(k)){if(k==='motor')selectedViews.motor='ads';select(k);}}
 win.pelakSelectVehicleType=chooseVehicleType;
 const newspaperSections=new Set(['jobs','lost_items','lost_documents','roommates']);
 function select(k,storeId=null,section=null,initialTerm='',initialFilters={},navigate=true){
  if(navigate)clearHint();
  if(['business','parts'].includes(k)){section=k;if(k==='parts'&&!storeId)selectedViews.services='ads';k='services';}if(closed||!live.includes(k)&&!['car_wanted','motor','vehicles'].includes(k))return;
  if(k==='auto'){close();nav?.('listings',{scroll:false});win.pelakEnsureVehicleFeed?.();return;}
  if(k==='payments'){close();nav?.('listings',{scroll:false});current='payments';paint();doc.documentElement.classList.add('pelak-real-category-active','pelak-payments-active');if(payment){payment.hidden=false;payment.open=true;payment.scrollIntoView({block:'center'});}return;}
  if(!['all','vehicles'].includes(k)&&!capabilities.public.includes(k)&&!capabilities.privateDrafts?.includes(k))return;
  if(navigate)nav?.('listings',{scroll:false});close();current=k;if(k==='services')marketSection=['all','services','goods','business','parts'].includes(section)?section:'all';if(k==='newspaper')newspaperSection=section==='lost_documents'?'lost_items':newspaperSections.has(section)?section:'newspaper';paint();host.hidden=false;doc.documentElement.classList.add('pelak-real-category-active');const v=++version;
  if(k==='all'||k==='vehicles'){if(k==='all')root.classList.add('pelak-home-all-active');else root.classList.add('pelak-home-vehicles-active');stop=mountAllCategorySearch(contents,db,{capabilities,scope:k==='vehicles'?'vehicles':'all',location:getLocation()??{},initialTerm,initialBrowseFilter:initialFilters.allBrowse,initialPage:k==='all'?initialPage:null,onVehicleTypeChange:chooseVehicleType,onOpenCategory:k=>newspaperSections.has(k)?select('newspaper',null,k):select(k==='other'?'all':k),onOpenStore:(c,id)=>showShop(c,id)});initialPage=null;compactStop=mountCompactCategory(contents,{home:true,onChooseAllCategory:(category,term)=>{
    const query=String(term??'').slice(0,120);const initialFilters={'جستجو در دسته انتخاب‌شده':query,'جستجو در آگهی‌های روزنامه‌ای':query,'جست‌وجوی کسب‌وکار':query};
    select(category==='auto'?'vehicles':category,null,null,query,initialFilters);
   }});if(k==='vehicles'){win.pelakVehicleDirectoryRequested=true;win.dispatchEvent(new Event('pelak:vehicle-directory-request'));if(capabilities.public.includes('motor'))void showStores('motor',v);}return;}
  activeView=selectedViews[k]||'ads';stop=mountLiveCategoryEntry(contents,db,{path:routes[k],capabilities,initialFilters,params:new URLSearchParams({mode:activeView,...(storeId?{store:storeId}:{}),...(k==='newspaper'?{section:newspaperSection}:k==='services'?{section:marketSection}:{})}),onMarketSectionChange:(group,mode)=>{marketSection=group;activeView=mode;selectedViews[k]=mode;if(group==='parts')void showStores('parts',v);else void showStores('services',v);},onSectionChange:section=>{newspaperSection=section;},onModeChange:mode=>{activeView=mode;selectedViews[k]=mode;},onVehicleTypeChange:chooseVehicleType,geography:getLocation(),openLogin:intent=>{if(intent?.route==='category')win.pelakRememberListingLogin?.(intent);close();nav?.('auth');},onOpenOwner:(c,i,g)=>modal('owner',c,i,'listing',true,g),onOpenStore:c=>modal('owner',c,'offer','store',true)});
  compactStop=mountCompactCategory(contents,{home:true});if(k!=='services')void showStores(k,v);
 }
 for(const k of live){const [label,path]=descriptors[k],b=make('button');b.type='button';b.dataset.category=k;
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),stroke=doc.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');stroke.setAttribute('d',path);svg.append(stroke);b.append(svg,make('span',label));b.onclick=()=>select(k==='auto'?'vehicles':k);tabs.append(b);byCategory[k]=b;}
 const initialTabs=doc.getElementById('pelakInitialCategoryTabs');if(initialTabs)initialTabs.replaceWith(tabs);else (doc.getElementById('pelakLocationBar')||header).after(tabs);cars.before(host);paint();
 const style=make('style');style.textContent='.pelak-real-category-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:6px auto;padding:0 10px;max-width:1120px}.pelak-real-category-tabs button{min-height:44px;background:#eef0f3;border:1px solid #d5dbe3;color:#40656c;border-radius:10px;font:inherit;font-weight:700;font-size:12px;padding:4px 2px;display:grid;justify-items:center;gap:2px}.pelak-real-category-tabs button[aria-pressed=true]{background:#e2f5e9;border-color:#228351;color:#14633a}.pelak-real-category-tabs svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}.pelak-real-category-active #cars,.pelak-real-category-active:not(.pelak-home-all-active) #pelakApprovedTools,.pelak-real-category-active .pelak-new-intro,.pelak-real-category-active .pelak-next-search,.pelak-real-category-active:not(.pelak-home-vehicles-active) #pelakShowroomStrip,.pelak-real-category-active:not(.pelak-payments-active) #pelakPaymentServices,#pelakPaymentServices[hidden]{display:none!important}#pelakRealCategoryHost{padding:8px;max-width:1100px;margin:auto}#pelakRealCategoryHost[hidden],#pelakRealCategoryTabs[hidden]{display:none!important}.pelak-category-catalog-controls{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.pelak-category-catalog-controls>*{min-height:44px;min-width:0;flex:1;padding:6px;font:inherit;border:1px solid #d6e0eb;border-radius:10px;background:white}.pelak-category-catalog-grid{display:grid;gap:10px}.pelak-category-catalog-card{background:white;border:1px solid #d6e0eb;border-radius:14px;padding:10px}.pelak-category-catalog-card img{width:100%;height:auto;max-height:200px;object-fit:cover;border-radius:10px}.pelak-real-category-dialog{max-width:min(96vw,900px);max-height:90vh;overflow:auto;direction:rtl;border:1px solid #d6e0eb;border-radius:14px;padding:12px;color:#087b91;background:white}.pelak-real-category-dialog label{display:grid;gap:4px;margin:8px 0}.pelak-real-category-dialog :is(input,textarea,select,button){font:inherit;min-height:44px;max-width:100%}.pelak-real-category-dialog button{border:1px solid #d6e0eb;border-radius:8px;background:#f4f7fb;color:#087b91;padding:5px;margin:3px}.pelak-real-category-dialog::backdrop{background:#087b9177}@media(min-width:761px){.pelak-real-category-tabs{grid-template-columns:repeat(6,minmax(0,1fr))}.pelak-category-catalog-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}';
 doc.head.append(style);
 if(defaultAll&&!cars.classList.contains('hidden'))select(initialCategory,null,null,'',{},false);else root.classList.remove('pelak-home-all-pending');
 // Keep car and category ownership actions in the same authenticated My Listings view.
 const mineSection=doc.getElementById('pelakMineSection'),otherMine=doc.getElementById('pelakOtherMine');
 const onOwnerWithdrawal=()=>{clearHint();invalidateBrowse();};
 win.addEventListener('pelak:listing-withdrawn',onOwnerWithdrawal);
 const unifiedMineRoot=win.pelakUsesUnifiedMine?doc.getElementById('myGrid'):null;
 const categoryMine=capabilities.owner&&mineSection&&otherMine?mountOwnerCategoryList(otherMine,db,{ownerSection:mineSection,unifiedRoot:unifiedMineRoot,onUnifiedReload:()=>win.pelakReloadMyListings?.(),win,onManage:(category,id)=>modal('owner',category,'offer','listing',false,'',{focusListingId:id}),onChanged:()=>win.dispatchEvent(new Event('pelak:listing-withdrawn'))}):null;
 const jumpOther=doc.getElementById('pelakJumpOtherMine');if(jumpOther&&categoryMine&&!unifiedMineRoot){jumpOther.hidden=false;jumpOther.onclick=()=>otherMine.scrollIntoView({block:'start',behavior:'smooth'});}
 const loadCategoryMine=(uid,filter,force=false)=>categoryMine?.load(uid,filter,{force});
 win.pelakRefreshOwnerCategoryMine=loadCategoryMine;
 const fetchUnifiedMine=(uid,filter,cursor,limit)=>categoryMine.fetchUnifiedPage(uid,filter,cursor,limit);
 const renderUnifiedMine=row=>categoryMine.cardForRow(row);
 if(unifiedMineRoot&&categoryMine){win.pelakFetchOwnerCategoryMine=fetchUnifiedMine;win.pelakRenderOwnerCategoryMine=renderUnifiedMine;}
 const mineWatch=mineSection?new MutationObserver(()=>{if(mineSection.classList.contains('hidden'))categoryMine?.clear();}):null;
 mineWatch?.observe(mineSection,{attributes:true,attributeFilter:['class']});
 const mineAuth=db.auth.onAuthStateChange?.((event)=>{if(event==='SIGNED_OUT')categoryMine?.clear();});
 if(mineSection&&!mineSection.classList.contains('hidden'))queueMicrotask(()=>win.pelakReloadMyListings?.());
 const wantedBtn=make('button','درخواست خرید خودرو');wantedBtn.setAttribute('aria-label','درخواست خرید خودرو');wantedBtn.type='button';wantedBtn.className='pelak-menu-wanted';wantedBtn.onclick=()=>{win.pelakSetMenuOpen?.(false);select('car_wanted');};
 const accountBtn=make('button','کسب‌وکارهای من');accountBtn.type='button';accountBtn.className='btn outline';accountBtn.onclick=()=>modal('owner','business','offer','store');
 const resumeBusinessManagement=()=>{if(!closed&&capabilities.owner)accountBtn.onclick();};
 win.pelakResumeBusinessManagementAfterLogin=resumeBusinessManagement;
 if(win.pelakDeferredBusinessManagementLogin){delete win.pelakDeferredBusinessManagementLogin;queueMicrotask(resumeBusinessManagement);}
 const legacyReviewBtn=make('button','بررسی دسته‌های تازه');legacyReviewBtn.type='button';legacyReviewBtn.className='btn outline mini';legacyReviewBtn.onclick=()=>modal('admin');
 function relocate(){
  const accountMenu=doc.querySelector('#pelakPwaAccount .pwa-account-menu');
  const account=accountMenu||doc.querySelector('#pelakPwaAccount .wrap')||doc.getElementById('pelakMineSection');
  if(capabilities.owner&&account&&!account.contains(accountBtn)){
   // The account menu is rebuilt after login or a language change. Keep one
   // local management action there, not a link that reinitializes the app.
   accountBtn.textContent=({fa:'کسب‌وکارهای من',en:'My businesses',ar:'أعمالي',ka:'ჩემი ბიზნესები'}[root.lang]||'کسب‌وکارهای من');
   const first=accountMenu?.querySelector('#pelakPwaSocialInbox');
   if(first)first.after(accountBtn);else account.append(accountBtn);
  }
  const adm=doc.getElementById('pelakListingStatusTabs'),owner=doc.getElementById('adminOwnerTools');if(!win.pelakUnifiedCategoryReviewV2&&capabilities.review&&adm&&owner&&!owner.classList.contains('hidden')&&!adm.contains(legacyReviewBtn))adm.append(legacyReviewBtn);if(win.pelakUnifiedCategoryReviewV2||owner?.classList.contains('hidden'))legacyReviewBtn.remove();
  const menu=doc.getElementById('pelakMenuItems');if(capabilities.public.includes('car_wanted')&&menu&&!menu.contains(wantedBtn)){const sell=menu.querySelector('button[data-target="sell"]');if(sell)sell.after(wantedBtn);else menu.append(wantedBtn);}
 }
 const ob=new MutationObserver(relocate);ob.observe(home,{childList:true,subtree:true});relocate();
 let wasHidden=cars.classList.contains('hidden');const watcher=new MutationObserver(()=>{const hidden=cars.classList.contains('hidden');if(hidden===wasHidden)return;wasHidden=hidden;if(hidden)suspendBrowse();else resumeBrowse({fallback:true});});watcher.observe(cars,{attributes:true,attributeFilter:['class']});
 const onRoute=e=>{const show=e.detail?.view==='listings';const locationBar=doc.getElementById('pelakLocationBar');if(locationBar)locationBar.hidden=!show;if(!show)suspendBrowse();else resumeBrowse();};win.addEventListener('pelak:pwa-route',onRoute);const onLocation=()=>{clearHint();if(browseSuspended){browseSuspended.invalid=true;return;}if(current!=='auto'&&current!=='payments')select(current,null,current==='newspaper'?newspaperSection:current==='services'?marketSection:null,['all','vehicles'].includes(current)?contents.querySelector('.pelak-all-search-input')?.value??'':'',captureBrowseFilters(contents));};win.addEventListener('pelak:location-change',onLocation);
 if(win.location?.hash==='#pelakPaymentServices')queueMicrotask(()=>select('payments'));

 const linkedNav=new URLSearchParams(win.location?.search||'').get('pelakCategoryNav');
 if(['account','favorites'].includes(linkedNav))queueMicrotask(()=>{const target=doc.querySelector('#pelakPwaBottomNav [data-route="'+linkedNav+'"]');if(target)target.click();else if(linkedNav==='favorites')doc.querySelector('.pelak-shortcuts .pelak-fav-launch')?.click();else nav?.('mine');});

 // One account-scoped intake. Never put photos, titles, or credentials in URL/sessionStorage.
 // A guest's selection stays in this tab while SMS login completes.
 let intakeDialog=null,intakeBusy=false,intakeState=null,intakeOwner=null,intakeRecovery=null,intakeGeneration=0,intakeSaveTimer=null,vehicleReturn=null,intakeAuthEpoch=0,intakeObservedIdentity=undefined;
 const intakeModuleURL='/pelak-listing-intake.bundle.mjs?v=5';let intakeModule=null;const loadIntake=()=>intakeModule??=(import(intakeModuleURL).catch(e=>{intakeModule=null;throw e;}));
 const validIntakeAuth=epoch=>!closed&&epoch===intakeAuthEpoch;
 const assertIntakeAuth=epoch=>{if(!validIntakeAuth(epoch))throw Error('حساب کاربری تغییر کرد. دوباره ثبت آگهی را باز کن.');};
 async function currentIntakeOwner(){try{const res=await db.auth.getUser();if(res?.data?.user?.id&&!res.data.user.is_anonymous&&!res.error)return res.data.user.id;}catch{}return null;}
 function persistIntake(state,immediate=false){intakeState={step:state.step,title:state.title,selected:state.selected,files:[...(state.files??[])]};clearTimeout(intakeSaveTimer);if(intakeRecovery&&intakeOwner){const recovery=intakeRecovery,snapshot=intakeState,owner=intakeOwner;const save=()=>{if(owner===intakeOwner&&recovery===intakeRecovery)void recovery.save(snapshot).catch(()=>{});};if(immediate)save();else intakeSaveTimer=setTimeout(save,300);}}
 function clearIntake(actor){if(actor!==intakeOwner)return;clearTimeout(intakeSaveTimer);intakeState=null;void intakeRecovery?.clear().catch(()=>{});}
 async function handoffIntake(state){
  const authEpoch=intakeAuthEpoch,actor=await currentIntakeOwner();assertIntakeAuth(authEpoch);
  if(intakeOwner&&actor!==intakeOwner)throw Error('حساب کاربری تغییر کرد. دوباره ثبت آگهی را باز کن.');
  persistIntake(state);
  if(!actor){win.pelakRememberListingLogin?.({route:'intake'});nav?.('auth');return true;}
  if(!intakeOwner){const next=createLocalDraftRecovery({owner:actor,kind:'listing-intake'});const old=await next.load().catch(()=>null);assertIntakeAuth(authEpoch);if(old?.title||old?.files?.length)throw Error('اطلاعات اولیه نیمه‌تمام این حساب وجود دارد. اطلاعات جدید در همین صفحه محفوظ است؛ ابتدا پیش‌نویس قبلی را تکمیل کن.');intakeOwner=actor;intakeRecovery=next;}
  // Preserve the intake until the existing owner form has successfully saved its recovery.
  await intakeRecovery?.save(intakeState).catch(()=>{});assertIntakeAuth(authEpoch);
  if(state.choice.category==='auto'){
   if(typeof win.pelakApplyListingIntake!=='function')throw Error('فرم خودرو هنوز آماده نیست. دوباره تلاش کن.');
   let result;try{if(vehicleReturn?.owner===actor){result=await win.pelakResumeVehicleIntake({...state,owner:actor,token:vehicleReturn.token});assertIntakeAuth(authEpoch);vehicleReturn=null;}else result=await win.pelakApplyListingIntake({...state,owner:actor});assertIntakeAuth(authEpoch);}catch(e){assertIntakeAuth(authEpoch);if(e.code!=='PELAK_INTAKE_EXISTING_VEHICLE_DRAFT')throw e;close();nav?.('sell');const disclosure=doc.getElementById('pelakNextDraftDisclosure');if(disclosure)disclosure.open=true;const note=doc.getElementById('pelakNextNotice');if(note)note.textContent=e.message;return true;}
   if(result?.durable)clearIntake(actor);
   close();nav?.('sell');win.pelakAdvanceListingIntake?.();return true;
  }
  const source=vehicleReturn?.owner===actor?vehicleReturn:null;vehicleReturn=null;
  if(source)nav?.('listings');
  modal('owner',state.choice.category,state.choice.intent,'listing',true,state.choice.marketGroup??'',{initialIntake:{title:state.title,files:state.files,owner:actor,trade:state.choice.trade??'',propertyType:state.choice.propertyType??''},onIntakeApplied:()=>{if(!validIntakeAuth(authEpoch))return;clearIntake(actor);if(source)win.pelakFinishVehicleCategorySwitch?.(source.token,actor);},onIntakeBlocked:()=>{}});

  return true;
 }
 async function chooseRegistration(){
  if(closed||intakeBusy||intakeDialog?.dialog?.open)return;
  intakeBusy=true;const authEpoch=intakeAuthEpoch;
  try{
   const [{availableIntakeChoices,openListingIntake},actor]=await Promise.all([loadIntake(),currentIntakeOwner()]);
   // The request may have captured the previous session before a sign-out or
   // account switch. Never read or open that account's recovery after a switch.
   if(!validIntakeAuth(authEpoch))return;
   if(intakeOwner!==actor){
    const recovery=actor?createLocalDraftRecovery({owner:actor,kind:'listing-intake'}):null;
    const saved=await recovery?.load().catch(()=>null);
    if(!validIntakeAuth(authEpoch))return;
    if(intakeOwner)intakeState=null;
    intakeOwner=actor;intakeRecovery=recovery;
    if(saved?.title||saved?.files?.length){if(intakeState?.title||intakeState?.files?.length){intakeOwner=null;intakeRecovery=null;}else intakeState=saved;}else if(actor&&intakeState)await recovery?.save(intakeState).catch(()=>{});
   }
   if(!validIntakeAuth(authEpoch))return;
   const state=intakeState??{};
   const generation=++intakeGeneration;const guard=s=>{if(generation===intakeGeneration)persistIntake(s);};intakeDialog=openListingIntake({doc,choices:availableIntakeChoices(capabilities),state,onChange:guard,onClose:s=>{if(generation===intakeGeneration)persistIntake(s,true);},onContinue:handoffIntake});
  }catch(e){if(validIntakeAuth(authEpoch))win.alert?.('فرم ثبت آگهی آماده نشد؛ اتصال اینترنت را بررسی و دوباره تلاش کن.');}finally{intakeBusy=false;}
 }
 async function returnToIntake(){
  if(closed||intakeBusy||intakeDialog?.dialog?.open)return;
  if(typeof win.pelakCaptureVehicleIntake!=='function')throw Error('دسته‌بندی هنوز آماده نیست؛ دوباره تلاش کن.');
  const authEpoch=intakeAuthEpoch,saved=await win.pelakCaptureVehicleIntake();assertIntakeAuth(authEpoch);const actor=await currentIntakeOwner();assertIntakeAuth(authEpoch);
  if(!actor||saved.owner!==actor||closed)throw Error('حساب کاربری تغییر کرد.');
  if(intakeOwner!==actor){
   const next=createLocalDraftRecovery({owner:actor,kind:'listing-intake'}),old=await next.load().catch(()=>null);assertIntakeAuth(authEpoch);
   if(old?.title||old?.files?.length)throw Error('ثبت آگهی دیگری نیمه‌تمام است؛ ابتدا آن را تکمیل کن. اطلاعات خودرو محفوظ است.');
   intakeOwner=actor;intakeRecovery=next;intakeState=null;
  }
  if((intakeState?.title||intakeState?.files?.length)&&!vehicleReturn)throw Error('ثبت آگهی دیگری نیمه‌تمام است؛ ابتدا آن را تکمیل کن. اطلاعات خودرو محفوظ است.');
  vehicleReturn={owner:actor,token:saved.token};persistIntake({...saved,step:saved.title.trim().length>=3?2:1,selected:'auto'},true);
  await chooseRegistration();
 }
 win.pelakReturnToListingIntake=returnToIntake;win.pelakRefreshVehicleCategoryBack?.();
 const resumeIntake=async()=>{
  if(closed)return;const authEpoch=intakeAuthEpoch;nav?.('listings',{noHistory:true,scroll:false});
  let choices,module;try{module=await loadIntake();choices=module.availableIntakeChoices(capabilities);}catch{if(validIntakeAuth(authEpoch))await chooseRegistration();return;}if(!validIntakeAuth(authEpoch))return;const expanded=module.expandIntakeChoices(choices).filter(module.isFinalIntakeChoice);const choice=expanded.find(c=>c.id===intakeState?.selected);
  if(choice&&intakeState?.title){try{if(await handoffIntake({...intakeState,choice}))return;}catch(e){if(!validIntakeAuth(authEpoch))return;await chooseRegistration();const status=intakeDialog?.dialog?.querySelector('.pelak-intake-status');if(status)status.textContent=e.message;return;}}
  await chooseRegistration();
 };
 win.pelakResumeListingIntakeAfterLogin=resumeIntake;
 if(win.pelakDeferredIntakeLogin){delete win.pelakDeferredIntakeLogin;queueMicrotask(resumeIntake);}
 const intakeAuth=db.auth.onAuthStateChange?.((event,session)=>{
  const identity=session?.user?.id??null,previous=intakeObservedIdentity,accountChanged=previous!==undefined&&previous!==null&&identity!==previous;
  if(['INITIAL_SESSION','SIGNED_IN','SIGNED_OUT','TOKEN_REFRESHED','USER_UPDATED','PASSWORD_RECOVERY'].includes(event)){
   if(event==='SIGNED_OUT'||intakeOwner&&identity!==intakeOwner||intakeObservedIdentity!==undefined&&identity!==intakeObservedIdentity||event==='SIGNED_IN'&&intakeObservedIdentity===undefined)++intakeAuthEpoch;
   intakeObservedIdentity=identity;
  }
  if(event==='SIGNED_OUT'||accountChanged||intakeOwner&&identity!==intakeOwner){++intakeGeneration;clearTimeout(intakeSaveTimer);intakeDialog?.close();intakeDialog=null;intakeState=null;intakeOwner=null;intakeRecovery=null;vehicleReturn=null;}
 });
 if(linkedNav==='register')queueMicrotask(()=>chooseRegistration());
 async function startRegistration(){if(!intakeState&&win.pelakCanChangeVehicleIntake?.()&&win.pelakVehicleIntakeHasValues?.()){try{await returnToIntake();return;}catch(e){win.alert?.(e.message||'اطلاعات خودرو محفوظ است؛ دوباره تلاش کن.');return;}}await chooseRegistration();}
 const click=e=>{const target=e.target.closest?.('[data-route="sell"],[data-pelak-view="sell"],[data-target="sell"]');if(capabilities.owner&&target&&target.id==='pelakHomeFreeListing'){e.preventDefault();e.stopImmediatePropagation();startRegistration();return;}if(capabilities.owner&&target&&target.matches('[data-route="sell"],[data-target="sell"]')){e.preventDefault();e.stopImmediatePropagation();startRegistration();return;}if(capabilities.owner&&current!=='auto'&&target){e.preventDefault();e.stopImmediatePropagation();if(['all','vehicles','payments'].includes(current)||current==='services'&&marketSection==='all')startRegistration();else if(current==='services'&&marketSection==='parts')modal('owner','parts','offer',activeView==='stores'?'store':'listing',true);else if(categoryViews[current]&&activeView==='stores')modal('owner',categoryViews[current].store,'offer','store',true);else if(current==='services')modal('owner','services','offer','listing',true,marketSection);else{const k=current==='newspaper'?(contents.querySelector('[data-newspaper-category][aria-pressed="true"]')?.dataset.newspaperCategory||'newspaper'):current;modal('owner',k,k==='car_wanted'?'wanted':'offer','listing',true);}return;}if(current!=='auto'&&current!=='all'&&e.target.closest?.('[data-target],[data-route]')&&!tabs.contains(e.target))close();};doc.addEventListener('click',click,true);
 return ()=>{closed=true;if(win.pelakResumeBusinessManagementAfterLogin===resumeBusinessManagement)delete win.pelakResumeBusinessManagementAfterLogin;if(win.pelakSelectVehicleType===chooseVehicleType)delete win.pelakSelectVehicleType;intakeDialog?.close();intakeAuth?.data?.subscription?.unsubscribe?.();if(win.pelakReturnToListingIntake===returnToIntake)delete win.pelakReturnToListingIntake;if(win.pelakResumeListingIntakeAfterLogin===resumeIntake)delete win.pelakResumeListingIntakeAfterLogin;if(win.pelakResumeCategoryAfterLogin===resumeAfterLogin)delete win.pelakResumeCategoryAfterLogin;close();ob.disconnect();watcher.disconnect();doc.removeEventListener('click',click,true);win.removeEventListener('pelak:pwa-route',onRoute);win.removeEventListener('pelak:location-change',onLocation);win.removeEventListener('pelak:browse-leaving',onLeaveBrowse);doc.removeEventListener('visibilitychange',onVisibility);win.removeEventListener('pagehide',onPageHide);win.removeEventListener('pageshow',onPageShow);browseAuth?.data?.subscription?.unsubscribe?.();clearHint();for(const name of ['pointerdown','touchstart','wheel','keydown','input'])doc.removeEventListener(name,cancelHint,true);if(win.pelakBrowseCanResume===browseCanResume)delete win.pelakBrowseCanResume;mineWatch?.disconnect();mineAuth?.data?.subscription?.unsubscribe?.();categoryMine?.dispose();if(jumpOther){jumpOther.hidden=true;jumpOther.onclick=null;}win.removeEventListener('pelak:listing-withdrawn',onOwnerWithdrawal);if(win.pelakRefreshOwnerCategoryMine===loadCategoryMine)delete win.pelakRefreshOwnerCategoryMine;if(win.pelakFetchOwnerCategoryMine===fetchUnifiedMine)delete win.pelakFetchOwnerCategoryMine;if(win.pelakRenderOwnerCategoryMine===renderUnifiedMine)delete win.pelakRenderOwnerCategoryMine;accountBtn.remove();legacyReviewBtn.remove();wantedBtn.remove();tabs.remove();host.remove();style.remove();if(payment)payment.hidden=originalPaymentHidden;};
}

