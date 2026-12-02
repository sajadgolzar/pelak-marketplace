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
 const params=new URLSearchParams(location.search),q=params.get('q');if(!q||q.length>80||params.has('listing'))return;
 let edited=false;document.addEventListener('input',e=>{if(e.isTrusted&&e.target?.matches?.('#pelakQuickQuery,.searchbox input,.searchbox select'))edited=true;});
 function apply(){if(edited)return;const input=document.getElementById('pelakQuickQuery');if(input){window.pelakNavigate?.('listings');input.value=q;input.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('pelakQuickSubmit')?.click();}}
 // The classic site clears default filters after DOMContentLoaded and reloads the brand list.
 // Apply after that reset, and once after the first data load without overwriting user edits.
 window.addEventListener('pelak:public-loaded',()=>setTimeout(apply,0),{once:true});
 if(document.readyState==='complete')setTimeout(apply,0);else window.addEventListener('load',()=>setTimeout(apply,0),{once:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();window.addEventListener('pelak:language-changed',()=>{document.querySelectorAll('[data-discovery-link]').forEach(a=>a.textContent=label());document.querySelectorAll('[data-radar-link]').forEach(a=>a.textContent=radarLabel());});})();
