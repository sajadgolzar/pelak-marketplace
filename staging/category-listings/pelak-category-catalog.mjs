import {marketGroupForRow,matchesPartsCompatibility} from './pelak-market-groups.mjs';
import {restoreBrowseField} from './pelak-browse-filters.mjs';
import {geographicMatch,annotateGeography,withPublicPointFields} from '../../pelak-geography-core.mjs';
import {createCategoryCard,openCategoryDetail,closeCategoryDetail} from './pelak-category-card.mjs';
import {bindNearEnd} from './pelak-near-end.mjs';
import {applySearchLocation} from './pelak-all-category-search.mjs';
const table='pelak_category_public_listings',fields='id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,published_at,expires_at,storefront_id';
const allowed=new Set(['services','motor','parts','car_wanted','property','property','newspaper','other','jobs','lost_items','lost_documents','roommates']);
const priced=new Set(['services','motor','parts','car_wanted','property']);
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,fn)=>{const x=el('button',label);x.type='button';if(fn)x.onclick=fn;return x;};
const searchText=s=>String(s??'').normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100);
export function parseCatalogAmount(s){const v=String(s??'').trim().replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)-(c>='۰'?0x6f0:0x660))).replace(/[٬,\s]/g,'');if(!v)return null;if(!/^\d{1,17}$/.test(v)||BigInt(v)>10000000000000000n)throw Error('مبلغ را به تومان وارد کن.');return String(BigInt(v));}
export function publicCatalogQuery(db,{category,intent='offer',query='',city='',location,sort='newest',offset=0,storefrontId=null,storefrontOnly=false,minPrice,maxPrice,propertyDeal='',propertyType='',pageSize=9,marketCombined=false}={}){
 if(!allowed.has(category)||marketCombined&&(category!=='services'||storefrontId!==null||storefrontOnly))throw Error('این دسته برای انتشار فعال نیست.');if(category==='car_wanted')intent='wanted';
 if(!(marketCombined?['all','offer','wanted']:['offer','wanted']).includes(intent)||(!priced.has(category)&&intent!=='offer')||!['newest','cheap','expensive'].includes(sort)||!Number.isSafeInteger(offset)||offset<0)throw Error('درخواست جست‌وجو معتبر نیست.');
 let q=db.from(table).select(withPublicPointFields(fields,location));q=marketCombined?q.in('category',['services','parts']):q.eq('category',category);if(intent!=='all')q=q.eq('intent',intent);
 if(storefrontOnly){q=q.not('storefront_id','is',null);}
 if(storefrontId!==null){if(!uuid.test(String(storefrontId)))throw Error('شناسهٔ فروشگاه معتبر نیست.');q=q.eq('storefront_id',storefrontId);}
 const phrase=searchText(query);if(phrase)q=q.or('title.ilike.%'+phrase+'%,details.ilike.%'+phrase+'%');
 if(category==='property'){const deals=intent==='wanted'?['خرید','رهن و اجاره']:['فروش','رهن و اجاره'];if(deals.includes(propertyDeal))q=q.ilike('details','%\"'+(intent==='wanted'?'نوع درخواست خرید یا اجاره':'نوع معامله')+'\":\"'+propertyDeal+'\"%');if(['آپارتمان','خانه و ویلا','زمین','مغازه و تجاری','اداری','سایر'].includes(propertyType))q=q.ilike('details','%\"نوع ملک\":\"'+propertyType+'\"%');}
 if(location)q=applySearchLocation(q,location);else if(searchText(city))q=q.ilike('city','%'+searchText(city)+'%');
 if(priced.has(category)&&(category!=='property'||['فروش','خرید'].includes(propertyDeal))){const lo=parseCatalogAmount(minPrice),hi=parseCatalogAmount(maxPrice);if(lo!==null&&hi!==null&&BigInt(lo)>BigInt(hi))throw Error('حداقل قیمت از حداکثر بیشتر است.');if(lo!==null)q=q.gte('amount_toman',lo);if(hi!==null)q=q.lte('amount_toman',hi);if(sort!=='newest')q=q.order('amount_toman',{ascending:sort==='cheap',nullsFirst:false});}
 return q.order('published_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+(pageSize===24?24:9));
}
export function mountCategoryCatalog(root,db,{category,onRegister,storefrontId=null,storefrontOnly=false,initialId=null,location,initialFilters={},marketGroup='',observe=globalThis.IntersectionObserver}={}){
 if(!allowed.has(category))throw Error('دستهٔ عمومی معتبر نیست.');
 const combined=category==='services'&&marketGroup==='all'&&!storefrontId&&!storefrontOnly;
 let intent=combined?(['offer','wanted'].includes(initialFilters.intent)?initialFilters.intent:'all'):category==='car_wanted'||initialFilters.intent==='wanted'&&['services','motor','parts','property'].includes(category)?'wanted':'offer',offset=0,epoch=0,closed=false,timer=null,cards=[];const seen=new Set();
 const brand=el('input'),model=el('input');for(const [input,text] of [[brand,'برند خودرو'],[model,'مدل خودرو']]){input.type='search';input.placeholder=text;input.setAttribute('aria-label',text);}
 const status=el('p'),controls=el('div'),choices=el('div'),search=el('input'),city=el('input'),sortBox=el('select'),grid=el('div'),more=btn('آگهی‌های بیشتر'),min=el('input'),max=el('input'),deal=el('select'),propertyType=el('select');
 status.setAttribute('role','status');controls.className='pelak-category-catalog-controls';grid.className='pelak-category-catalog-grid';choices.className='pelak-category-subtabs';
 search.type='search';search.placeholder='جستجو در همین دسته';search.setAttribute('aria-label','جستجو در دسته انتخاب‌شده');city.type='search';city.placeholder='شهر';city.setAttribute('aria-label','شهر');
 for(const [v,t] of [['newest','جدیدترین'],['cheap','ارزان‌ترین'],['expensive','گران‌ترین']]){const o=el('option',t);o.value=v;sortBox.append(o);}sortBox.setAttribute('aria-label','مرتب‌سازی');
 for(const [input,text] of [[min,'حداقل قیمت (تومان)'],[max,'حداکثر قیمت (تومان)']]){input.inputMode='numeric';input.maxLength=28;input.placeholder=text;input.setAttribute('aria-label',text);}
 if(!storefrontId&&!storefrontOnly&&['services','motor','parts','property'].includes(category))for(const [v,t] of (combined?[['all','همه نوع آگهی'],['offer','فروش و ارائه'],['wanted','درخواست خرید و خدمات']]:category==='services'?(marketGroup==='goods'?[['offer','فروش کالا'],['wanted','درخواست خرید کالا']]:[['offer','ارائه خدمات'],['wanted','درخواست خدمات']]):[['offer',category==='property'?'فروش و اجاره':'فروش'],['wanted',category==='property'?'درخواست خرید یا اجاره':'درخواست خرید']])){const b=btn(t,()=>{intent=v;sortBox.value='newest';if(category==='property')fillDeal();refresh();});b.dataset.intent=v;choices.append(b);}
 function fillDeal(){deal.replaceChildren();for(const t of ['همه نوع معاملات',intent==='wanted'?'خرید':'فروش','رهن و اجاره']){const o=el('option',t);o.value=t==='همه نوع معاملات'?'':t;deal.append(o);}priceVisibility();}
 function priceVisibility(){if(category!=='property')return;const show=['فروش','خرید'].includes(deal.value);min.hidden=max.hidden=sortBox.hidden=!show;if(!show){min.value=max.value='';sortBox.value='newest';}}
 controls.append(search);if(!location)controls.append(city);if(category==='property'){deal.setAttribute('aria-label','نوع معامله');propertyType.setAttribute('aria-label','نوع ملک');for(const t of ['همه نوع ملک','آپارتمان','خانه و ویلا','زمین','مغازه و تجاری','اداری','سایر']){const o=el('option',t);o.value=t==='همه نوع ملک'?'':t;propertyType.append(o);}fillDeal();deal.onchange=()=>{priceVisibility();refresh();};propertyType.onchange=refresh;controls.append(deal,propertyType);}if(category==='parts')controls.append(brand,model);if(priced.has(category))controls.append(min,max,sortBox);if(onRegister){const register=btn('＋ ثبت آگهی',()=>onRegister(category,intent,marketGroup));register.dataset.categoryRegister='';controls.append(register);}
 if(category==='property'){restoreBrowseField(deal,initialFilters);restoreBrowseField(propertyType,initialFilters);priceVisibility();}for(const field of [search,city,sortBox,min,max,brand,model])restoreBrowseField(field,initialFilters);
 if(storefrontId){const fold=el('details'),label=el('summary','فیلتر آگهی‌های فروشگاه');fold.className='pelak-store-inventory-filters';fold.append(label,controls);root.replaceChildren(choices,fold,status,grid,more);}else root.replaceChildren(choices,controls,status,grid,more);
 const pager=bindNearEnd(more,load,{observe});
 function paint(){for(const b of choices.children)b.setAttribute('aria-pressed',String(b.dataset.intent===intent));}
 function clearCards(){cards.splice(0).forEach(c=>c.dispose());seen.clear();grid.replaceChildren();}
 function invalidate(){clearTimeout(timer);++epoch;pager.reset(false);}
 function refresh(){closeCategoryDetail();invalidate();offset=0;clearCards();paint();pager.reset();void pager.start();}
 function debounce(){invalidate();timer=setTimeout(refresh,280);}
 for(const input of [search,city,min,max,brand,model])input.addEventListener('input',debounce);sortBox.addEventListener('change',refresh);
 function draw(row,open=false){const card=createCategoryCard(row,{db,onOpen:sourceCard=>openCategoryDetail(row,{db,sourceCard})});annotateGeography(card.node,row,location);grid.append(card.node);cards.push(card);if(open)openCategoryDetail(row,{db});}
 async function load(){const current=epoch,oldOffset=offset,pageSize=marketGroup&&!combined||brand.value||model.value?24:9;status.textContent='در حال دریافت آگهی‌ها…';
  try{const response=await publicCatalogQuery(db,{category,intent,query:search.value,city:city.value,location,sort:sortBox.value,offset:oldOffset,storefrontId,storefrontOnly,minPrice:min.value,maxPrice:max.value,propertyDeal:deal.value,propertyType:propertyType.value,pageSize,marketCombined:combined});if(closed||current!==epoch)return false;
   if(response.error)throw Error('دریافت آگهی‌ها انجام نشد.');const incoming=response.data??[];if(!Array.isArray(incoming)||incoming.some(r=>(combined?!['services','parts'].includes(r.category):r.category!==category)||!['offer','wanted'].includes(r.intent)||(intent!=='all'&&r.intent!==intent)||!uuid.test(String(r.id))))throw Error('پاسخ دسته معتبر نیست.');
   const slice=incoming.slice(0,pageSize);for(const row of slice)if(!seen.has(row.id)&&(!marketGroup||combined||marketGroupForRow(row)===marketGroup)&&(category!=='parts'||matchesPartsCompatibility(row,brand.value,model.value))&&geographicMatch(row,location)!=='outside'){seen.add(row.id);draw(row);}offset=oldOffset+slice.length;status.textContent=seen.size?'':incoming.length>pageSize?'در حال بررسی آگهی‌های بیشتر…':'هنوز آگهی منتشرشده‌ای مطابق جستجو وجود ندارد.';return incoming.length>pageSize;
  }catch(e){if(!closed&&current===epoch)status.textContent=e.message;throw e;}
 }
 paint();if(initialId&&uuid.test(initialId)){
  const current=++epoch;status.textContent='در حال دریافت آگهی…';let q=db.from(table).select(fields).eq('category',category).eq('id',initialId);if(storefrontId&&uuid.test(storefrontId))q=q.eq('storefront_id',storefrontId);if(storefrontOnly)q=q.not('storefront_id','is',null);
  void q.maybeSingle().then(res=>{if(closed||epoch!==current)return;if(res.error||!res.data||res.data.category!==category){status.textContent='آگهی در دسترس نیست.';return;}status.textContent='';draw(res.data,true);}).catch(()=>{if(!closed&&epoch===current)status.textContent='آگهی در دسترس نیست.';});
 }else refresh();
 return ()=>{closeCategoryDetail();closed=true;invalidate();pager.close();clearCards();root.replaceChildren();};
}
