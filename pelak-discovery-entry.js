(()=>{const label=()=>({fa:'قیمت روز و راهنمای خرید',en:'Prices and buying guides',ar:'الأسعار ودليل الشراء',ka:'ფასები და გზამკვლევები'})[document.documentElement.lang]||'قیمت روز و راهنمای خرید';
const radarLabel=()=>({fa:'رادار خودرو (آزمایشی)',en:'Car radar (beta)',ar:'رادار السيارات (تجريبي)',ka:'ავტომობილის რადარი (ბეტა)'})[document.documentElement.lang]||'رادار خودرو (آزمایشی)';
window.pelakRadarSearchLink=(make,model)=>{
 const query=model.trim();
 if(!query||query.length>80||make.length>80)return null;
 const url=new URL('/radar.html',location.origin);
 url.searchParams.set('src','saved-search');
 if(make)url.searchParams.set('make',make);
 url.searchParams.set('model',query);
 const link=document.createElement('a');
 link.href=url.href;
 link.className='btn outline';
 link.dataset.pelakUserText='1';
 link.textContent=({fa:'ذخیرهٔ این جست‌وجو در رادار',en:'Save this search in Radar',ar:'حفظ هذا البحث في الرادار',ka:'ძიების შენახვა რადარში'})[document.documentElement.lang]||'ذخیرهٔ این جست‌وجو در رادار';
 return link;
};
function addRadarLink(){
 const root=document.getElementById('pelakMenuItems');if(!root||root.querySelector('[data-radar-link]'))return;
 const a=document.createElement('a');a.href='/radar.html';a.dataset.radarLink='1';a.textContent=radarLabel();a.style.cssText='display:block;padding:12px 16px;color:inherit;text-underline-offset:4px';
 const search=root.querySelector('[data-target="search"]');if(search)search.after(a);else root.append(a);
}
// Installed iPhone account menu is rebuilt on navigation, language and auth changes.
function addPwaRadar(){
 const panel=document.getElementById('pelakPwaAccount');
 const menu=panel?.querySelector('.pwa-account-menu');if(!menu)return;
 let button=menu.querySelector('[data-pwa-radar]');
 if(!button){
  button=document.createElement('button');button.type='button';button.className='btn outline';button.dataset.pwaRadar='1';button.dataset.pelakUserText='1';
  button.addEventListener('click',()=>location.assign('/radar.html'));
  const anchor=menu.querySelector('#pelakPwaCheckUpdate');
  if(anchor)anchor.after(button);else menu.append(button);
 }
 const title=radarLabel();if(button.dataset.radarLabel!==title){
  button.dataset.radarLabel=title;button.textContent=title;
  const arrow=document.createElement('span');arrow.textContent='›';arrow.setAttribute('aria-hidden','true');button.append(arrow);
 }
}
function observePwaRadar(){
 const panel=document.getElementById('pelakPwaAccount');if(!panel)return;
 const wrap=panel.querySelector('.wrap');if(!wrap)return;
 addPwaRadar();
 // Watch only direct account content replacement, never the entire document.
 new MutationObserver(addPwaRadar).observe(wrap,{childList:true});
 window.addEventListener('pelak:pwa-route',e=>{if(e.detail?.view==='account')addPwaRadar();});
 window.addEventListener('pelak:language-changed',addPwaRadar);
}
function showSavedModel(){
 try {
  const model=localStorage.getItem('pelak_saved_model_search');
  const input=document.getElementById('pelakQuickQuery');
  if(!model||!input)return;
  let link=document.getElementById('pelakSavedModel');
  if(!link){
   link=document.createElement('a');link.id='pelakSavedModel';link.className='btn outline';
   (input.closest('form')||input.parentElement).after(link);
  }
  const url=new URL('/',location.origin);url.searchParams.set('q',model);
  link.href=url.href;link.textContent='جست‌وجوی ذخیره‌شده: '+model;
 } catch (_) {}
}
window.pelakShowSavedModel=showSavedModel;
function resumeRadarLogin(params){
 const returnTo=new URL('/radar.html',location.origin);
 returnTo.searchParams.set('src','login-return');
 for(const key of ['make','model','city','budget','newAlert','dropAlert','deviceAlert']){
  const value=params.get(key);
  if(value!==null&&value.length<=80)returnTo.searchParams.set(key,value);
 }
 window.pelakNavigate?.('auth');
 const auth=typeof db!=='undefined'?db?.auth:null;
 if(!auth)return;
 let returning=false;
 const resume=session=>{
  if(returning||!session?.user)return;
  returning=true;location.replace(returnTo.href);
 };
 // The session callback stays synchronous for Supabase; navigation runs outside it.
 auth.onAuthStateChange((_event,session)=>{if(session?.user)setTimeout(()=>resume(session),0);});
 auth.getSession().then(({data,error})=>{if(!error)resume(data?.session);}).catch(()=>{});
}
function init(){showSavedModel();addRadarLink();observePwaRadar();for(const selector of ['#pelakMenuItems','footer.foot .wrap']){const root=document.querySelector(selector);if(root&&!root.querySelector('[data-discovery-link]')){const a=document.createElement('a');a.href='/car-guide/';a.dataset.discoveryLink='1';a.textContent=label();a.style.cssText='display:block;padding:12px 16px;color:inherit;text-underline-offset:4px';root.append(a);}}
 const params=new URLSearchParams(location.search),q=(params.get('q')||'').trim();
 if(params.get('pelakRadarLogin')==='1'){resumeRadarLogin(params);return;}
 if(!q||q.length>80||params.has('listing')||params.has('pelakView')||params.has('showroom'))return;
 const $=id=>document.getElementById(id);
 let cancelled=false,applied=false,scrolled=false,radarTarget=null,radarObserver=null;
 function cancel(){cancelled=true;radarObserver?.disconnect();$('pelakLinkedSearch')?.remove();$('pelakEmptyRadar')?.remove();}
 document.addEventListener('input',e=>{if(e.isTrusted&&e.target?.matches?.('#pelakQuickQuery,.searchbox input,.searchbox select'))cancel();},true);
 document.addEventListener('change',e=>{if(e.isTrusted&&e.target?.matches?.('.searchbox input,.searchbox select'))cancel();},true);
 document.addEventListener('click',e=>{if(e.isTrusted&&e.target?.closest?.('[data-pelak-view],[data-target],.pelak-header-account,#pelakQuickSubmit,#searchBtn,[data-pelak-close],.pwa-bottom-nav button,#pelakPwaBottomNav button,.pelak-filter-chips button'))cancel();},true);
 window.addEventListener('pelak:pwa-route',e=>{if(e.detail?.view!=='listings')cancel();});
 function banner(text){
  const grid=$('carsGrid');if(!grid)return;
  let panel=$('pelakLinkedSearch');
  if(!panel){panel=document.createElement('div');panel.id='pelakLinkedSearch';panel.className='panel';panel.style.cssText='display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin:12px 0;padding:14px;border:1px solid #dce3ea;border-radius:12px;background:#fff';
   const label=document.createElement('strong');label.dataset.linkedSearchLabel='1';
   const all=document.createElement('a');all.className='btn outline';all.href='/';all.textContent=({fa:'مشاهده همه خودروها',en:'View all cars',ar:'عرض جميع السيارات',ka:'ყველა ავტომობილი'})[document.documentElement.lang]||'مشاهده همه خودروها';
   panel.append(label,all);grid.before(panel);}
  panel.querySelector('[data-linked-search-label]').textContent=(({fa:'آگهی‌های مرتبط با ',en:'Listings for ',ar:'إعلانات ',ka:'განცხადებები: '})[document.documentElement.lang]||'آگهی‌های مرتبط با ')+text;
 }
 function syncEmptyRadar(){
  const grid=$('carsGrid');if(!grid)return;
  const empty=grid.querySelector('[data-pelak-search-empty="1"]');
  const current=$('pelakEmptyRadar');
  if(cancelled||!radarTarget||!empty||empty.parentElement.querySelector('a[href*="src=saved-search"]')||!$('pelakLinkedSearch')){current?.remove();return;}
  if(current&&empty.contains(current))return;
  current?.remove();
  const url=new URL('/radar.html',location.origin);
  url.searchParams.set('src','empty-search');
  if(radarTarget.make)url.searchParams.set('make',radarTarget.make);
  url.searchParams.set('model',radarTarget.model);
  const c=document.createElement('div');c.id='pelakEmptyRadar';c.dataset.pelakUserText='1';c.style.cssText='display:grid;justify-items:center;gap:8px;margin-top:12px';
  const lang=document.documentElement.lang;
  const words=({fa:['هر وقت این خودرو آگهی شد، خبرم کن','شرایط جست‌وجو را در رادار حساب پلاک ذخیره کن.'],en:['Notify me when this car is listed','Save this search in your PELAK account radar.'],ar:['أخبرني عند نشر إعلان لهذه السيارة','احفظ البحث في رادار حساب بلاك.'],ka:['შემატყობინე ამ მანქანის დამატებისას','შეინახე ძიება PELAK-ის რადარში.']})[lang]||['هر وقت این خودرو آگهی شد، خبرم کن','شرایط جست‌وجو را در رادار حساب پلاک ذخیره کن.'];
  const a=document.createElement('a');a.className='btn primary';a.href=url.href;a.textContent=words[0];a.style.cssText='min-height:44px;text-align:center;white-space:normal';
  const note=document.createElement('small');note.textContent=words[1];c.append(a,note);empty.append(c);
 }
 function apply(){
  if(cancelled)return;
  const input=$('pelakQuickQuery'),search=$('searchText'),make=$('makeFilter'),model=$('modelFilter');
  if(!input||!search||!make||!model||typeof window.pelakNavigate!=='function')return;
  // Do not simulate the quick-submit click: it opens advanced search.
  window.pelakNavigate('listings',{scroll:false,noHistory:true});
  if(!applied)window.pelakResetPublicFilters?.();
  const api=window.pelakVehicleTypeahead, norm=api?.normalize;
  let exact=null;
  if(norm&&api?.matching&&api?.selectOption){
   const matches=api.matching(q).filter(r=>r.kind==='model'&&(norm(r.model)===norm(q)||norm(r.make+' '+r.model)===norm(q)));
   const unique=new Map(matches.map(r=>[norm(r.make)+'|'+norm(r.model),r]));
   if(unique.size===1)exact=[...unique.values()][0];
  }
  if(exact){
   api.selectOption(make,exact.make);make.dispatchEvent(new Event('change',{bubbles:true}));
   api.selectOption(model,exact.model);model.dispatchEvent(new Event('change',{bubbles:true}));
   search.value='';
  }else{
   make.value='';model.value='';search.value=q;
  }
  const trim=$('trimFilter');if(trim)trim.value='';
  input.value=q;
  search.dispatchEvent(new Event('input',{bubbles:true}));
  // Existing published-listings search handles paging and server-side filtering.
  if(typeof window.renderPublic==='function')window.renderPublic();
  else $('searchBtn')?.click();
  banner(exact?[exact.make,exact.model].join(' '):q);
  radarTarget={make:exact?.make||'',model:exact?.model||q};
  if(!radarObserver&&$('carsGrid')){radarObserver=new MutationObserver(syncEmptyRadar);radarObserver.observe($('carsGrid'),{childList:true});}
  syncEmptyRadar();
  applied=true;
  if(!scrolled){scrolled=true;$('cars')?.scrollIntoView({behavior:'smooth',block:'start'});}
 }
 // Reapply once after the initial auth/filter reset and first public load.
 window.addEventListener('pelak:public-loaded',()=>setTimeout(apply,0),{once:true});
 if(document.readyState==='complete')setTimeout(apply,0);else window.addEventListener('load',()=>setTimeout(apply,0),{once:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();window.addEventListener('pelak:language-changed',()=>{document.querySelectorAll('[data-discovery-link]').forEach(a=>a.textContent=label());document.querySelectorAll('[data-radar-link]').forEach(a=>a.textContent=radarLabel());});})();


/* Discover preview: no API, no listing requests; independent of chat and navigation. */
(()=>{'use strict';
const words={fa:['کشف','در دست توسعه'],en:['Discover','In development'],ar:['اكتشف','قيد التطوير'],ka:['აღმოაჩინე','მუშავდება']};
const current=()=>Object.prototype.hasOwnProperty.call(words,document.documentElement.lang)?document.documentElement.lang:'fa';
const href=()=>'/explore.html?lang='+current();
const compass='<svg class="pelak-ui-icon" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6z"/></svg>';
function update(a){const lang=current(),title=words[lang].join(' · ');if(a.dataset.exploreLang!==lang){a.dataset.exploreLang=lang;a.href=href();a.querySelector('span').textContent=title;}}
function make(){const a=document.createElement('a');a.dataset.pelakExplorePreview='1';a.dataset.pelakUserText='1';a.innerHTML=compass+'<span></span>';update(a);return a;}
function sync(){
 const tools=document.querySelector('#pelakApprovedTools .pelak-tool-grid');
 const fallback=document.getElementById('pelak-discovery-links');
 const home=document.querySelector('[data-pelak-home-grid="six"]')?null:(tools||fallback);
 if(home){let a=home.querySelector('[data-pelak-explore-preview]');if(!a){a=make();a.style.cssText='grid-column:1/-1;display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;text-decoration:none;border:1px solid #dce3eb;border-radius:12px;padding:8px;color:#10233f;background:#f4f6f9';home.append(a)}update(a);if(tools&&fallback)fallback.querySelector('[data-pelak-explore-preview]')?.remove();}
 const menu=document.getElementById('pelakMenuItems');
 if(menu){let a=menu.querySelector('[data-pelak-explore-preview]');if(!a){a=make();a.style.cssText='display:flex;align-items:center;gap:8px;padding:12px 16px;color:inherit;text-decoration:none';const anchor=menu.querySelector('[data-discovery-link]')||menu.querySelector('[data-radar-link]');if(anchor){anchor.after(a);if(anchor.hasAttribute('data-pv-group-collapsed'))a.setAttribute('data-pv-group-collapsed','true');}else menu.append(a);}update(a);}
 const account=document.querySelector('#pelakPwaAccount .pwa-account-menu');if(account){let a=account.querySelector('[data-pelak-explore-preview]');if(!a){a=make();a.className='btn outline';a.style.cssText='display:flex;align-items:center;justify-content:center;gap:8px';account.append(a);}update(a);}
}
function init(){sync();requestAnimationFrame(sync);const wrap=document.querySelector('#pelakPwaAccount .wrap');if(wrap)new MutationObserver(sync).observe(wrap,{childList:true});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.addEventListener('load',sync,{once:true});window.addEventListener('pelak:language-changed',sync);window.addEventListener('pelak:pwa-route',sync);
})();
