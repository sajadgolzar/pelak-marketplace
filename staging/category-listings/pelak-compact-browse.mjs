const filterPaths=' .pelak-category-catalog-controls,.pelak-storefront-directory-filters,.pelak-paper-job-filters,.pelak-market-subgroups,.pelak-category-switch,.pelak-category-subtabs,.pelak-paper-subtabs'.trim();
const searchPaths='.pelak-all-search-input,.pelak-category-catalog-controls input[type="search"]:not([data-pelak-searchable-query]),.pelak-storefront-directory-filters input[type="search"]:not([data-pelak-searchable-query]),.pelak-paper-job-filters input[type="search"]:not([data-pelak-searchable-query])';
const icons={filter:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>'};
export function mountCompactCategory(root,{home=false}={}){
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
 const prior={placeholder:proxy.placeholder,label:proxy.getAttribute('aria-label'),value:proxy.value};
 const count=()=>{let n=0;for(const node of root.querySelectorAll(filterPaths.split(',').map(p=>p+' :is(input,select)').join(','))){if(node===currentSearch||node.disabled||node.hidden||node.type==='hidden'||node.hasAttribute('data-pelak-searchable-query'))continue; if(node.tagName==='SELECT'){if(node.value&&node.selectedIndex!==0)n++;}else if(node.value.trim())n++;}
  // A non-default public subgroup and intent are meaningful filter choices.
  for(const a of root.querySelectorAll('.pelak-market-subgroups [aria-pressed=true],.pelak-category-switch [aria-pressed=true],.pelak-category-subtabs [data-intent][aria-pressed=true],.pelak-paper-subtabs [aria-pressed=true]'))if(a!==a.parentElement?.querySelector('button'))n++;
  if(win.PelakLocation?.get()?.province)n++;return n;};
 function paint(){if(dead)return;const b=toggle.querySelector('[data-pelak-filter-count]'),n=count();if(b){b.hidden=!n;b.textContent=n.toLocaleString('fa-IR');}toggle.setAttribute('aria-label',n?'فیلترها، '+n+' فیلتر فعال':'فیلترها');toggle.setAttribute('aria-expanded',String(expanded));}
 function refresh(){
  if(dead)return;queued=false;
  if(!head.isConnected||head.parentNode!==root)root.prepend(head);
  if(!foot.isConnected||foot.parentNode!==root)root.append(foot);
  const fields=[...root.querySelectorAll(searchPaths)].filter(n=>!n.hidden&&!n.closest('[hidden]')&&n.getAttribute('aria-label')!=='شهر');
  const field=fields[0]||null;
  if(field!==currentSearch){currentSearch=field;if(field)proxy.value=field.value;else proxy.value='';}
  for(const n of fields)n.setAttribute('data-pelak-compact-source-search','');
  for(const n of root.querySelectorAll('.pelak-all-search-controls button'))n.setAttribute('data-pelak-compact-source-clear','');
  proxy.placeholder='جست‌وجو';proxy.setAttribute('aria-label',field?.getAttribute('aria-label')||'جست‌وجو در همین بخش');proxy.disabled=!field;toggle.disabled=false;
  if(registrationShortcut){const store=root.querySelector('.pelak-storefront-register');registrationShortcut.textContent=store?store.textContent:'＋ ثبت آگهی';registrationShortcut.classList.toggle('pelak-storefront-register-shortcut',!!store);if(store?.dataset.storefrontCategory)registrationShortcut.dataset.storefrontCategory=store.dataset.storefrontCategory;else delete registrationShortcut.dataset.storefrontCategory;if(store)store.setAttribute('data-pelak-register-proxied','');}
  root.classList.toggle('pelak-compact-expanded',expanded);paint();
 }
 function queue(){if(!queued){queued=true;queueMicrotask(refresh);}}
 function forward(e){if(!currentSearch||!currentSearch.isConnected)return;if(home){e.stopImmediatePropagation();if(e.type==='keydown'&&e.key==='Enter'||e.type==='click')e.preventDefault();}
  currentSearch.value=proxy.value;currentSearch.dispatchEvent(new Event('input',{bubbles:true}));paint();}
 function input(e){forward(e);}function key(e){if(e.key==='Enter')forward(e);}function click(e){forward(e);}
 function setOpen(v){expanded=v;root.classList.toggle('pelak-compact-expanded',v);paint();if(v)head.scrollIntoView({block:'nearest'});else toggle.focus({preventScroll:true});}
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
 observer.observe(root,{childList:true,subtree:true});locationSub=win.PelakLocation?.subscribe?.(paint);refresh();
 return ()=>{dead=true;observer?.disconnect();locationSub?.();toggle.removeEventListener('click',onToggle,true);proxy.removeEventListener('input',input,true);proxy.removeEventListener('keydown',key,true);submit?.removeEventListener('click',click,true);root.removeEventListener('input',paint);root.removeEventListener('change',paint);root.removeEventListener('click',queue);root.classList.remove('pelak-compact-category-root','pelak-compact-expanded');root.removeAttribute('data-pelak-compact-home');head.remove();foot.remove();if(toolbar){toolbar.hidden=true;}else{proxy.placeholder=prior.placeholder;if(prior.label)proxy.setAttribute('aria-label',prior.label);proxy.value=prior.value;proxy.disabled=false;const b=toggle.querySelector('[data-pelak-filter-count]');if(b)b.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','فیلترها');queueMicrotask(()=>win.pelakPaintCompactVehicleCount?.());}};
}
