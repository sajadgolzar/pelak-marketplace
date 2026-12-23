import {createCategoryCard,openCategoryDetail,closeCategoryDetail} from './pelak-category-card.mjs';
import {findTrades} from './pelak-trade-taxonomy.mjs';
import {bindNearEnd} from './pelak-near-end.mjs';
import {enrichStorefrontAvatars} from './pelak-storefront-avatar.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const terms=s=>String(s??'').normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100);
const allowed=new Set(['motor','parts','property','car_wanted','services','newspaper','jobs','lost_items','lost_documents','roommates']);
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,fn)=>{const b=el('button',label);b.type='button';if(fn)b.onclick=fn;return b;};
const size={car:12,catalog:24,shops:12};
const adSources=['car','catalog'];
export function applySearchLocation(q,location={}){
 const clean=x=>typeof x==='string'&&x.trim().length<=100?x.trim():'';
 const city=clean(location.city),cities=[...new Set((Array.isArray(location.cities)?location.cities:[]).map(clean).filter(Boolean))].slice(0,500);
 return city?(cities.length?q.in('city',[...new Set([city,...cities])]):q.eq('city',city)):clean(location.province)?(cities.length?q.in('city',cities):q.eq('city','نامشخص — استان نامعتبر')):q;
}
export function buildAllCategoryQueries(db,{capabilities={},term='',location={},pages={}}={}){
 const q=terms(term),enabled=new Set(capabilities.public??[]),categories=new Set([...enabled].filter(k=>allowed.has(k)));
 if(enabled.has('business'))categories.add('services'); // Business advertisements use the services projection.
 if(enabled.has('newspaper'))for(const k of ['jobs','lost_items','lost_documents','roommates'])categories.add(k);
 const storeCategories=['motor','parts','business','property'].filter(k=>enabled.has(k));
 const tradeIds=q?findTrades(q).slice(0,8).map(t=>t.id).filter(k=>/^[a-z0-9-]+$/.test(k)):[];
 const window=(source,b,time)=>{const from=pages[source]?.offset??0;if(!Number.isSafeInteger(from)||from<0)throw new Error('صفحه نامعتبر');return applySearchLocation(b,location).order(time,{ascending:false,nullsFirst:false}).order('id',{ascending:false}).range(from,from+size[source]);};
 let car=null,catalog=null,shops=null;
 if(!pages.car?.done)car=window('car',db.rpc('pelak_search_public_v1',{p_filters:{...(q?{q}:{}),...(location.province?{country:'ایران'}:{})}}).select(globalThis.pelakPublicFetchColumns||'id,user_id,title,make,model,trim,year,mileage_km,price,price_negotiable,currency,country,city,description,vehicle_status,listing_status,created_at,published_at,image_paths,expires_at,engine_cc,engine_power_hp,body_condition,technical_condition,comprehensive_insurance,third_party_insurance,seller_phone,seller_whatsapp,seller_contact_consent').or('expires_at.is.null,expires_at.gt.'+new Date().toISOString()),'published_at');
 if(categories.size&&!pages.catalog?.done){let b=db.from('pelak_category_public_listings').select('id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,published_at,expires_at,storefront_id').in('category',[...categories]);if(q)b=b.or(['title','city','details'].map(k=>k+'.ilike.%'+q+'%').concat(tradeIds.map(k=>'details.ilike.%'+k+'%')).join(','));catalog=window('catalog',b,'published_at');}
 if(storeCategories.length&&!pages.shops?.done){let b=db.from('pelak_public_category_storefronts').select('id,category,name,city,description,contact_phone,published_at').in('category',storeCategories);if(q)b=b.or(['name','city','description'].map(k=>k+'.ilike.%'+q+'%').concat(tradeIds.map(k=>'trade_key.eq.'+k)).join(','));shops=window('shops',b,'published_at');}
 return {car,catalog,shops,categories,storeCategories};
}
// Two descending streams, one chronological feed. Never drain a stream beyond
// another stream's unknown next page. Null (legacy) timestamps are last.
export function comparePublishedAds(a,b){
 const time=r=>Number.isFinite(Date.parse(r.published_at))?Date.parse(r.published_at):-Infinity;
 const ta=time(a),tb=time(b);if(ta!==tb)return ta>tb?-1:1;
 return String(b.id).localeCompare(String(a.id),'en');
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
export function mountAllCategorySearch(root,db,{capabilities={},location={},onOpenCategory,onOpenStore,observe=globalThis.IntersectionObserver}={}){
 let generation=0,dead=false,timer=null,pages={},buffers={car:[],catalog:[]},cards=[],seen=new Set(),shopCards=[],shopSeen=new Set();
 const search=el('input');search.type='search';search.placeholder='جستجو در همه آگهی‌ها و فروشگاه‌ها';search.setAttribute('aria-label','جستجوی کلی پلاک');search.className='pelak-all-search-input';
 const clear=btn('پاک کردن',()=>{search.value='';reset();}),top=el('div'),status=el('p'),grid=el('div'),more=btn('آگهی‌های بیشتر'),shopsSection=el('section'),shopTitle=el('h3','فروشگاه‌ها و کسب‌وکارها'),shopStatus=el('p'),shopsGrid=el('div'),shopMore=btn('فروشگاه‌های بیشتر');
 top.className='pelak-category-catalog-controls pelak-all-search-controls';top.append(search,clear);status.setAttribute('role','status');
 grid.className='pelak-category-catalog-grid pelak-global-car-grid pelak-unified-ad-feed';grid.setAttribute('aria-label','همهٔ آگهی‌ها، جدیدترین ابتدا');
 shopsSection.className='pelak-all-category-group';shopsSection.hidden=true;shopStatus.setAttribute('role','status');shopsGrid.className='pelak-category-catalog-grid';shopsSection.append(shopTitle,shopStatus,shopsGrid,shopMore);root.replaceChildren(top,status,grid,more,shopsSection);
 const pager=bindNearEnd(more,load,{observe}),shopPager=bindNearEnd(shopMore,loadShops,{observe});
 function add(key,row,store=false){
  if(!uuid.test(String(row.id)))return;
  const mark=(store?'store:':key+':')+row.id,list=store?shopSeen:seen;
  if(list.has(mark))return;list.add(mark);
  const target=store?shopsGrid:grid,items=store?shopCards:cards;
  if(key==='auto'&&!store&&typeof window.pelakRenderMarketplaceCarCard==='function'){
   const same=window.pelakRenderMarketplaceCarCard(row);if(same){items.push(same);target.append(same.node);same.activate();return;}
  }
  const card=createCategoryCard({...row,category:store?row.category:key},{db,category:store?row.category:key,store,prime:key==='auto'&&!store&&target.children.length<3,onOpen:store?(onOpenStore?()=>onOpenStore(row.category,row.id):undefined):key==='auto'?undefined:sourceCard=>openCategoryDetail(row,{db,sourceCard})});
  items.push(card);target.append(card.node);
 }
 async function load(){
  const token=generation,statusPages={...pages,shops:{done:true}};
  for(const k of adSources)if(buffers[k].length)statusPages[k]={done:true};
  status.textContent='در حال دریافت آگهی‌ها…';
  let src;try{src=buildAllCategoryQueries(db,{capabilities,location,term:search.value,pages:statusPages});}catch(e){if(token===generation)status.textContent='جستجو در دسترس نیست.';throw e;}
  if(!src.categories.size)pages.catalog={offset:0,done:true};
  const active=adSources.filter(k=>src[k]);
  const values=await Promise.allSettled(active.map(k=>src[k]));if(dead||token!==generation)return false;
  let failed=false;
  active.forEach((k,i)=>{const v=values[i];if(v.status!=='fulfilled'||v.value?.error||!Array.isArray(v.value?.data)){failed=true;return;}
   const incoming=v.value.data,slice=incoming.slice(0,size[k]);pages[k]={offset:(pages[k]?.offset??0)+slice.length,done:incoming.length<=size[k]};
   for(const row of slice){if(k==='car'&&row?.listing_status==='published'&&uuid.test(String(row.id)))buffers.car.push(row);else if(k==='catalog'&&src.categories.has(row?.category)&&uuid.test(String(row.id)))buffers.catalog.push(row);}
  });
  // A failed source cannot be silently treated as exhausted: keep its sibling's
  // buffered rows, retry instead of making a falsely complete/misordered feed.
  if(failed){status.textContent='بخشی از آگهی‌ها دریافت نشد؛ نتایج قبلی محفوظ است. دوباره تلاش کن.';throw new Error('failed source');}
  const batch=takeMergedAds(buffers,pages);
  for(const {key,row} of batch)add(key==='car'?'auto':row.category,row);
  status.textContent=seen.size?'':(adSources.some(k=>!pages[k]?.done||buffers[k].length)?'در حال دریافت آگهی‌ها…':'آگهی مطابق جستجو پیدا نشد.');
  return adSources.some(k=>!pages[k]?.done||buffers[k].length);
 }
 async function loadShops(){
  const token=generation;let src;
  try{src=buildAllCategoryQueries(db,{capabilities,location,term:search.value,pages:{car:{done:true},catalog:{done:true},shops:pages.shops}});if(!src.shops){shopsSection.hidden=!shopSeen.size;return false;}
   const res=await src.shops;if(dead||token!==generation)return false;if(res.error||!Array.isArray(res.data))throw Error('failed shops');
   const incoming=res.data,slice=incoming.slice(0,size.shops).filter(r=>src.storeCategories.includes(r.category));
   const enriched=await enrichStorefrontAvatars(db,slice);if(dead||token!==generation)return false;
   pages.shops={offset:(pages.shops?.offset??0)+Math.min(incoming.length,size.shops),done:incoming.length<=size.shops};
   for(const row of enriched)add('business',row,true);shopsSection.hidden=!shopSeen.size;shopStatus.textContent='';return !pages.shops.done;
  }catch(e){if(!dead&&token===generation){shopsSection.hidden=false;shopStatus.textContent='دریافت فروشگاه‌ها انجام نشد؛ دوباره تلاش کن.';}throw e;}
 }
 function invalidate(){generation++;pager.reset(false);shopPager.reset(false);clearTimeout(timer);}
 function reset(){invalidate();pages={};buffers={car:[],catalog:[]};seen.clear();shopSeen.clear();cards.splice(0).forEach(c=>c.dispose());shopCards.splice(0).forEach(c=>c.dispose());grid.replaceChildren();shopsGrid.replaceChildren();shopsSection.hidden=true;shopStatus.textContent='';pager.reset();shopPager.reset();void pager.start();void shopPager.start();}
 search.addEventListener('input',()=>{invalidate();timer=setTimeout(reset,300);});
 reset();return ()=>{closeCategoryDetail();dead=true;invalidate();pager.close();shopPager.close();cards.splice(0).forEach(c=>c.dispose());shopCards.splice(0).forEach(c=>c.dispose());root.replaceChildren();};
}
