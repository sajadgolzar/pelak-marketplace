import {allBrowseFilterController} from './pelak-all-browse-filter.mjs';
import {categoryShellDescriptors} from './pelak-category-shell.mjs';
const filterPaths=' .pelak-category-catalog-controls,.pelak-storefront-directory-filters,.pelak-paper-job-filters,.pelak-market-subgroups,.pelak-category-switch,.pelak-category-subtabs,.pelak-paper-subtabs'.trim();
const searchPaths='.pelak-all-search-input,.pelak-category-catalog-controls input[type="search"]:not([data-pelak-searchable-query]),.pelak-storefront-directory-filters input[type="search"]:not([data-pelak-searchable-query]),.pelak-paper-job-filters input[type="search"]:not([data-pelak-searchable-query])';
const allDrafts=new WeakMap();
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
 let allDialog=null,dedicatedDialog=null,dedicatedBody=null,dedicatedArea=null;const moved=new Map();toggle.setAttribute('aria-haspopup','dialog');
 const locationTrigger=()=>doc.querySelector('#pelakLocationBar .pelak-location-trigger');
 const areaLabel=()=>{const l=win.PelakLocation?.get()??{};return [l.province,l.city,l.neighborhood,l.radiusKm?'شعاع '+l.radiusKm+' کیلومتر':''].filter(Boolean).join('، ')||'همهٔ مناطق';};
 function closeAll(){if(!allDialog)return;const d=allDialog;allDialog=null;expanded=false;if(d.open)d.close();d.remove();paint();if(!dead&&toggle.isConnected)toggle.focus({preventScroll:true});}
 function openAll(){
  if(allDialog||dead)return;
  const dialog=make('dialog'),heading=make('div'),h=make('h2','فیلتر آگهی‌ها'),close=make('button','بستن');
  dialog.id='pelakAllFilterDialog';dialog.className='pelak-vehicle-filter-sheet pelak-all-filter-sheet';dialog.setAttribute('aria-labelledby','pelakAllFilterTitle');
  heading.className='pelak-filter-sheet-head';h.id='pelakAllFilterTitle';close.type='button';heading.append(h,close);
  const category=make('select'),categoryLabel=make('label','دستهٔ آگهی'),sub=make('select'),subLabel=make('label','زیرمجموعه'),area=make('button'),areaHeading=make('span','محدودهٔ مکانی');
  category.id='pelakAllFilterCategory';categoryLabel.htmlFor=category.id;sub.id='pelakAllFilterSubcategory';subLabel.htmlFor=sub.id;area.type='button';area.className='pelak-all-filter-area';area.setAttribute('aria-haspopup','dialog');area.textContent=areaLabel();area.setAttribute('aria-label','محدودهٔ مکانی: '+area.textContent);area.disabled=!locationTrigger();
  const controller=allBrowseFilterController(root);if(!controller)return;
  const choices=controller.get().groups;
  for(const g of choices){const opt=make('option',g.label);opt.value=g.id;category.append(opt);}
  const existing=allDrafts.get(root)||controller.get().state;allDrafts.delete(root);category.value=existing.group;
  const photo=make('input'),photoLabel=make('label','فقط آگهی‌های عکس‌دار'),days=make('select'),daysLabel=make('label','زمان انتشار آگهی');
  photo.type='checkbox';photo.id='pelakAllFilterPhoto';photoLabel.htmlFor=photo.id;photo.checked=existing.photoOnly===true;photoLabel.className='pelak-all-filter-checkbox';photoLabel.prepend(photo);
  days.id='pelakAllFilterTime';daysLabel.htmlFor=days.id;
  for(const [v,t] of [['0','همهٔ زمان‌ها'],['1','۲۴ ساعت گذشته'],['7','۷ روز گذشته'],['30','۳۰ روز گذشته']]){const option=make('option',t);option.value=v;days.append(option);}days.value=String(existing.days||0);
  const deal=make('select'),dealLabel=make('label','نوع معامله');
  deal.id='pelakAllFilterDeal';dealLabel.htmlFor=deal.id;for(const [v,t] of [['','همهٔ معاملات'],['sale','فروش'],['buy','درخواست خرید'],['rent','رهن و اجاره']]){const opt=make('option',t);opt.value=v;deal.append(opt);}deal.value=existing.propertyDeal||'';
  const priceBox=make('div'),priceTitle=make('label','بازهٔ قیمت (تومان)'),min=make('input'),max=make('input'),priceNote=make('p','قیمت آگهی‌های خودرو با واحد تومان مقایسه می‌شود؛ نرخ ارز تبدیل نمی‌شود.');
  priceBox.className='pelak-all-filter-price';min.inputMode=max.inputMode='numeric';min.placeholder='از';max.placeholder='تا';min.setAttribute('aria-label','حداقل قیمت (تومان)');max.setAttribute('aria-label','حداکثر قیمت (تومان)');min.maxLength=max.maxLength=28;min.value=existing.min||'';max.value=existing.max||'';priceBox.append(priceTitle,min,max,priceNote);
  const status=make('p');status.className='pelak-all-filter-error';status.setAttribute('role','alert');status.hidden=true;
  function draft(){return {group:category.value,leaf:sub.value,photoOnly:photo.checked,days:Number(days.value),propertyDeal:deal.value,min:min.value,max:max.value};}
  function context(resetLeaf=false){const g=choices.find(x=>x.id===category.value)||choices[0],old=resetLeaf?'':sub.value;
   sub.replaceChildren();const general=make('option','همهٔ '+g.label);general.value='';sub.append(general);
   for(const item of g.children){const opt=make('option',item.label);opt.value=item.id;sub.append(opt);}if([...sub.options].some(o=>o.value===old))sub.value=old;
   sub.hidden=subLabel.hidden=!g.children.length;deal.hidden=dealLabel.hidden=g.id!=='property';if(deal.hidden)deal.value='';
   const allowed=controller.normalize({...draft(),min:'',max:''}).priceAllowed;priceBox.hidden=!allowed;if(!allowed){min.value=max.value='';}status.hidden=true;
  }
  context();sub.value=existing.leaf||'';context();
  const controls=make('div');controls.className='pelak-all-filter-fields';controls.append(categoryLabel,category,subLabel,sub,areaHeading,area,dealLabel,deal,priceBox,photoLabel,daysLabel,days,status);
  category.onchange=()=>{deal.value='';context(true);};sub.onchange=()=>context();deal.onchange=()=>context();
  const actions=make('div'),resetAll=make('button','پاک کردن همه'),show=make('button','نمایش آگهی‌ها');actions.className='pelak-filter-sheet-actions';resetAll.type=show.type='button';resetAll.dataset.pelakClearAll='';show.dataset.pelakApply='';actions.append(resetAll,show);
  dialog.append(heading,controls,actions);doc.body.append(dialog);allDialog=dialog;expanded=true;paint();
  close.onclick=()=>{allDrafts.delete(root);closeAll();};dialog.addEventListener('cancel',e=>{e.preventDefault();allDrafts.delete(root);closeAll();});
  dialog.addEventListener('close',()=>{if(allDialog===dialog)closeAll();},{once:true});
  area.onclick=()=>{const trigger=locationTrigger();allDrafts.set(root,draft());closeAll();trigger?.click();};
  resetAll.onclick=()=>{allDrafts.delete(root);category.value='all';photo.checked=false;days.value='0';deal.value='';min.value=max.value='';context(true);controller.apply({});reset();if(dead){queueMicrotask(()=>{if(toggle.isConnected&&toggle.getClientRects().length)toggle.click();});}else{area.textContent=areaLabel();area.setAttribute('aria-label','محدودهٔ مکانی: '+area.textContent);paint();}};
  show.onclick=()=>{
   let result;try{result=controller.normalize(draft());}catch(e){status.textContent=e.message;status.hidden=false;return;}
   const state=result.state,term=currentSearch?.value??proxy.value,plain=!state.leaf&&!state.photoOnly&&!state.days&&!state.min&&!state.max&&!state.propertyDeal;
   allDrafts.delete(root);closeAll();
   // Keep the established broad route shortcut; precise choices actually
   // filter the same chronological feed without another screen or a second tap.
   if(plain&&state.group!=='all'&&Object.hasOwn(allTabDestinations,state.group)){const key=state.group,target=home?doc.querySelector('#pelakRealCategoryTabs [data-category="'+key+'"]'):[...doc.querySelectorAll('body>.tabs a')].find(node=>node.getAttribute('href')===allTabDestinations[key]);if(target?.isConnected){if(home&&onChooseAllCategory)onChooseAllCategory(key,term);else target.click();return;}}
   controller.apply(state);paint();
  };
  dialog.showModal();
 }

 const count=()=>{let n=0;const all=allBrowseFilterController(root)?.get()?.state;if(all){if(all.group!=='all')n++;if(all.photoOnly)n++;if(all.days)n++;if(all.min||all.max)n++;if(all.propertyDeal)n++;}for(const node of root.querySelectorAll(filterPaths.split(',').map(p=>p+' :is(input,select)').join(','))){if(node===currentSearch||node.disabled||node.hidden||node.type==='hidden'||node.hasAttribute('data-pelak-searchable-query'))continue; if(node.tagName==='SELECT'){if(node.value&&node.selectedIndex!==0)n++;}else if(node.value.trim())n++;}
  // A non-default public subgroup and intent are meaningful filter choices.
  for(const a of root.querySelectorAll('.pelak-market-subgroups [aria-pressed=true],.pelak-category-switch [aria-pressed=true],.pelak-category-subtabs [data-intent][aria-pressed=true],.pelak-paper-subtabs [aria-pressed=true]'))if(a!==a.parentElement?.querySelector('button'))n++;
  if(win.PelakLocation?.get()?.province)n++;return n;};
 function paint(){if(dead)return;const b=toggle.querySelector('[data-pelak-filter-count]'),n=count();if(b){b.hidden=!n;b.textContent=n.toLocaleString('fa-IR');}toggle.setAttribute('aria-label',n?'فیلترها، '+n+' فیلتر فعال':'فیلترها');toggle.setAttribute('aria-expanded',String(expanded||!!doc.querySelector('#pelakAllFilterDialog[data-pelak-initial-all-filter][open]')));}
 function restoreDedicated(){
  for(const [node,{anchor,wrapper}] of moved){if(anchor.isConnected)anchor.replaceWith(node);else node.remove();wrapper?.remove();}
  moved.clear();
 }
 function syncDedicated(){
  if(!dedicatedDialog)return;
  // Preserve the real native controls and all existing handlers. A subgroup
  // switch can replace its pane while the dialog is open: orphaned controls
  // are discarded instead of restoring stale filters into the new pane.
  for(const [node,{anchor,wrapper}] of moved)if(!anchor.isConnected){node.remove();wrapper?.remove();moved.delete(node);}
  const nodes=[...root.querySelectorAll(filterPaths)].filter(n=>!n.closest('[hidden]')&&!n.closest('dialog')&&!n.parentElement.closest(filterPaths));
  for(const node of nodes){
   const anchor=doc.createComment('pelak-filter-control');node.before(anchor);
   let wrapper=null;
   const buttons=[...node.querySelectorAll(':scope > button[aria-pressed]')];
   if(buttons.length>1 && buttons.length===node.children.length){
    wrapper=make('label');wrapper.className='pelak-dedicated-group';
    const caption=make('span',node.getAttribute('aria-label')|| (node.classList.contains('pelak-category-subtabs')?'نوع آگهی':'دسته‌بندی'));
    const select=make('select');for(const [i,button] of buttons.entries()){const opt=make('option',button.textContent.trim());opt.value=String(i);select.append(opt);}
    select.value=String(Math.max(0,buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true')));select.onchange=()=>{buttons[Number(select.value)]?.click();queue();};
    wrapper.append(caption,select,node);node.dataset.pelakDedicatedProxy='';dedicatedBody.append(wrapper);
   }else dedicatedBody.append(node);
   moved.set(node,{anchor,wrapper});
  }
  const ordered=[...moved.entries()].sort((a,b)=>a[1].anchor.compareDocumentPosition(b[1].anchor)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1).map(([n,v])=>v.wrapper||n);
  if(ordered.some((n,i)=>dedicatedBody.children[i]!==n))for(const n of ordered)dedicatedBody.append(n);
  for(const [node,{wrapper}] of moved)if(wrapper){wrapper.hidden=node.hidden;const buttons=[...node.querySelectorAll(':scope > button[aria-pressed]')],select=wrapper.querySelector('select');select.value=String(Math.max(0,buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true')));}
 }
 function closeDedicated(){
  if(!dedicatedDialog)return;const d=dedicatedDialog;dedicatedDialog=null;expanded=false;
  for(const node of moved.keys())delete node.dataset.pelakDedicatedProxy;
  restoreDedicated();if(d.open)d.close();d.remove();dedicatedBody=dedicatedArea=null;paint();if(!dead&&toggle.isConnected)toggle.focus({preventScroll:true});
 }
 function openDedicated(){
  if(dedicatedDialog||dead)return;
  const d=make('dialog'),heading=make('div'),h=make('h2','فیلتر آگهی‌ها'),close=make('button','بستن'),areaFields=make('div'),areaHeading=make('span','محدودهٔ مکانی');
  d.id='pelakDedicatedFilterDialog';d.className='pelak-vehicle-filter-sheet pelak-all-filter-sheet pelak-dedicated-filter-sheet';d.setAttribute('aria-labelledby','pelakDedicatedFilterTitle');
  heading.className='pelak-filter-sheet-head';h.id='pelakDedicatedFilterTitle';close.type='button';close.onclick=closeDedicated;heading.append(h,close);
  areaFields.className='pelak-all-filter-fields';dedicatedArea=make('button',areaLabel());dedicatedArea.type='button';dedicatedArea.className='pelak-all-filter-area';dedicatedArea.disabled=!locationTrigger();dedicatedArea.onclick=()=>{closeDedicated();locationTrigger()?.click();};areaFields.append(areaHeading,dedicatedArea);
  dedicatedBody=make('div');dedicatedBody.className='pelak-dedicated-filter-fields';
  const actions=make('div'),resetButton=make('button','پاک کردن همه'),show=make('button','نمایش آگهی‌ها');actions.className='pelak-filter-sheet-actions';resetButton.type=show.type='button';resetButton.dataset.pelakClearAll='';show.dataset.pelakApply='';resetButton.onclick=()=>{reset();queue();};show.onclick=closeDedicated;actions.append(resetButton,show);
  d.append(heading,areaFields,dedicatedBody,actions);root.append(d);dedicatedDialog=d;expanded=true;syncDedicated();paint();d.addEventListener('cancel',e=>{e.preventDefault();closeDedicated();});d.addEventListener('close',()=>{if(dedicatedDialog===d)closeDedicated();});d.showModal();
 }
 function refresh(){
  if(dead)return;queued=false;
  if(dedicatedDialog){syncDedicated();dedicatedArea.textContent=areaLabel();}
  const fields=[...root.querySelectorAll(searchPaths)].filter(n=>!n.hidden&&!n.closest('[hidden]')&&n.getAttribute('aria-label')!=='شهر');
  const field=fields[0]||null;
  if(field!==currentSearch){currentSearch=field;if(field)proxy.value=field.value;else proxy.value='';}
  for(const n of fields)n.setAttribute('data-pelak-compact-source-search','');
  for(const n of root.querySelectorAll('.pelak-all-search-controls button'))n.setAttribute('data-pelak-compact-source-clear','');
  proxy.placeholder='جست‌وجو';proxy.setAttribute('aria-label',field?.getAttribute('aria-label')||'جست‌وجو در همین بخش');proxy.disabled=!field;toggle.disabled=false;
  if(registrationShortcut){const store=root.querySelector('.pelak-storefront-register');registrationShortcut.textContent=store?store.textContent:'＋ ثبت آگهی';registrationShortcut.classList.toggle('pelak-storefront-register-shortcut',!!store);if(store?.dataset.storefrontCategory)registrationShortcut.dataset.storefrontCategory=store.dataset.storefrontCategory;else delete registrationShortcut.dataset.storefrontCategory;if(store)store.setAttribute('data-pelak-register-proxied','');}
  paint();
 }
 function queue(){if(!queued){queued=true;queueMicrotask(refresh);}}
 function forward(e){if(!currentSearch||!currentSearch.isConnected)return;if(home){e.stopImmediatePropagation();if(e.type==='keydown'&&e.key==='Enter'||e.type==='click')e.preventDefault();}
  currentSearch.value=proxy.value;currentSearch.dispatchEvent(new Event('input',{bubbles:true}));paint();}
 function input(e){forward(e);}function key(e){if(e.key==='Enter')forward(e);}function click(e){forward(e);}
 function setOpen(v){if(unifiedAll){if(v)openAll();else closeAll();return;}if(v)openDedicated();else closeDedicated();}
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
 return ()=>{closeAll();closeDedicated();dead=true;observer?.disconnect();locationSub?.();toggle.removeEventListener('click',onToggle,true);proxy.removeEventListener('input',input,true);proxy.removeEventListener('keydown',key,true);submit?.removeEventListener('click',click,true);root.removeEventListener('input',paint);root.removeEventListener('change',paint);root.removeEventListener('click',queue);root.classList.remove('pelak-compact-category-root','pelak-compact-expanded');root.removeAttribute('data-pelak-compact-home');head.remove();foot.remove();if(prior.haspopup===null)toggle.removeAttribute('aria-haspopup');else toggle.setAttribute('aria-haspopup',prior.haspopup);if(toolbar){toolbar.hidden=true;}else{proxy.placeholder=prior.placeholder;if(prior.label)proxy.setAttribute('aria-label',prior.label);proxy.value=prior.value;proxy.disabled=false;const b=toggle.querySelector('[data-pelak-filter-count]');if(b)b.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','فیلترها');queueMicrotask(()=>win.pelakPaintCompactVehicleCount?.());}};
}
