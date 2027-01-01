import {normalizeAllBrowseFilter,applyAllBrowseRowFilters,registerAllBrowseFilter} from './pelak-all-browse-filter.mjs';
import {createVehicleTypeFilter} from './pelak-vehicle-browse.mjs';
import {storefrontPublicCategory} from './pelak-storefront-routing.mjs';
import {geographicMatch,annotateGeography,withPublicPointFields} from '../../pelak-geography-core.mjs';
import {createCategoryCard,openCategoryDetail,closeCategoryDetail} from './pelak-category-card.mjs';
import {findTrades} from './pelak-trade-taxonomy.mjs';
import {bindNearEnd} from './pelak-near-end.mjs';
import {enrichStorefrontAvatars} from './pelak-storefront-avatar.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const terms=s=>String(s??'').normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100);
const allowed=new Set(['motor','parts','property','car_wanted','services','newspaper','other','jobs','lost_items','lost_documents','roommates']);
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,fn)=>{const b=el('button',label);b.type='button';if(fn)b.onclick=fn;return b;};
const size={car:12,catalog:24,shops:12};
const adSources=['car','catalog'];
export function parseSharedFocus(value) {
 const match=/^(car|ad|shop):([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(String(value??''));
 return match?{kind:match[1].toLowerCase(),id:match[2].toLowerCase()}:null;
}
const carColumns=()=>globalThis.pelakPublicFetchColumns||'id,user_id,title,make,model,trim,year,mileage_km,price,price_negotiable,currency,country,city,description,vehicle_status,listing_status,created_at,published_at,image_paths,expires_at,engine_cc,engine_power_hp,body_condition,technical_condition,comprehensive_insurance,third_party_insurance,seller_phone,seller_whatsapp,seller_contact_consent';
export async function fetchSharedFocus(db,focus,capabilities={}) {
 if(!focus||!uuid.test(focus.id)||!['car','ad','shop'].includes(focus.kind))return null;
 const enabled=new Set(capabilities.public??[]),now=Date.now();
 let q;
 if(focus.kind==='car')q=db.from('listings').select(carColumns()).eq('listing_status','published').or('expires_at.is.null,expires_at.gt.'+new Date(now).toISOString());
 else if(focus.kind==='ad')q=db.from('pelak_category_public_listings').select('id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,published_at,expires_at,storefront_id').or('expires_at.is.null,expires_at.gt.'+new Date(now).toISOString());
 else q=db.from('pelak_public_category_storefronts').select('id,category,name,city,neighborhood,description,contact_phone,published_at,trade_key');
 const result=await q.eq('id',focus.id).maybeSingle();
 if(result?.error)throw result.error;
 const row=result?.data;if(!row||String(row.id).toLowerCase()!==focus.id)return null;
 if(focus.kind==='car')return row.listing_status==='published'&&Object.hasOwn(row,'expires_at')&&(row.expires_at===null||Date.parse(row.expires_at)>now)?{key:'auto',row}:null;
 if(focus.kind==='ad'){
  const enabledCategory=enabled.has(row.category)||(row.category==='services'&&enabled.has('business'))||(['jobs','lost_items','lost_documents','roommates'].includes(row.category)&&enabled.has('newspaper'));
  return allowed.has(row.category)&&enabledCategory&&Object.hasOwn(row,'expires_at')&&(row.expires_at===null||Date.parse(row.expires_at)>now)?{key:row.category,row}:null;
 }
 if(!['motor','parts','business','property'].includes(row.category)||!enabled.has(row.category))return null;
 const [enriched]=await enrichStorefrontAvatars(db,[row]);return {key:storefrontPublicCategory(row),row:enriched||row,store:true};
}
const timestamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;
function validTime(value){return typeof value==='string'&&timestamp.test(value)&&Number.isFinite(Date.parse(value));}
// Use the same descending (published_at, id) key as the public API. A cursor
// remains stable when new ads arrive or old ads disappear ahead of it.
export function applyPublishedCursor(query,cursor){
 if(!cursor)return query;
 const {id,published_at:time}=cursor;
 if(!uuid.test(String(id))||(time!=null&&!validTime(time)))throw Error('صفحه نامعتبر');
 if(time==null)return query.is('published_at',null).lt('id',id);
 return query.or('published_at.lt.'+time+',and(published_at.eq.'+time+',id.lt.'+id+'),published_at.is.null');
}

export function applySearchLocation(q,location={}){
 const clean=x=>typeof x==='string'&&x.trim().length<=100?x.trim():'';
 const city=clean(location.city),cities=[...new Set((Array.isArray(location.cities)?location.cities:[]).map(clean).filter(Boolean))].slice(0,500);
 return city?(cities.length?q.in('city',[...new Set([city,...cities])]):q.eq('city',city)):clean(location.province)?(cities.length?q.in('city',cities):q.eq('city','نامشخص — استان نامعتبر')):q;
}
export function buildAllCategoryQueries(db,{capabilities={},term='',location={},pages={},scope='all',browseFilter={}}={}){
 const q=terms(term),enabled=new Set(capabilities.public??[]),categories=new Set([...enabled].filter(k=>allowed.has(k)));
 if(enabled.has('business'))categories.add('services'); // Business advertisements use the services projection.
 if(enabled.has('newspaper'))for(const k of ['jobs','lost_items','lost_documents','roommates'])categories.add(k);
 if(scope==='vehicles')for(const k of categories)if(k!=='motor')categories.delete(k);
 const selection=normalizeAllBrowseFilter(browseFilter,capabilities,scope),carEnabled=!selection.categories||selection.categories.includes('auto');
 if(selection.categories)for(const k of categories)if(!selection.categories.includes(k))categories.delete(k);
 const storeCategories=scope==='vehicles'||selection.active?[]:['motor','parts','business','property'].filter(k=>enabled.has(k));
 const tradeIds=q?findTrades(q).slice(0,8).map(t=>t.id).filter(k=>/^[a-z0-9-]+$/.test(k)):[];
 const window=(source,b)=>applyPublishedCursor(applySearchLocation(b,location),pages[source]?.cursor).order('published_at',{ascending:false,nullsFirst:false}).order('id',{ascending:false}).limit(size[source]+1);
 let car=null,catalog=null,shops=null;
 if(carEnabled&&!pages.car?.done)car=window('car',applyAllBrowseRowFilters(db.rpc('pelak_search_public_v1',{p_filters:{...(q?{q}:{}),...(location.province?{country:'ایران'}:{})}}).select(withPublicPointFields(globalThis.pelakPublicFetchColumns||'id,user_id,title,make,model,trim,year,mileage_km,price,price_negotiable,currency,country,city,description,vehicle_status,listing_status,created_at,published_at,image_paths,expires_at,engine_cc,engine_power_hp,body_condition,technical_condition,comprehensive_insurance,third_party_insurance,seller_phone,seller_whatsapp,seller_contact_consent',location)).or('expires_at.is.null,expires_at.gt.'+new Date().toISOString()),selection,'car'));
 if(categories.size&&!pages.catalog?.done){let b=db.from('pelak_category_public_listings').select(withPublicPointFields('id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,published_at,expires_at,storefront_id',location)).in('category',[...categories]);if(q)b=b.or(['title','city','details'].map(k=>k+'.ilike.%'+q+'%').concat(tradeIds.map(k=>'details.ilike.%'+k+'%')).join(','));catalog=window('catalog',applyAllBrowseRowFilters(b.or('expires_at.is.null,expires_at.gt.'+new Date().toISOString()),selection,'catalog'));}
 if(storeCategories.length&&!pages.shops?.done){let b=db.from('pelak_public_category_storefronts').select(withPublicPointFields('id,category,name,city,neighborhood,description,contact_phone,published_at,trade_key',location)).in('category',storeCategories);if(q)b=b.or(['name','city','description'].map(k=>k+'.ilike.%'+q+'%').concat(tradeIds.map(k=>'trade_key.eq.'+k)).join(','));shops=window('shops',b);}
 return {car,catalog,shops,categories,storeCategories,carEnabled};
}
// Two descending streams, one chronological feed. Never drain a stream beyond
// another stream's unknown next page. Null (legacy) timestamps are last.
export function comparePublishedAds(a,b){
 const time=r=>validTime(r.published_at)?Date.parse(r.published_at):-Infinity;
 const ta=time(a),tb=time(b);if(ta!==tb)return ta>tb?-1:1;
 // Postgres timestamps retain microseconds; Date.parse alone loses them.
 const fraction=r=>(String(r.published_at??'').match(/\.(\d+)/)?.[1]??'').padEnd(9,'0');
 const fa=fraction(a),fb=fraction(b);if(fa!==fb)return fa>fb?-1:1;
 const ia=String(a.id).toLowerCase(),ib=String(b.id).toLowerCase();return ia===ib?0:ia>ib?-1:1;
}
export function takeMergedAds(buffers,pages,limit=12){
 const result=[];
 while(result.length<limit){
  if(adSources.some(k=>!pages[k]?.done&&!buffers[k].length))break;
  const keys=adSources.filter(k=>buffers[k].length);
  if(!keys.length)break;
  const key=keys.length===1?keys[0]:comparePublishedAds(buffers.car[0],buffers.catalog[0])<=0?'car':'catalog';
  result.push({key,row:buffers[key].shift()});
 }
 return result;
}
// Begin public feed requests while the feature capability check runs.
// Only consume a page for the exact same public categories/location/columns.
const categoryKey=v=>[...v].sort().join('|');
// Only an exact, fresh, anonymous unfiltered early page can replace the existing
// two public queries. A timeout, unsupported mirror, filtered user or invalid
// response takes the unchanged SDK path. Never mark a failed source as exhausted.
export function takeEarlyAllPage(early,{location={},columns,categories,now=Date.now(),graceMs=625}={}){
 if(!early?.task||!Number.isFinite(early.started)||now<early.started||now-early.started>20000||location?.province||location?.city||location?.neighborhood||location?.radiusKm||location?.cities?.length||location?.rangeCities?.length){early?.cancel?.();return Promise.resolve(null);}
 let timer;const grace=Math.max(0,graceMs-(now-early.started));
 const validate=p=>{const t=Date.parse(p?.snapshot),valid=(a,kind,limit)=>Array.isArray(a)&&a.length<=limit&&a.every(r=>uuid.test(String(r?.id))&&Object.hasOwn(r,'published_at')&&(r.published_at===null||validTime(r.published_at))&&Object.hasOwn(r,'expires_at')&&(r.expires_at===null||Date.parse(r.expires_at)>Date.now())&&(kind==='car'?r.listing_status==='published':categories.has(r.category)));
  return p?.v===1&&p.propertyReady===true&&p.columns===columns&&p.categoryKey===categoryKey(categories)&&Number.isFinite(t)&&Math.abs(Date.now()-t)<=20000&&valid(p.car,'car',13)&&valid(p.catalog,'catalog',25)?p:null;};
 return Promise.race([Promise.resolve(early.task).then(validate).catch(()=>null),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),grace)})]).then(p=>{clearTimeout(timer);if(!p)early.cancel?.();return p;});
}
// A late but valid edge response may still beat the SDK over a slow connection.
// The two listing streams and property capability always come from one winner.
// Start the existing SDK fallback after a short grace, and cancel only the loser.
export function raceAllFirstPage(early,{source,columns,location,db,graceMs=625,deadlineMs=8500,now=Date.now()}={}){
 const ctrl=new AbortController();let timer=null,started=false,settled=false,directResult=null,earlyPending=true;
 const task=q=>{try{return q?Promise.resolve(typeof q.abortSignal==='function'?q.abortSignal(ctrl.signal):q).catch(error=>({data:null,error})):Promise.resolve(null);}catch(error){return Promise.resolve({data:null,error});}};
 let edgeCanceled=false;const cancelEdge=()=>{if(!edgeCanceled){edgeCanceled=true;early?.cancel?.();}};const edge=takeEarlyAllPage(early?{...early,cancel:cancelEdge}:null,{location,columns,categories:source.categories,now,graceMs:deadlineMs});
 return new Promise(resolve=>{
  const finish=result=>{if(settled)return;settled=true;clearTimeout(timer);if(result.edge)ctrl.abort();else cancelEdge();resolve(result);};
  const fallback=()=>{if(started||settled)return;started=true;clearTimeout(timer);let property;try{property=task(db.rpc('pelak_property_market_ready_v1'));}catch(error){property=Promise.resolve({data:null,error});}
   Promise.all([task(source.car),task(source.catalog),property]).then(([car,catalog,property])=>{if(settled)return;directResult={edge:null,car,catalog,property};const usable=(!source.car||!car?.error&&Array.isArray(car?.data))&&(!source.catalog||!catalog?.error&&Array.isArray(catalog?.data));if(usable||!earlyPending)finish(directResult);});
  };
  edge.then(p=>{earlyPending=false;if(settled)return;if(p){finish({edge:p,car:{data:p.car,error:null},catalog:{data:p.catalog,error:null},property:{data:true,error:null}});return;}if(directResult)finish(directResult);else fallback();});
  if(!early?.task)fallback();else timer=setTimeout(fallback,Math.max(0,graceMs-(now-early.started)));
 });
}
export function beginAllFirstPage(db,{capabilities={},location={},early=null}={}){
 try{const source=buildAllCategoryQueries(db,{capabilities,location,pages:{shops:{done:true}}});const columns=carColumns();
  const winner=raceAllFirstPage(early,{source,columns,location,db});
  return {created:Date.now(),locationKey:JSON.stringify(location??{}),categoryKey:categoryKey(source.categories),columns,verified:winner.then(x=>x.edge),property:winner.then(x=>x.property),car:source.car?winner.then(x=>x.car):null,catalog:source.catalog?winner.then(x=>x.catalog):null};
 }catch{return null;}
}
export function matchAllFirstPage(page,source,{location={},term='',now=Date.now()}={}){
 if(!page||terms(term)||now-page.created>20000||now<page.created||page.locationKey!==JSON.stringify(location??{}))return {};
 return {car:page.columns===carColumns()?page.car:null,catalog:page.categoryKey===categoryKey(source.categories)?page.catalog:null};
}
export function mountAllCategorySearch(root,db,{capabilities={},location={},onOpenCategory,onOpenStore,initialTerm='',focusRef=null,initialPage=null,observe=globalThis.IntersectionObserver,scope='all',onVehicleTypeChange,initialBrowseFilter={}}={}){
 let generation=0,dead=false,timer=null,pages={},buffers={car:[],catalog:[]},cards=[],seen=new Set(),shopCards=[],shopSeen=new Set(),focusCard=null,focusMark='',focusEpoch=0;
 const shared=parseSharedFocus(focusRef);
 const search=el('input');search.type='search';search.value=String(initialTerm??'');search.placeholder=scope==='vehicles'?'جستجو در وسایل نقلیه':'جستجو در همه آگهی‌ها و فروشگاه‌ها';search.setAttribute('aria-label',scope==='vehicles'?'جستجوی وسایل نقلیه':'جستجوی کلی پلاک');search.className='pelak-all-search-input';
 const clear=btn('پاک کردن',()=>{search.value='';clearFocus();reset();}),top=el('div'),status=el('p'),grid=el('div'),more=btn('آگهی‌های بیشتر'),shopsSection=el('section'),shopTitle=el('h3','فروشگاه‌ها و کسب‌وکارها'),shopStatus=el('p'),shopsGrid=el('div'),shopMore=btn('فروشگاه‌های بیشتر');
 top.className='pelak-category-catalog-controls pelak-all-search-controls';top.append(search,clear);if(scope==='vehicles')top.append(createVehicleTypeFilter(root.ownerDocument,'vehicles',onVehicleTypeChange));status.setAttribute('role','status');
 grid.className='pelak-category-catalog-grid pelak-global-car-grid pelak-unified-ad-feed';grid.setAttribute('aria-label',scope==='vehicles'?'همهٔ آگهی‌های وسایل نقلیه، جدیدترین ابتدا':'همهٔ آگهی‌ها، جدیدترین ابتدا');
 shopMore.setAttribute('aria-label','فروشگاه‌های بیشتر');shopsSection.className='pelak-all-category-group';shopsSection.hidden=true;shopStatus.setAttribute('role','status');shopsGrid.className='pelak-category-catalog-grid';shopsSection.append(shopTitle,shopStatus,shopsGrid,shopMore);
 const focusSection=el('section'),focusTitle=el('h3','آگهی به‌اشتراک‌گذاشته‌شده'),focusStatus=el('p'),focusGrid=el('div');
 focusSection.className='pelak-shared-focus';focusSection.hidden=!shared;focusSection.style.cssText='padding:10px;margin:6px 0 14px;border:1px solid #c6d9e8;border-radius:16px;background:#f4f8fc';focusTitle.style.cssText='font-size:15px;margin:0 0 8px';focusStatus.setAttribute('role','status');focusGrid.className='pelak-category-catalog-grid pelak-global-car-grid';focusSection.append(focusTitle,focusStatus,focusGrid);root.replaceChildren(top,focusSection,status,grid,more,shopsSection);
 function clearFocus(){++focusEpoch;focusCard?.dispose?.();focusCard=null;focusMark='';focusGrid.replaceChildren();focusSection.hidden=true;}
 async function showFocus(){
  if(!shared)return;const ticket=++focusEpoch;focusSection.hidden=false;focusStatus.textContent='در حال دریافت آگهی…';
  try{const item=await fetchSharedFocus(db,shared,capabilities);if(dead||ticket!==focusEpoch)return;
   if(!item){focusStatus.textContent='این آگهی دیگر در دسترس نیست؛ سایر آگهی‌های فعال در ادامه نمایش داده می‌شوند.';return;}
   const {row,store}=item,key=store?storefrontPublicCategory(row):item.key;focusMark=(store?'store:':key==='auto'?'car:':'catalog:')+row.id;
   const existing=[...root.querySelectorAll('[data-pelak-all-id]')].find(x=>x.dataset.pelakAllId===focusMark);
   if(existing){existing.scrollIntoView({block:'center',behavior:'instant'});focusSection.hidden=true;return;}
   const auto=key==='auto'&&!store&&typeof window.pelakRenderMarketplaceCarCard==='function'?window.pelakRenderMarketplaceCarCard(row):null;
   focusCard=auto||createCategoryCard({...row,category:key},{db,category:key,store,prime:true,onOpen:store?(onOpenStore?()=>onOpenStore(storefrontPublicCategory(row),row.id):undefined):key==='auto'?undefined:sourceCard=>openCategoryDetail(row,{db,sourceCard})});
   focusCard.node.dataset.pelakAllId=focusMark;focusCard.node.dataset.pelakSharedFocus='1';focusGrid.append(focusCard.node);auto?.activate?.();focusStatus.textContent='';
   focusCard.node.style.scrollMarginTop='92px';focusCard.node.scrollIntoView({block:'start',behavior:'instant'});
  }catch{if(dead||ticket!==focusEpoch)return;focusStatus.textContent='دریافت آگهی به‌اشتراک‌گذاشته‌شده ناموفق بود. سایر آگهی‌ها همچنان نمایش داده می‌شوند.';focusStatus.append(' ',btn('تلاش مجدد',()=>void showFocus()));}
 }
 const pager=bindNearEnd(more,load,{observe}),shopPager=bindNearEnd(shopMore,loadShops,{observe});
 const filterRegistration=registerAllBrowseFilter(root,capabilities,scope,initialBrowseFilter,()=>{clearFocus();reset();});const filterState=()=>filterRegistration.controller.get();
 function add(key,row,store=false){
  if(!uuid.test(String(row.id))||geographicMatch(row,location)==='outside')return;
  const mark=(store?'store:':key==='auto'?'car:':'catalog:')+row.id,list=store?shopSeen:seen;
  if(list.has(mark))return;list.add(mark);if(mark===focusMark&&focusCard)return;
  const target=store?shopsGrid:grid,items=store?shopCards:cards;
  // Keep the original non-car card styling: the home vehicle grid has
  // direct-child vehicle styling rules. A display-contents wrapper retains
  // its position in the very same CSS grid without inheriting those rules.
  const append=node=>{annotateGeography(node,row,location);node.dataset.pelakAllId=mark;if(!store){node.dataset.pelakPublicExpiry=row.expires_at===null?'never':String(Date.parse(row.expires_at));node.dataset.pelakPublicKind=key;}if(store||key==='auto')target.append(node);else{const slot=el('div');slot.style.display='contents';slot.append(node);target.append(slot);}};
  if(key==='auto'&&!store&&typeof window.pelakRenderMarketplaceCarCard==='function'){
   const same=window.pelakRenderMarketplaceCarCard(row);if(same){items.push(same);append(same.node);same.activate();return;}
  }
  const card=createCategoryCard({...row,category:store?storefrontPublicCategory(row):key},{db,category:store?storefrontPublicCategory(row):key,store,prime:!store&&target.children.length<2,onOpen:store?(onOpenStore?()=>onOpenStore(storefrontPublicCategory(row),row.id):undefined):key==='auto'?undefined:sourceCard=>openCategoryDetail(row,{db,sourceCard})});
  items.push(card);append(card.node);
 }
 async function load(){
  const token=generation,statusPages={...pages,shops:{done:true}};
  for(const k of adSources)if(buffers[k].length)statusPages[k]={done:true};
  if(!seen.size)status.textContent='در حال دریافت آگهی‌ها…';
  let src;try{src=buildAllCategoryQueries(db,{capabilities,location,term:search.value,pages:statusPages,scope,browseFilter:filterState().state});}catch(e){if(token===generation)status.textContent='جستجو در دسترس نیست.';throw e;}
  if(!src.categories.size)pages.catalog={done:true};if(!src.carEnabled)pages.car={done:true};
  const active=adSources.filter(k=>src[k]);
  const primed=initialPage&&!filterState().active&&!seen.size&&token===1?matchAllFirstPage(initialPage,src,{location,term:search.value}):{};
  initialPage=null;
  const values=await Promise.allSettled(active.map(k=>primed[k]??src[k]));if(dead||token!==generation)return false;
  let failed=false;
  active.forEach((k,i)=>{const v=values[i];if(v.status!=='fulfilled'||v.value?.error||!Array.isArray(v.value?.data)){failed=true;return;}
   const incoming=v.value.data,slice=incoming.slice(0,size[k]),last=slice.at(-1);
   if(slice.some(row=>!uuid.test(String(row?.id))||(row.published_at!=null&&!validTime(row.published_at)))){failed=true;return;}
   pages[k]={cursor:last?{id:last.id,published_at:last.published_at??null}:pages[k]?.cursor,done:incoming.length<=size[k]};
   for(const row of slice){if(k==='car'&&row.listing_status==='published')buffers.car.push(row);else if(k==='catalog'&&src.categories.has(row.category))buffers.catalog.push(row);}
  });
  // A failed source cannot be silently treated as exhausted: keep its sibling's
  // buffered rows, retry instead of making a falsely complete/misordered feed.
  if(failed){if(!seen.size)status.textContent='بخشی از آگهی‌ها دریافت نشد؛ دوباره تلاش کن.';throw new Error('failed source');}
  const batch=takeMergedAds(buffers,pages);
  for(const {key,row} of batch)add(key==='car'?'auto':row.category,row);
  status.textContent=seen.size?'':(adSources.some(k=>!pages[k]?.done||buffers[k].length)?'در حال دریافت آگهی‌ها…':'آگهی مطابق جستجو پیدا نشد.');
  return adSources.some(k=>!pages[k]?.done||buffers[k].length);
 }
 async function loadShops(){
  const token=generation;let src;
  try{src=buildAllCategoryQueries(db,{capabilities,location,term:search.value,pages:{car:{done:true},catalog:{done:true},shops:pages.shops},scope,browseFilter:filterState().state});if(!src.shops){shopsSection.hidden=!shopSeen.size;return false;}
   const res=await src.shops;if(dead||token!==generation)return false;if(res.error||!Array.isArray(res.data))throw Error('failed shops');
   const incoming=res.data,raw=incoming.slice(0,size.shops),last=raw.at(-1),slice=raw.filter(r=>src.storeCategories.includes(r.category));
   if(raw.some(row=>!uuid.test(String(row?.id))||(row.published_at!=null&&!validTime(row.published_at))))throw Error('invalid shop cursor');
   const enriched=await enrichStorefrontAvatars(db,slice);if(dead||token!==generation)return false;
   pages.shops={cursor:last?{id:last.id,published_at:last.published_at??null}:pages.shops?.cursor,done:incoming.length<=size.shops};
   for(const row of enriched)add('business',row,true);shopsSection.hidden=!shopSeen.size&&pages.shops.done;shopStatus.textContent=!shopSeen.size&&!pages.shops.done?'در حال بررسی فروشگاه‌های بیشتر…':'';return !pages.shops.done;
  }catch(e){if(!dead&&token===generation){shopsSection.hidden=false;shopStatus.textContent='دریافت فروشگاه‌ها انجام نشد؛ دوباره تلاش کن.';}throw e;}
 }
 function invalidate(){generation++;pager.reset(false);shopPager.reset(false);clearTimeout(timer);}
 function reset(){invalidate();pages={};buffers={car:[],catalog:[]};seen.clear();shopSeen.clear();cards.splice(0).forEach(c=>c.dispose());shopCards.splice(0).forEach(c=>c.dispose());grid.replaceChildren();shopsGrid.replaceChildren();shopsSection.hidden=true;shopStatus.textContent='';pager.reset();shopPager.reset(false);const ticket=generation;void pager.start().then(()=>{if(scope!=='vehicles'&&!dead&&ticket===generation){shopPager.reset();void shopPager.start();}});}
 search.addEventListener('input',()=>{clearFocus();invalidate();timer=setTimeout(reset,300);});
 reset();void showFocus();return ()=>{filterRegistration.dispose();closeCategoryDetail();dead=true;clearFocus();invalidate();pager.close();shopPager.close();cards.splice(0).forEach(c=>c.dispose());shopCards.splice(0).forEach(c=>c.dispose());root.replaceChildren();};
}
