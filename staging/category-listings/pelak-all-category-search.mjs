import {createCategoryCard,openCategoryDetail,closeCategoryDetail} from './pelak-category-card.mjs';
import {findTrades} from './pelak-trade-taxonomy.mjs';
import {categoryLabels} from './pelak-category-drafts.mjs';
import {bindNearEnd} from './pelak-near-end.mjs';
import {enrichStorefrontAvatars} from './pelak-storefront-avatar.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const terms=s=>String(s??'').normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100);
const groups={auto:'خودرو',...categoryLabels,business:'فروشگاه و کسب‌وکار'};
const allowed=new Set(['motor','parts','property','car_wanted','services','newspaper','jobs','lost_items','lost_documents','roommates']);
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,fn)=>{const b=el('button',label);b.type='button';if(fn)b.onclick=fn;return b;};
const size={car:12,catalog:24,shops:12};
export function applySearchLocation(q,location={}){
 const clean=x=>typeof x==='string'&&x.trim().length<=100?x.trim():'';
 const city=clean(location.city),cities=[...new Set((Array.isArray(location.cities)?location.cities:[]).map(clean).filter(Boolean))].slice(0,500);
 return city?(cities.length?q.in('city',[...new Set([city,...cities])]):q.eq('city',city)):clean(location.province)?(cities.length?q.in('city',cities):q.eq('city','نامشخص — استان نامعتبر')):q;
}
export function buildAllCategoryQueries(db,{capabilities={},term='',location={},pages={}}={}){
 const q=terms(term),enabled=new Set(capabilities.public??[]),categories=new Set([...enabled].filter(k=>allowed.has(k)));
 if(enabled.has('newspaper'))for(const k of ['jobs','lost_items','lost_documents','roommates'])categories.add(k);
 const storeCategories=['motor','parts','business','property'].filter(k=>enabled.has(k));
 const tradeIds=q?findTrades(q).slice(0,8).map(t=>t.id).filter(k=>/^[a-z0-9-]+$/.test(k)):[];
 const window=(source,b,time)=>{const from=pages[source]?.offset??0;if(!Number.isSafeInteger(from)||from<0)throw new Error('صفحه نامعتبر');return applySearchLocation(b,location).order(time,{ascending:false}).order('id',{ascending:false}).range(from,from+size[source]);};
 let car=null,catalog=null,shops=null;
 if(!pages.car?.done)car=window('car',db.rpc('pelak_search_public_v1',{p_filters:{...(q?{q}:{}),...(location.province?{country:'ایران'}:{})}}).select(globalThis.pelakPublicFetchColumns||'id,user_id,title,make,model,trim,year,mileage_km,price,price_negotiable,currency,country,city,description,vehicle_status,listing_status,created_at,published_at,image_paths,expires_at,engine_cc,engine_power_hp,body_condition,technical_condition,comprehensive_insurance,third_party_insurance,seller_phone,seller_whatsapp,seller_contact_consent').or('expires_at.is.null,expires_at.gt.'+new Date().toISOString()),'created_at');
 if(categories.size&&!pages.catalog?.done){let b=db.from('pelak_category_public_listings').select('id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,published_at').in('category',[...categories]);if(q)b=b.or(['title','city','details'].map(k=>k+'.ilike.%'+q+'%').concat(tradeIds.map(k=>'details.ilike.%'+k+'%')).join(','));catalog=window('catalog',b,'published_at');}
 if(storeCategories.length&&!pages.shops?.done){let b=db.from('pelak_public_category_storefronts').select('id,category,name,city,description,contact_phone,published_at').in('category',storeCategories);if(q)b=b.or(['name','city','description'].map(k=>k+'.ilike.%'+q+'%').concat(tradeIds.map(k=>'trade_key.eq.'+k)).join(','));shops=window('shops',b,'published_at');}
 return {car,catalog,shops,categories,storeCategories};
}
export function mountAllCategorySearch(root,db,{capabilities={},location={},onOpenCategory,onOpenStore,observe=globalThis.IntersectionObserver}={}){
 let generation=0,dead=false,timer=null,pages={},retries=null,cards=[],seen=new Set();const boxes=new Map();
 const search=el('input');search.type='search';search.placeholder='جستجو در همه آگهی‌ها و فروشگاه‌ها';search.setAttribute('aria-label','جستجوی کلی پلاک');search.className='pelak-all-search-input';
 const clear=btn('پاک کردن',()=>{search.value='';reset();}),top=el('div'),status=el('p'),results=el('div'),more=btn('آگهی‌های بیشتر');top.className='pelak-category-catalog-controls pelak-all-search-controls';top.append(search,clear);status.setAttribute('role','status');root.replaceChildren(top,status,results,more);
 const pager=bindNearEnd(more,load,{observe});
 function add(key,row,store=false){
  if(!uuid.test(String(row.id)))return;
  const mark=(store?'store:':key+':')+row.id;if(seen.has(mark))return;seen.add(mark);
  const group=store?'store':key==='lost_documents'?'lost_items':key;let grid=boxes.get(group);
  if(!grid){const section=el('section'),head=el('div');section.className='pelak-all-category-group';head.className='pelak-category-catalog-controls';head.append(el('h3',store?'فروشگاه‌ها و کسب‌وکارها':groups[group]??group));if(onOpenCategory&&key!=='auto'&&!store)head.append(btn('مشاهدهٔ این دسته',()=>onOpenCategory(group)));grid=el('div');grid.className='pelak-category-catalog-grid'+(key==='auto'&&!store?' pelak-global-car-grid':'');section.append(head,grid);boxes.set(group,grid);results.append(section);}
  if(key==='auto'&&!store&&typeof window.pelakRenderMarketplaceCarCard==='function'){
   const same=window.pelakRenderMarketplaceCarCard(row);if(same){cards.push(same);grid.append(same.node);same.activate();return;}
  }
  const card=createCategoryCard({...row,category:store?row.category:key},{db,category:store?row.category:key,store,prime:key==='auto'&&!store&&grid.children.length<3,onOpen:store?(onOpenStore?()=>onOpenStore(row.category,row.id):undefined):key==='auto'?undefined:sourceCard=>openCategoryDetail(row,{db,sourceCard})});
  cards.push(card);grid.append(card.node);
 }
 async function load(){
  const token=generation,statusPages={...pages};if(retries)for(const k of Object.keys(size))if(!retries.has(k))statusPages[k]={done:true};
  status.textContent='در حال جستجو در دسته‌ها…';
  let src;try{src=buildAllCategoryQueries(db,{capabilities,location,term:search.value,pages:statusPages});}catch(e){if(token===generation)status.textContent='جستجو در دسترس نیست.';throw e;}
  const active=Object.keys(size).filter(k=>src[k]);
  const values=await Promise.allSettled(active.map(k=>src[k]));if(dead||token!==generation)return false;
  const failures=new Set();let stores=[];
  active.forEach((k,i)=>{const v=values[i];if(v.status!=='fulfilled'||v.value?.error||!Array.isArray(v.value?.data)){failures.add(k);return;}
   const incoming=v.value.data,slice=incoming.slice(0,size[k]);pages[k]={offset:(pages[k]?.offset??0)+slice.length,done:incoming.length<=size[k]};
   for(const row of slice){if(k==='car')add('auto',row);else if(k==='catalog'&&src.categories.has(row.category))add(row.category,row);else if(k==='shops'&&src.storeCategories.includes(row.category))stores.push(row);}
  });
  if(stores.length){const enriched=await enrichStorefrontAvatars(db,stores);if(dead||token!==generation)return false;for(const row of enriched)add('business',row,true);}
  retries=failures.size?failures:null;
  if(retries){status.textContent='برخی دسته‌ها پاسخ ندادند. نتایج قبلی محفوظ است؛ دوباره تلاش کن.';throw new Error('failed source');}
  status.textContent=seen.size?'نتایج به تفکیک دسته':'آگهی مطابق جستجو پیدا نشد.';
  return Object.values(pages).some(p=>!p.done);
 }
 function invalidate(){generation++;pager.reset(false);clearTimeout(timer);}
 function reset(){invalidate();pages={};retries=null;seen.clear();boxes.clear();cards.splice(0).forEach(c=>c.dispose());results.replaceChildren();pager.reset();void pager.start();}
 search.addEventListener('input',()=>{invalidate();timer=setTimeout(reset,300);});
 reset();return ()=>{closeCategoryDetail();dead=true;invalidate();pager.close();cards.splice(0).forEach(c=>c.dispose());root.replaceChildren();};
}
