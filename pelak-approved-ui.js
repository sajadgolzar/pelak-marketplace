(()=>{'use strict';
const $=id=>document.getElementById(id);
const paths={menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',filter:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="white"/><circle cx="15" cy="17" r="2" fill="white"/>',radar:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="m12 12 7-7"/><circle cx="12" cy="12" r="1"/>',chart:'<path d="M3 3v18h18M7 16l5-6 4 3 5-7"/>',calc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2m4 0h2m-8 4h2m4 0h2m-8 3h2m4 0h2"/>',compare:'<path d="M4 7h16l-4-4M20 17H4l4 4"/>',car:'<path d="M3 16v-4l2-5h14l2 5v4M3 12h18M5 16v3m14-3v3"/>',plus:'<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="10"/>',chat:'<path d="M4 4h16v13H9l-5 4zM8 9h8m-8 4h5"/>',book:'<path d="M6 3h12v18l-6-4-6 4z"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01"/>'};
const icon=k=>'<svg class="pelak-ui-icon" viewBox="0 0 24 24" aria-hidden="true">'+paths[k]+'</svg>';
const words={fa:['منو','پلاک من','جست‌وجو','فیلترها','همه خودروها','آماده تحویل','در مسیر','خارج از کشور','ابزارهای خرید و فروش','رادار خودرو','قیمت روز','تخمین قیمت','مقایسه خودرو','زبان سایت','محاسبه هزینه واردات'],en:['Menu','My PELAK','Search','Filters','All cars','Ready','In transit','Abroad','Car buying and selling tools','Car radar','Daily prices','Price estimate','Compare cars','Site language','Import costs'],ar:['القائمة','بلاك الخاص بي','بحث','الفلاتر','كل السيارات','جاهزة للتسليم','في الطريق','خارج البلاد','أدوات البيع والشراء','رادار السيارات','أسعار اليوم','تقدير السعر','مقارنة السيارات','لغة الموقع','تكاليف الاستيراد'],ka:['მენიუ','ჩემი PELAK','ძიება','ფილტრები','ყველა ავტომობილი','მზადაა','გზაში','საზღვარგარეთ','ავტომობილის ყიდვა და გაყიდვა','რადარი','დღიური ფასები','ფასის შეფასება','შედარება','საიტის ენა','იმპორტის ხარჯები']};
const tr=i=>(words[document.documentElement.lang]||words.fa)[i];
function init(){
const root=document.documentElement,navin=document.querySelector('header.nav.pelak-premium-header .navin'),trigger=$('pelakMenuTrigger'),quick=document.querySelector('.pelak-quick-search'),intro=document.querySelector('.pelak-new-intro'),menu=$('pelakMenuItems'),status=$('statusFilter');
if(!navin||!trigger||!intro||!quick||!menu||!status||typeof window.pelakNavigate!=='function')return;
if(new URLSearchParams(location.search).get('classic')==='1')return;
const mobile=root.classList.contains('pelak-pwa-mode');
const account=document.createElement('button');account.type='button';account.className='pelak-header-account';account.innerHTML=icon('user');const signedIn=()=>typeof user!=='undefined'&&!!user;
const loginLabels={fa:'ورود / ثبت‌نام',en:'Sign in / Sign up',ar:'تسجيل الدخول / إنشاء حساب',ka:'შესვლა / რეგისტრაცია'};
function paintAccountLabel(){const label=signedIn()?tr(1):(loginLabels[root.lang]||loginLabels.fa);account.setAttribute('aria-label',label);account.title=label;}
account.addEventListener('click',()=>window.pelakNavigate(!signedIn()?'auth':root.classList.contains('pelak-pwa-mode')?'account':'mine'));
const authIdentity=$('who');if(authIdentity)new MutationObserver(paintAccountLabel).observe(authIdentity,{childList:true,characterData:true,subtree:true});
navin.append(trigger,account);trigger.innerHTML=icon('menu');trigger.dataset.pelakUserText='1';
const submit=$('pelakQuickSubmit');submit.innerHTML=icon('search');submit.dataset.pelakUserText='1';const searchSymbol=quick.querySelector('.pelak-search-symbol');if(searchSymbol){searchSymbol.hidden=true;searchSymbol.setAttribute('aria-hidden','true');}
// The legacy recent-search panel is created at DOMContentLoaded, after deferred scripts may run.
// Resolve it on each interaction instead of capturing a potentially absent node.
function showRecent(show){
 const recent=document.querySelector('.pelak-next-search'),details=recent?.querySelector('details');
 if(!recent||!details)return;
 recent.classList.toggle('pelak-recent-visible',show);
 details.open=show;
}
const isSearchField=target=>target?.id==='pelakQuickQuery';
const insideSearch=target=>!!target?.closest?.('.pelak-quick-search,.pelak-next-search');
document.addEventListener('focusin',e=>{if(isSearchField(e.target))showRecent(true);else if(!insideSearch(e.target))showRecent(false)});
document.addEventListener('pointerdown',e=>{if(!insideSearch(e.target))showRecent(false)},true);
document.addEventListener('click',e=>{
 if(isSearchField(e.target))showRecent(true);
 else if(e.target.closest?.('#pelakQuickSubmit,[data-next-query],#pelakNextRecent button'))showRecent(false);
},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'||(e.key==='Enter'&&isSearchField(e.target)))showRecent(false)},true);
showRecent(false);
const chips=document.createElement('div');chips.className='pelak-filter-chips';chips.dataset.pelakUserText='1';
const items=[['filter',3],['',4],['ready',5],['in_transit',6],['abroad',7]];
const chipButtons=items.map(([v,i])=>{const b=document.createElement('button');b.type='button';b.dataset.status=v;b.dataset.labelIndex=String(i);b.addEventListener('click',()=>{if(v==='filter'){window.pelakNavigate('search');return;}window.pelakNavigate('listings',{scroll:false});window.pelakResetPublicFilters?.();status.value=v;status.dispatchEvent(new Event('change',{bubbles:true}));$('searchBtn')?.click();paintChips()});chips.append(b);return b});intro.append(chips);
function paintChips(){chipButtons.forEach(b=>{if(b.dataset.status!=='filter')b.setAttribute('aria-pressed',String(status.value===b.dataset.status))})}
status.addEventListener('change',paintChips);
const toolsBox=document.createElement('section');toolsBox.id='pelakApprovedTools';toolsBox.dataset.pelakUserText='1';const heading=document.createElement('h2');const grid=document.createElement('div');grid.className='pelak-tool-grid';toolsBox.append(heading,grid);
const toolData=[['/radar.html','radar',9],['/prices/','chart',10],['/car-price','calc',11],['/comparisons/','compare',12]];
const toolLinks=toolData.map(([href,k,i])=>{const a=document.createElement('a');a.href=href;a.innerHTML=icon(k)+'<span></span>';a.dataset.labelIndex=String(i);grid.append(a);return a});
const oldTools=$('pelak-discovery-links');if(oldTools)oldTools.after(toolsBox);else intro.after(toolsBox);
const lang=$('pelakSiteLang');let languageLabel=null,languageSelect=null;
if(lang){const holder=document.createElement('label');holder.className='pelak-ui-lang';holder.dataset.pelakUserText='1';languageLabel=document.createElement('span');languageSelect=document.createElement('select');for(const opt of lang.options)languageSelect.append(new Option(opt.textContent,opt.value));languageSelect.value=lang.value;languageSelect.addEventListener('change',()=>{lang.value=languageSelect.value;lang.dispatchEvent(new Event('change',{bubbles:true}))});holder.append(languageLabel,languageSelect);menu.before(holder)}
const importLink=document.createElement('a');importLink.href='/import-cost/';importLink.dataset.pelakUserText='1';importLink.innerHTML=icon('calc')+'<span></span>';const compareEntry=menu.querySelector('button[data-target="compare"]');if(compareEntry){compareEntry.after(importLink);if(compareEntry.hasAttribute('data-pv-group-collapsed'))importLink.setAttribute('data-pv-group-collapsed','true');}else menu.append(importLink);
if(!mobile){const auth=document.querySelector('.pelak-control-auth');if(auth)menu.before(auth);}
function updateLabels(){trigger.setAttribute('aria-label',tr(0));paintAccountLabel();submit.setAttribute('aria-label',tr(2));chipButtons.forEach(b=>{b.innerHTML=(b.dataset.status==='filter'?icon('filter'):'')+tr(Number(b.dataset.labelIndex))});heading.textContent=tr(8);toolLinks.forEach(a=>a.querySelector('span').textContent=tr(Number(a.dataset.labelIndex)));if(languageLabel){languageLabel.textContent=tr(13);languageSelect.setAttribute('aria-label',tr(13));languageSelect.value=lang.value;}importLink.querySelector('span').textContent=tr(14);paintChips()}
function addMenuIcons(){const map={listings:'car',sell:'plus',search:'search',mine:'user',messages:'chat',compare:'compare',support:'help',dealer:'car',apps:'plus',brands:'car',journal:'book',about:'help',admin:'user'};for(const b of menu.querySelectorAll('button[data-target]')){const k=map[b.dataset.target];if(!k||b.querySelector('.pelak-ui-menu-icon'))continue;const span=document.createElement('span');span.className='pelak-ui-menu-icon';span.setAttribute('aria-hidden','true');span.innerHTML=icon(k);b.prepend(span)}}
function organizeApprovedMenu(){
 const titles=[...menu.querySelectorAll(':scope > [data-pelak-menu-group]')];
 const groups=new Map(titles.map(t=>[t.dataset.pelakMenuGroup,t]));
 const admin=$('pelakAdminMenuItem');
 const parentGroup=n=>{for(let p=n.previousElementSibling;p;p=p.previousElementSibling){if(p.hasAttribute('data-pelak-menu-group'))return p;}return null;};
 function place(n,key){
  const title=groups.get(key);if(!title||!n)return;
  if(parentGroup(n)!==title){let next=title.nextElementSibling;while(next&&!next.hasAttribute('data-pelak-menu-group'))next=next.nextElementSibling;menu.insertBefore(n,next);}
  const collapsed=title.getAttribute('aria-expanded')==='false';
  if(collapsed&&n.getAttribute('data-pv-group-collapsed')!=='true')n.setAttribute('data-pv-group-collapsed','true');
  if(!collapsed&&n.hasAttribute('data-pv-group-collapsed'))n.removeAttribute('data-pv-group-collapsed');
 }
 function syncMenu(){
  // Move public tools out of the admin group, including late feature links.
  for(const n of menu.querySelectorAll(':scope > a[data-pelak-price-link],:scope > a[data-discovery-link],:scope > a[data-radar-link],:scope > a[href="/import-cost/"]'))place(n,'knowledge');
  const adminTitle=groups.get('admin');
  if(adminTitle){
   for(const n of [...menu.children])if(n!==admin&&!n.hasAttribute('data-pelak-menu-group')&&parentGroup(n)===adminTitle)place(n,'services');
   if(admin){place(admin,'admin');adminTitle.hidden=admin.hidden;}
   else adminTitle.hidden=true;
  }
 }
 syncMenu();
 new MutationObserver(syncMenu).observe(menu,{childList:true});
 if(admin)new MutationObserver(syncMenu).observe(admin,{attributes:true,attributeFilter:['hidden']});
 window.addEventListener('pelak:admin-role',syncMenu);
}

function sync(){const cars=$('cars');const on=!!cars&&!cars.classList.contains('hidden');toolsBox.classList.toggle('pelak-ui-hidden',!on);intro.classList.toggle('pelak-ui-hidden',!on);if(!on)showRecent(false);paintChips()}
const cars=$('cars');if(cars)new MutationObserver(sync).observe(cars,{attributes:true,attributeFilter:['class']});
window.addEventListener('pelak:pwa-route',sync);window.addEventListener('pelak:language-changed',()=>{updateLabels();addMenuIcons()});window.addEventListener('pelak:public-loaded',paintChips);
updateLabels();addMenuIcons();organizeApprovedMenu();root.classList.add('pelak-approved-ui');sync();
root.classList.remove('pelak-initial-layout','pelak-initial-mobile');
// Signal only after the actual approved shell and its mobile navigation are mounted.
if(!matchMedia('(max-width: 760px)').matches||document.getElementById('pelakPwaBottomNav')){window.pelakStartupUiReady=true;window.dispatchEvent(new Event('pelak:ui-ready'));}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

/* Social listing integration: only for public details; leaves old chat available until coordinated cutover. */
(()=>{'use strict';
let loadPromise=null, active=null;
function socialBarStyle(){if(document.getElementById('pelak-detail-social-parity'))return;const style=document.createElement('style');style.id='pelak-detail-social-parity';style.textContent="#pelakDetailSecondary .pelak-detail-socialbar{display:flex;direction:ltr;align-items:center;gap:1px;min-height:48px;padding:2px 6px;border-top:1px solid #e8edf3;grid-column:1/-1;order:99;background:#fff;color:#10233f}\n#pelakDetailSecondary .pelak-feed-social-slot{min-width:0;flex:0 1 auto}\n#pelakDetailSecondary .pelak-detail-socialbar .ps-feed-bar{display:flex;flex-wrap:nowrap;align-items:center;gap:0!important}\n#pelakDetailSecondary .pelak-detail-socialbar button,#pelakDetailSecondary .pelak-detail-socialbar .pelak-bookmark{display:inline-flex!important;position:static!important;align-items:center;justify-content:center;gap:3px;min-height:44px!important;min-width:38px!important;width:auto!important;margin:0!important;padding:4px 5px!important;border:0!important;background:transparent!important;box-shadow:none!important;border-radius:7px!important;color:#10233f!important;transform:none!important;line-height:1!important;backdrop-filter:none!important}\n#pelakDetailSecondary .pelak-detail-socialbar button svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}\n#pelakDetailSecondary .pelak-detail-socialbar .ps-action-count{font-size:clamp(10px,2.7vw,13px);font-weight:700;font-variant-numeric:tabular-nums}\n#pelakDetailSecondary .pelak-detail-socialbar .ps-feed-bar button[aria-pressed=true]:first-child{color:#e33c54!important}\n#pelakDetailSecondary .pelak-detail-socialbar .ps-feed-bar button[aria-pressed=true]:first-child svg{fill:currentColor}\n#pelakDetailSecondary .pelak-detail-socialbar .ps-feed-bar button[aria-pressed=true]:nth-child(2){color:#64748b!important}\n#pelakDetailSecondary .pelak-detail-socialbar .ps-note:empty{display:none!important}\n#pelakDetailSecondary .pelak-detail-socialbar .ps-note:not(:empty){font-size:10px;max-width:65px;line-height:1.2}\n#pelakDetailSecondary .pelak-detail-socialbar .pelak-bookmark{margin-inline-start:auto!important;font-size:0!important;min-width:44px!important}\n#pelakDetailSecondary .pelak-detail-socialbar button:focus-visible{outline:2px solid #173451;outline-offset:-2px}\n#pelakDetailSecondary .pelak-detail-socialbar{flex-wrap:wrap;margin:0;padding:2px 6px;min-width:0}#pelakDetailSecondary .pelak-detail-socialbar .pelak-feed-social-slot{min-width:0;flex:0 1 auto}#pelakDetailSecondary .pelak-detail-socialbar .ps-note:not(:empty){max-width:none;flex-basis:100%}#pelakDetailSecondary .pelak-detail-socialbar .ps-feed-bar{flex-wrap:wrap}#pelakDetailSecondary .pelak-detail-socialbar .pelak-bookmark{inset:auto!important;-webkit-backdrop-filter:none!important}";document.head.append(style);}
function load(){
 if(window.PelakListingSocial)return Promise.resolve(window.PelakListingSocial);
 if(loadPromise)return loadPromise;
 loadPromise=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='/pelak-listing-social.js?v=3';s.async=true;
  s.onload=()=>window.PelakListingSocial?resolve(window.PelakListingSocial):reject(Error('social_missing'));
  s.onerror=()=>{s.remove();reject(Error('social_load_failed'))};document.head.append(s);
 }).catch(e=>{loadPromise=null;throw e});
 return loadPromise;
}
function clear(){
 const old=active;active=null;if(!old)return;
 old.observer?.disconnect();old.instance?.dispose();old.row.remove();
}
function install(){
 const previous=window.pelakPublicDetailExtras;
 if(typeof previous!=='function'||previous.pelakSocialWrapped)return;
 function wrapped(listing,host){
  clear();
  previous.call(this,listing,host);
  if(listing?.listing_status!=='published'||!host?.isConnected||typeof db==='undefined'||!db)return;
  const overlay=host.closest('.pelak-detail-backdrop');
  if(!overlay||overlay.hidden)return;
  socialBarStyle();
  const row=document.createElement('div');row.className='pelak-detail-socialbar';row.dataset.pelakUserText='1';
  const slot=document.createElement('div');slot.className='pelak-feed-social-slot';row.append(slot);
  const shareAction=host.querySelector('.pelak-share-actions button');
  if(shareAction){const share=document.createElement('button');share.type='button';share.className='pelak-feed-share';share.setAttribute('aria-label',({fa:'اشتراک‌گذاری',en:'Share',ar:'مشاركة',ka:'გაზიარება'})[document.documentElement.lang]||'Share');share.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 2 7 11l-5-2 20-7ZM22 2l-7 20-4-10M11 12l11-10"/></svg>';share.addEventListener('click',()=>shareAction.click());row.append(share);}
  const bookmarkSlot=overlay.querySelector('#pelakDetailBookmarkSlot');const bookmark=bookmarkSlot?.querySelector('button.pelak-bookmark');
  if(bookmark){bookmark.classList.remove('pelak-detail-bookmark');row.append(bookmark);bookmarkSlot.hidden=true;}
  host.prepend(row);
  const state={row,slot,instance:null,observer:null};active=state;
  state.observer=new MutationObserver(()=>{if(active===state&&(overlay.hidden||!slot.isConnected))clear()});
  state.observer.observe(overlay,{attributes:true,attributeFilter:['hidden']});
  state.observer.observe(host,{childList:true});
  load().then(api=>{
   if(active!==state||overlay.hidden||!slot.isConnected)return null;
   return api.mount({db,listing,host:slot,compact:true,onLogin:()=>{
    if(active!==state)return;
    overlay.querySelector('.pelak-detail-close')?.click();
    window.pelakNavigate?.('auth');
   }});
  }).then(instance=>{
   if(active!==state){instance?.dispose();return;}
   state.instance=instance;
   if(!instance)slot.hidden=true;
  }).catch(()=>{if(active===state)slot.hidden=true});
 }
 wrapped.pelakSocialWrapped=true;window.pelakPublicDetailExtras=wrapped;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();

/* Upgrade the public showroom link reached from an existing listing; keep existing profile and contact UI. */
(()=>{'use strict';
let scriptPromise=null,seq=0,current=null;
const dispose=()=>{current?.dispose();current=null};
function load(){if(window.PelakShowroomInventory)return Promise.resolve(window.PelakShowroomInventory);
 if(scriptPromise)return scriptPromise;
 scriptPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/pelak-showroom-inventory.js?v=1';s.async=true;s.onload=()=>window.PelakShowroomInventory?resolve(window.PelakShowroomInventory):reject(Error('missing'));s.onerror=()=>{s.remove();reject(Error('load'))};document.head.append(s)}).catch(e=>{scriptPromise=null;throw e});return scriptPromise}
function install(){
 const previous=window.pelakShowFreeShowroom,overlay=document.getElementById('pelakProOverlay'),host=document.getElementById('pelakProOverlayBody');
 if(typeof previous!=='function'||previous.pelakInventoryWrapped||!overlay||!host)return;
 async function upgrade(slug,token,intro){
  if(token!==seq||!intro?.isConnected||overlay.hidden||typeof db==='undefined'||!db)return;
  try{const api=await load();if(token!==seq||!intro.isConnected||overlay.hidden)return;
   const instance=await api.mount({db,slug,host,intro,onOpen:row=>{if(token!==seq||overlay.hidden||!intro.isConnected)return;document.getElementById('pelakProOverlayClose')?.click();window.pelakOpenDetails?.(row)}});
   if(token!==seq||overlay.hidden||!intro.isConnected){instance?.dispose();return}current=instance;
  }catch(_){/* Existing showroom remains available if the optional upgrade fails. */}
 }
 async function wrapped(slug){
  const token=++seq;dispose();await previous.call(this,slug);
  const intro=host.querySelector(':scope > .pelak-pro-showroom');
  await upgrade(slug,token,intro);
 }
 wrapped.pelakInventoryWrapped=true;window.pelakShowFreeShowroom=wrapped;
 new MutationObserver(()=>{if(overlay.hidden){seq++;dispose()}else if(current&&!host.querySelector('.psr-inventory')){seq++;dispose()}}).observe(overlay,{attributes:true,attributeFilter:['hidden']});
 // Existing direct URL is handled by the legacy initializer; upgrade after its profile renders.
 const linked=new URLSearchParams(location.search).get('showroom');
 if(linked&&/^[a-z0-9-]{4,100}$/i.test(linked)){
  const observer=new MutationObserver(()=>{const intro=host.querySelector(':scope > .pelak-pro-showroom');if(!intro||overlay.hidden)return;observer.disconnect();const token=++seq;dispose();void upgrade(linked,token,intro)});
  observer.observe(host,{childList:true});
  setTimeout(()=>observer.disconnect(),15000);
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();

/* Directory uses the shared paginated showroom entry instead of its old closure. */
(()=>{'use strict';
const labels={fa:['نمایشگاه‌های آنلاین پلاک','مشاهده نمایشگاه','آگهی فعال','نمایشگاه تأییدشده','هنوز نمایشگاه عمومی ثبت نشده است.','دریافت نمایشگاه‌ها ناموفق بود.','در حال دریافت…'],en:['PELAK showrooms','View showroom','active listings','Verified showroom','No public showrooms yet.','Could not load showrooms.','Loading…'],ar:['معارض بلاك','عرض المعرض','إعلانات نشطة','معرض موثق','لا توجد معارض عامة بعد.','تعذر تحميل المعارض.','جارٍ التحميل…'],ka:['PELAK-ის ავტოსალონები','ავტოსალონის ნახვა','აქტიური განცხადება','დადასტურებული ავტოსალონი','საჯარო ავტოსალონები ჯერ არ არის.','ჩატვირთვა ვერ მოხერხდა.','იტვირთება…']};
let request=0;
const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
async function openDirectory(){
 const overlay=document.getElementById('pelakProOverlay'),host=document.getElementById('pelakProOverlayBody'),title=document.getElementById('pelakProOverlayTitle');
 if(!overlay||!host||!title||typeof db==='undefined'||!db)return;
 const t=labels[document.documentElement.lang]||labels.en,token=++request;
 const container=el('section','pelak-social-showroom-directory');container.dataset.pelakUserText='1';
 title.textContent=t[0];host.replaceChildren(container);container.append(el('p','hint',t[6]));overlay.hidden=false;document.body.classList.add('pelak-pro-modal-open');document.getElementById('pelakDrawer')?.classList.remove('open');
 const live=()=>token===request&&container.isConnected&&!overlay.hidden;
 try{
  const {data,error}=await db.rpc('pelak_public_showroom_directory');if(error)throw error;if(!live())return;container.replaceChildren();
  const rows=Array.isArray(data)?data:[];if(!rows.length){container.append(el('p','hint',t[4]));return}
  for(const row of rows){
   if(!/^[a-z0-9-]{4,100}$/i.test(row.slug||''))continue;
   const card=el('article','pelak-pro-item'),head=el('div','row'),name=el('strong','',row.name||t[0]);
   const path=row.avatar_path?db.storage.from('pelak-showrooms').getPublicUrl(row.avatar_path).data.publicUrl:row.logo;
   if(typeof path==='string'&&/^https:\/\//i.test(path)){const im=el('img');im.alt='';im.loading='lazy';im.referrerPolicy='no-referrer';im.style.cssText='width:54px;height:54px;object-fit:cover;border-radius:12px';im.src=path;head.append(im)}
   head.append(name);card.append(head,el('small','', [row.city,Number(row.cars||0).toLocaleString(document.documentElement.lang||'fa')+' '+t[2]].filter(Boolean).join(' · ')));
   if(row.verified===true)card.append(el('span','badge',t[3]));
   const b=el('button','btn outline',t[1]);b.type='button';b.addEventListener('click',()=>{if(live())window.pelakShowFreeShowroom?.(row.slug)});card.append(b);container.append(card);
  }
 }catch(_){if(live())container.replaceChildren(el('p','hint',t[5]))}
}
function install(){
 const menu=document.getElementById('pelakMenuItems');if(!menu)return;
 // Match the existing localized directory label; never replace an unrelated menu item.
 const candidates=[...menu.querySelectorAll('button.pelak-pro-menu-item')];
 const old=candidates.find(b=>['نمایشگاه‌های آنلاین','Online showrooms','معارض السيارات عبر الإنترنت','ონლაინ ავტოსალონები'].some(label=>b.textContent.includes(label)));
 if(!old||old.dataset.pelakSocialDirectory)return;
 const b=old.cloneNode(true);b.dataset.pelakSocialDirectory='1';b.addEventListener('click',openDirectory);old.replaceWith(b);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();

/* Startup intro is now embedded before the shell; never load it late here. */

/* Load photo-first only when the listing form exists. Existing form remains the fallback. */
(()=>{'use strict';function install(){if(!document.getElementById('listingForm')||document.getElementById('pelak-photo-first-script'))return;const s=document.createElement('script');s.id='pelak-photo-first-script';s.src='/pelak-photo-first.js?v=1';s.async=true;document.head.append(s)}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install()})();
