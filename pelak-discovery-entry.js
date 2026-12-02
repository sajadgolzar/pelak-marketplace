(()=>{const label=()=>({fa:'قیمت روز و راهنمای خرید',en:'Prices and buying guides',ar:'الأسعار ودليل الشراء',ka:'ფასები და გზამკვლევები'})[document.documentElement.lang]||'قیمت روز و راهنمای خرید';
const radarLabel=()=>({fa:'رادار خودرو (آزمایشی)',en:'Car radar (beta)',ar:'رادار السيارات (تجريبي)',ka:'ავტომობილის რადარი (ბეტა)'})[document.documentElement.lang]||'رادار خودرو (آزمایشی)';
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
function init(){showSavedModel();addRadarLink();observePwaRadar();for(const selector of ['#pelakMenuItems','footer.foot .wrap']){const root=document.querySelector(selector);if(root&&!root.querySelector('[data-discovery-link]')){const a=document.createElement('a');a.href='/car-guide/';a.dataset.discoveryLink='1';a.textContent=label();a.style.cssText='display:block;padding:12px 16px;color:inherit;text-underline-offset:4px';root.append(a);}}
 const params=new URLSearchParams(location.search),q=(params.get('q')||'').trim();
 if(!q||q.length>80||params.has('listing')||params.has('pelakView')||params.has('showroom'))return;
 const $=id=>document.getElementById(id);
 let cancelled=false,applied=false,scrolled=false;
 function cancel(){cancelled=true;$('pelakLinkedSearch')?.remove();}
 document.addEventListener('input',e=>{if(e.isTrusted&&e.target?.matches?.('#pelakQuickQuery,.searchbox input,.searchbox select'))cancel();},true);
 document.addEventListener('change',e=>{if(e.isTrusted&&e.target?.matches?.('.searchbox input,.searchbox select'))cancel();},true);
 document.addEventListener('click',e=>{if(e.isTrusted&&e.target?.closest?.('[data-pelak-view],[data-target],.pelak-header-account,#pelakQuickSubmit,#searchBtn,[data-pelak-close],.pwa-bottom-nav button'))cancel();},true);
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
  applied=true;
  if(!scrolled){scrolled=true;$('cars')?.scrollIntoView({behavior:'smooth',block:'start'});}
 }
 // Reapply once after the initial auth/filter reset and first public load.
 window.addEventListener('pelak:public-loaded',()=>setTimeout(apply,0),{once:true});
 if(document.readyState==='complete')setTimeout(apply,0);else window.addEventListener('load',()=>setTimeout(apply,0),{once:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();window.addEventListener('pelak:language-changed',()=>{document.querySelectorAll('[data-discovery-link]').forEach(a=>a.textContent=label());document.querySelectorAll('[data-radar-link]').forEach(a=>a.textContent=radarLabel());});})();
