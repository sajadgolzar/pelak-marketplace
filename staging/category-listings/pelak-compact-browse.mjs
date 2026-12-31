import {categoryShellDescriptors} from './pelak-category-shell.mjs';
const filterPaths=' .pelak-category-catalog-controls,.pelak-storefront-directory-filters,.pelak-paper-job-filters,.pelak-market-subgroups,.pelak-category-switch,.pelak-category-subtabs,.pelak-paper-subtabs'.trim();
const searchPaths='.pelak-all-search-input,.pelak-category-catalog-controls input[type="search"]:not([data-pelak-searchable-query]),.pelak-storefront-directory-filters input[type="search"]:not([data-pelak-searchable-query]),.pelak-paper-job-filters input[type="search"]:not([data-pelak-searchable-query])';
const allTabDestinations=Object.fromEntries(Object.entries(categoryShellDescriptors).filter(([key])=>key!=='payments').map(([key,descriptor])=>[key,descriptor[2]]));
export function mountCompactCategory(root,{home=false,onChooseAllCategory}={}){
 const doc=root.ownerDocument,win=doc.defaultView;if(home&&!doc.getElementById('pelakSharedSearchToolbar')||!home&&!doc.getElementById('pelakStandaloneToolbar'))return ()=>{};const make=(tag,txt)=>{const a=doc.createElement(tag);if(txt!==undefined)a.textContent=txt;return a;};
 root.classList.add('pelak-compact-category-root');if(home)root.setAttribute('data-pelak-compact-home','');
 let currentSearch=null,expanded=false,dead=false,queued=false,observer=null,locationSub=null,toolbar=null,oldLocationParent=null,oldLocationNext=null,registrationShortcut=null;
 const head=make('div'),foot=make('div'),title=make('h3','فیلترها و دسته‌بندی'),clear=make('button','پاک کردن همه فیلترها'),apply=make('button','نمایش آگهی‌ها');head.className='pelak-compact-panel-head';foot.className='pelak-compact-panel-foot';clear.type=apply.type='button';head.append(title,clear);foot.append(apply);
 let toggle=home?doc.getElementById('pelakCompactFilterToggle'):null,proxy=home?doc.getElementById('pelakQuickQuery'):null,submit=home?doc.getElementById('pelakQuickSubmit'):null;
 if(!home){
  toolbar=doc.getElementById('pelakStandaloneToolbar');toolbar.hidden=false;
  proxy=toolbar.querySelector('input[type=search]');toggle=toolbar.querySelector('.pelak-compact-filter-toggle');submit=toolbar.querySelector('[data-pelak-compact-submit]');
  const reg=registrationShortcut=toolbar.querySelector('[data-pelak-standalone-register]');if(reg)reg.onclick=()=>{const candidate=root.querySelector('[data-category-register],.pelak-storefront-register,[data-pelak-public-register]');if(candidate)candidate.click();else win.location.assign('/?pelakCategoryNav=register');};
 }
 if(!toggle||!proxy)return ()=>{};
 const prior={placeholder:proxy.placeholder,label:proxy.getAttribute('aria-label'),value:proxy.value,haspopup:toggle.getAttribute('aria-haspopup')};
 // The unified All feed only has its already-proxied search field. Never open
 // an empty filter panel around the entire infinitely scrolling results list.
 const unifiedAll=Boolean(root.querySelector('.pelak-all-search-controls')&&!root.querySelector('[data-pelak-vehicle-type]'));
 let allDialog=null;if(unifiedAll)toggle.setAttribute('aria-haspopup','dialog');
 const locationTrigger=()=>doc.querySelector('#pelakLocationBar .pelak-location-trigger');
 const areaLabel=()=>{const l=win.PelakLocation?.get()??{};return [l.province,l.city,l.neighborhood,l.radiusKm?'شعاع '+l.radiusKm+' کیلومتر':''].filter(Boolean).join('، ')||'همهٔ مناطق';};
 function closeAll(){if(!allDialog)return;const d=allDialog;allDialog=null;expanded=false;if(d.open)d.close();d.remove();paint();if(!dead&&toggle.isConnected)toggle.focus({preventScroll:true});}
 function openAll(){
  if(allDialog||dead)return;
  const dialog=make('dialog'),heading=make('div'),h=make('h2','فیلتر آگهی‌ها'),close=make('button','بستن');
  dialog.id='pelakAllFilterDialog';dialog.className='pelak-vehicle-filter-sheet pelak-all-filter-sheet';dialog.setAttribute('aria-labelledby','pelakAllFilterTitle');
  heading.className='pelak-filter-sheet-head';h.id='pelakAllFilterTitle';close.type='button';heading.append(h,close);
  const category=make('select'),categoryLabel=make('label','دستهٔ آگهی'),area=make('button'),areaHeading=make('span','محدودهٔ مکانی');category.id='pelakAllFilterCategory';categoryLabel.htmlFor=category.id;
  area.type='button';area.className='pelak-all-filter-area';area.setAttribute('aria-haspopup','dialog');area.textContent=areaLabel();area.setAttribute('aria-label','محدودهٔ مکانی: '+area.textContent);area.disabled=!locationTrigger();
  // Use only existing, visibly available category destinations. Payment is
  // not a kind of ad. No new query, duplicate taxonomy, or unsupported sort.
  const nodes=home?[...doc.querySelectorAll('#pelakRealCategoryTabs [data-category]')]:[...doc.querySelectorAll('body>.tabs a')];const choices=new Map();
  for(const node of nodes){const key=home?node.dataset.category:Object.keys(allTabDestinations).find(k=>allTabDestinations[k]===node.getAttribute('href'));if(!Object.hasOwn(allTabDestinations,key))continue;choices.set(key,node);}
  for(const [key,node] of choices){const option=make('option',key==='all'?'همهٔ آگهی‌ها':node.textContent.trim());option.value=key;category.append(option);}
  if(!choices.has('all')){const option=make('option','همهٔ آگهی‌ها');option.value='all';category.prepend(option);}category.value='all';category.disabled=category.options.length<2;
  const controls=make('div'),note=make('p','برای فیلترهای تخصصی، دستهٔ آگهی مورد نظر را انتخاب کنید.');controls.className='pelak-all-filter-fields';controls.append(categoryLabel,category,areaHeading,area,note);
  const actions=make('div'),resetAll=make('button','پاک کردن همه'),show=make('button','نمایش آگهی‌ها');actions.className='pelak-filter-sheet-actions';resetAll.type=show.type='button';resetAll.dataset.pelakClearAll='';show.dataset.pelakApply='';actions.append(resetAll,show);
  dialog.append(heading,controls,actions);doc.body.append(dialog);allDialog=dialog;expanded=true;paint();
  close.onclick=()=>closeAll();dialog.addEventListener('cancel',e=>{e.preventDefault();closeAll();});
  dialog.addEventListener('close',()=>{if(allDialog===dialog)closeAll();},{once:true});
  area.onclick=()=>{const trigger=locationTrigger();closeAll();trigger?.click();};
  resetAll.onclick=()=>{category.value='all';reset();if(dead){queueMicrotask(()=>{if(toggle.isConnected&&toggle.getClientRects().length)toggle.click();});}else{area.textContent=areaLabel();area.setAttribute('aria-label','محدودهٔ مکانی: '+area.textContent);paint();}};
  show.onclick=()=>{const selected=category.value,target=choices.get(selected),term=currentSearch?.value??proxy.value;closeAll();if(selected!=='all'&&target?.isConnected){if(home&&onChooseAllCategory)onChooseAllCategory(selected,term);else target.click();}};
  dialog.showModal();
 }

 const count=()=>{let n=0;for(const node of root.querySelectorAll(filterPaths.split(',').map(p=>p+' :is(input,select)').join(','))){if(node===currentSearch||node.disabled||node.hidden||node.type==='hidden'||node.hasAttribute('data-pelak-searchable-query'))continue; if(node.tagName==='SELECT'){if(node.value&&node.selectedIndex!==0)n++;}else if(node.value.trim())n++;}
  // A non-default public subgroup and intent are meaningful filter choices.
  for(const a of root.querySelectorAll('.pelak-market-subgroups [aria-pressed=true],.pelak-category-switch [aria-pressed=true],.pelak-category-subtabs [data-intent][aria-pressed=true],.pelak-paper-subtabs [aria-pressed=true]'))if(a!==a.parentElement?.querySelector('button'))n++;
  if(win.PelakLocation?.get()?.province)n++;return n;};
 function paint(){if(dead)return;const b=toggle.querySelector('[data-pelak-filter-count]'),n=count();if(b){b.hidden=!n;b.textContent=n.toLocaleString('fa-IR');}toggle.setAttribute('aria-label',n?'فیلترها، '+n+' فیلتر فعال':'فیلترها');toggle.setAttribute('aria-expanded',String(expanded));}
 function refresh(){
  if(dead)return;queued=false;
  if(!unifiedAll){
   if(!head.isConnected||head.parentNode!==root)root.prepend(head);
   // These controls can be rebuilt in place by an existing subgroup switch.
   // Put Apply directly after the last visible filter block, never after cards.
   const last=[...root.querySelectorAll(filterPaths)].filter(n=>!n.closest('[hidden]')).at(-1);
   if(last){if(last.nextElementSibling!==foot)last.after(foot);}else if(head.nextElementSibling!==foot)head.after(foot);
  }
  const fields=[...root.querySelectorAll(searchPaths)].filter(n=>!n.hidden&&!n.closest('[hidden]')&&n.getAttribute('aria-label')!=='شهر');
  const field=fields[0]||null;
  if(field!==currentSearch){currentSearch=field;if(field)proxy.value=field.value;else proxy.value='';}
  for(const n of fields)n.setAttribute('data-pelak-compact-source-search','');
  for(const n of root.querySelectorAll('.pelak-all-search-controls button'))n.setAttribute('data-pelak-compact-source-clear','');
  proxy.placeholder='جست‌وجو';proxy.setAttribute('aria-label',field?.getAttribute('aria-label')||'جست‌وجو در همین بخش');proxy.disabled=!field;toggle.disabled=false;
  if(registrationShortcut){const store=root.querySelector('.pelak-storefront-register');registrationShortcut.textContent=store?store.textContent:'＋ ثبت آگهی';registrationShortcut.classList.toggle('pelak-storefront-register-shortcut',!!store);if(store?.dataset.storefrontCategory)registrationShortcut.dataset.storefrontCategory=store.dataset.storefrontCategory;else delete registrationShortcut.dataset.storefrontCategory;if(store)store.setAttribute('data-pelak-register-proxied','');}
  root.classList.toggle('pelak-compact-expanded',expanded&&!unifiedAll);paint();
 }
 function queue(){if(!queued){queued=true;queueMicrotask(refresh);}}
 function forward(e){if(!currentSearch||!currentSearch.isConnected)return;if(home){e.stopImmediatePropagation();if(e.type==='keydown'&&e.key==='Enter'||e.type==='click')e.preventDefault();}
  currentSearch.value=proxy.value;currentSearch.dispatchEvent(new Event('input',{bubbles:true}));paint();}
 function input(e){forward(e);}function key(e){if(e.key==='Enter')forward(e);}function click(e){forward(e);}
 function setOpen(v){if(unifiedAll){if(v)openAll();else closeAll();return;}expanded=v;root.classList.toggle('pelak-compact-expanded',v);paint();if(v)head.scrollIntoView({block:'nearest'});else toggle.focus({preventScroll:true});}
 function reset(){
  // Retain original event handlers; reset native controls and apply once.
  const fields=[...root.querySelectorAll(filterPaths.split(',').map(p=>p+' :is(input,select)').join(','))].filter(n=>!n.disabled&&n.type!=='hidden'&&!n.hasAttribute('data-pelak-searchable-query'));
  for(const n of fields){if(n.hasAttribute('data-pelak-vehicle-type'))continue;if(n.tagName==='SELECT'){n.selectedIndex=0;n.dispatchEvent(new Event('pelak:searchable-sync'));}else n.value='';}
  proxy.value='';if(currentSearch){currentSearch.value='';currentSearch.dispatchEvent(new Event('input',{bubbles:true}));}
  else fields.find(n=>n.tagName==='SELECT')?.dispatchEvent(new Event('change',{bubbles:true}));
  // Reset initial subcategory and intent with the genuine existing controls.
  const first=root.querySelector('.pelak-market-subgroups button,.pelak-category-switch button');if(first&&first.getAttribute('aria-pressed')!=='true')first.click();
  const intent=root.querySelector('.pelak-category-subtabs [data-intent]');if(intent&&intent.getAttribute('aria-pressed')!=='true')intent.click();
  if(win.PelakLocation?.get()?.province)win.PelakLocation.set({});
  queue();
 }
 clear.onclick=reset;apply.onclick=()=>setOpen(false);
 const onToggle=e=>{e.preventDefault();e.stopImmediatePropagation();setOpen(!expanded);};
 toggle.addEventListener('click',onToggle,true);proxy.addEventListener('input',input,true);proxy.addEventListener('keydown',key,true);submit?.addEventListener('click',click,true);
 root.addEventListener('input',paint);root.addEventListener('change',paint);root.addEventListener('click',queue);
 observer=new MutationObserver(records=>{if(records.some(r=>r.type==='childList'&&[...r.addedNodes].some(n=>n.nodeType===1&&n!==head&&n!==foot&&(n.matches?.(filterPaths+', '+searchPaths)||n.querySelector?.(filterPaths+', '+searchPaths)))))queue();});
 observer.observe(root,{childList:true,subtree:true});locationSub=win.PelakLocation?.subscribe?.(paint);refresh();if(home&&typeof win.pelakResumePendingFilter==='function')queueMicrotask(()=>{if(!dead)win.pelakResumePendingFilter?.();});
 return ()=>{closeAll();dead=true;observer?.disconnect();locationSub?.();toggle.removeEventListener('click',onToggle,true);proxy.removeEventListener('input',input,true);proxy.removeEventListener('keydown',key,true);submit?.removeEventListener('click',click,true);root.removeEventListener('input',paint);root.removeEventListener('change',paint);root.removeEventListener('click',queue);root.classList.remove('pelak-compact-category-root','pelak-compact-expanded');root.removeAttribute('data-pelak-compact-home');head.remove();foot.remove();if(prior.haspopup===null)toggle.removeAttribute('aria-haspopup');else toggle.setAttribute('aria-haspopup',prior.haspopup);if(toolbar){toolbar.hidden=true;}else{proxy.placeholder=prior.placeholder;if(prior.label)proxy.setAttribute('aria-label',prior.label);proxy.value=prior.value;proxy.disabled=false;const b=toggle.querySelector('[data-pelak-filter-count]');if(b)b.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','فیلترها');queueMicrotask(()=>win.pelakPaintCompactVehicleCount?.());}};
}
