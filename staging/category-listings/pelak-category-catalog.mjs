import {createCategoryCard} from './pelak-category-card.mjs';
const table='pelak_category_public_listings',fields='id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,published_at,expires_at,storefront_id';
const allowed=new Set(['services','motor','parts','car_wanted','newspaper','jobs','lost_items','lost_documents','roommates']);
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,fn)=>{const x=el('button',label);x.type='button';x.onclick=fn;return x;};
const safeSearch=value=>String(value??'').normalize('NFKC').replace(/[%_*\\]/g,' ').trim().slice(0,100);
const number=value=>Number.isFinite(Number(value))&&value!==null&&value!==''?Number(value):null;
export function publicCatalogQuery(db,{category,intent='offer',query='',city='',sort='newest',offset=0,storefrontId=null}={}){
 if(!allowed.has(category))throw Error('این دسته برای انتشار فعال نیست.');
 if(category==='car_wanted')intent='wanted';
 if(!['offer','wanted'].includes(intent)||!['newest','cheap','expensive'].includes(sort)||!Number.isInteger(offset)||offset<0)throw Error('درخواست جست‌وجو معتبر نیست.');
 let q=db.from(table).select(fields).eq('category',category).eq('intent',intent);
 if(storefrontId!==null){if(!/^[a-f0-9-]{36}$/i.test(storefrontId))throw Error('شناسهٔ فروشگاه معتبر نیست.');q=q.eq('storefront_id',storefrontId);}
 if(safeSearch(query))q=q.ilike('title','%'+safeSearch(query)+'%');
 if(safeSearch(city))q=q.ilike('city','%'+safeSearch(city)+'%');
 if(sort!=='newest')q=q.order('amount_toman',{ascending:sort==='cheap',nullsFirst:false});
 return q.order('published_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+9);
}
export function mountCategoryCatalog(root,db,{category,onRegister,storefrontId=null,initialId=null}={}){
 if(!allowed.has(category))throw Error('دستهٔ عمومی معتبر نیست.');
 let intent=category==='car_wanted'?'wanted':'offer',sort='newest',offset=0,epoch=0,closed=false,timer=null,observer=null,rows=[],cards=[];
 const status=el('p'),controls=el('div'),choices=el('div'),search=el('input'),city=el('input'),sortBox=el('select'),grid=el('div'),more=btn('آگهی‌های بیشتر',()=>void load(true));
 status.setAttribute('role','status');controls.className='pelak-category-catalog-controls';grid.className='pelak-category-catalog-grid';choices.className='pelak-category-subtabs';
 search.type='search';search.placeholder='جستجو در همین دسته';search.setAttribute('aria-label','جستجو در دسته انتخاب‌شده');city.type='search';city.placeholder='شهر';city.setAttribute('aria-label','شهر');
 for(const [v,t] of [['newest','جدیدترین'],['cheap','ارزان‌ترین'],['expensive','گران‌ترین']]){const o=el('option',t);o.value=v;sortBox.append(o);}
 sortBox.setAttribute('aria-label','مرتب‌سازی');const priced=['services','motor','parts','car_wanted'].includes(category);
 if(!storefrontId&&['services','motor','parts'].includes(category)){for(const [v,t] of (category==='services'?[['offer','ارائه خدمات'],['wanted','درخواست خدمات']]:[['offer','فروش'],['wanted','درخواست خرید']])){const b=btn(t,()=>{intent=v;sort='newest';sortBox.value='newest';refresh();});b.dataset.intent=v;choices.append(b);}}
 const register=btn('＋ ثبت آگهی',()=>onRegister?.(category,intent));controls.append(search,city);if(priced)controls.append(sortBox);if(onRegister)controls.append(register);
 root.replaceChildren(choices,controls,status,grid,more);more.hidden=true;
 function paintChoices(){for(const b of choices.children)b.setAttribute('aria-pressed',String(b.dataset.intent===intent));}
 function clearCards(){cards.splice(0).forEach(c=>c.dispose());grid.replaceChildren();}
 function refresh(){clearTimeout(timer);epoch++;offset=0;rows=[];clearCards();more.hidden=true;paintChoices();
 if(initialId&&/^[0-9a-f-]{36}$/i.test(initialId)){
  const current=++epoch;status.textContent='در حال دریافت آگهی…';
  void db.from(table).select(fields).eq('category',category).eq('id',initialId).maybeSingle().then(res=>{if(closed||epoch!==current)return;if(res.error||!res.data||res.data.category!==category){status.textContent='آگهی در دسترس نیست.';return;}status.textContent='';draw(res.data,true);}).catch(()=>{if(!closed)status.textContent='آگهی در دسترس نیست.';});
 }else void load(false);}
 function debounce(){clearTimeout(timer);timer=setTimeout(refresh,280);}
 search.addEventListener('input',debounce);city.addEventListener('input',debounce);sortBox.addEventListener('change',()=>{sort=sortBox.value;refresh();});
 function draw(row,open=false){
 const details=el('details'),summary=el('summary','جزئیات آگهی');details.append(summary);let props={};try{props=JSON.parse(row.details)}catch{}
 for(const [key,value] of Object.entries(props).slice(0,12))if(typeof value==='string'&&value.trim())details.append(el('p',key+': '+value));
 const card=createCategoryCard(row,{db,onOpen:()=>{details.open=!details.open;if(details.open)details.scrollIntoView({block:'nearest'});}});
 details.open=open;card.node.append(details);grid.append(card.node);cards.push(card);
 }
 async function load(append){
  const current=++epoch,oldOffset=append?offset:0;more.disabled=true;status.textContent='در حال دریافت آگهی‌ها…';
  try{const res=await publicCatalogQuery(db,{category,intent,query:search.value,city:city.value,sort,offset:oldOffset,storefrontId});if(closed||current!==epoch)return;
   if(res.error)throw Error('دریافت آگهی‌ها انجام نشد.');
   const incoming=res.data??[];if(!Array.isArray(incoming)||incoming.some(row=>row.category!==category||row.intent!==intent))throw Error('پاسخ دسته معتبر نیست.');
   if(!append){clearCards();rows=[];}
   const slice=incoming.slice(0,9),seen=new Set(rows.map(r=>r.id));for(const row of slice)if(!seen.has(row.id)){seen.add(row.id);rows.push(row);draw(row);}
   offset=oldOffset+slice.length;status.textContent=rows.length?'':'هنوز آگهی منتشرشده‌ای مطابق جستجو وجود ندارد.';more.hidden=incoming.length<=9;
  }catch(e){if(!closed&&current===epoch){status.textContent=e.message;more.hidden=false;more.textContent='تلاش دوباره';}}
  finally{if(!closed&&current===epoch)more.disabled=false;}
 }
 paintChoices();
 if(initialId&&/^[0-9a-f-]{36}$/i.test(initialId)){
  const current=++epoch;status.textContent='در حال دریافت آگهی…';
  void db.from(table).select(fields).eq('category',category).eq('id',initialId).maybeSingle().then(res=>{if(closed||epoch!==current)return;if(res.error||!res.data||res.data.category!==category){status.textContent='آگهی در دسترس نیست.';return;}status.textContent='';draw(res.data,true);}).catch(()=>{if(!closed)status.textContent='آگهی در دسترس نیست.';});
 }else void load(false);
 return ()=>{closed=true;epoch++;clearTimeout(timer);observer?.disconnect();clearCards();root.replaceChildren();};
}
