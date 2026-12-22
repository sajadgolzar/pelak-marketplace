import {applySearchLocation} from './pelak-all-category-search.mjs';
import {bindNearEnd} from './pelak-near-end.mjs';
import {createCategoryCard} from './pelak-category-card.mjs';
import {mountCategoryCatalog} from './pelak-category-catalog.mjs';
import {tradeGroups,tradeById,findTrades,normalizeTrade} from './pelak-trade-taxonomy.mjs';
const labels=Object.freeze({property:'مشاوران املاک',stay:'اقامتگاه‌ها',motor:'فروشگاه‌های موتورسیکلت',parts:'فروشگاه‌های قطعات',business:'کسب‌وکارها و خدمات'});
const table='pelak_storefront_drafts',pub='pelak_public_category_storefronts';
const select='id,category,trade_key,name,city,neighborhood,description,status,share_verified_phone';
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,action)=>{const x=el('button',label);x.type='button';x.onclick=action;return x;};
function unpack(r){if(r.error)throw new Error(r.error.message==='PELAK_VERIFIED_IR_PHONE_REQUIRED'?'PELAK_VERIFIED_IR_PHONE_REQUIRED':'عملیات انجام نشد. دسترسی یا اطلاعات را بررسی کن.');return r.data;}
function key(k){if(!Object.hasOwn(labels,k))throw new Error('دسته معتبر نیست.');return k;}
function fillTradeSelect(select,q,empty,value=''){
 const ids=new Set(findTrades(q).map(t=>t.id));if(value)ids.add(value);
 const none=el('option',empty);none.value='';select.replaceChildren(none);
 for(const g of tradeGroups){
  const group=el('optgroup');group.label=g.label;
  for(const t of g.trades.filter(x=>ids.has(x.id))){const o=el('option',t.label);o.value=t.id;group.append(o);}
  if(group.children.length)select.append(group);
 }
 select.value=value;
}
const digits=/^\+98[0-9]{10}$/;
export function storefrontAPI(db){
 async function actor(){const id=unpack(await db.auth.getUser())?.user?.id;if(!id)throw new Error('اول وارد حساب پلاک شو.');return id;}
 return {
  async mine(k){const id=await actor();return unpack(await db.from(table).select(select).eq('category',key(k)).eq('owner_id',id).maybeSingle());},
  async save(k,p,id){
   const u=await actor();k=key(k);
   const fields={name:p.name.trim(),city:p.city.trim(),neighborhood:p.neighborhood.trim(),description:p.description.trim(),share_verified_phone:p.consent===true};
   if(k==='business'){if(!Object.hasOwn(tradeById,p.tradeKey))throw new Error('یک رسته را انتخاب کن.');fields.trade_key=p.tradeKey;}
   if(!id)return unpack(await db.from(table).insert({...fields,category:k}).select(select).single());
   const row=unpack(await db.from(table).update(fields).eq('owner_id',u).eq('id',id).eq('category',k).in('status',['draft','returned']).select(select).maybeSingle());
   if(!row)throw new Error('این درخواست فعلاً قابل ویرایش نیست.');return row;
  },
  async send(id){await actor();return unpack(await db.rpc('pelak_storefront_review',{p_id:id,p_return:false}));},
  async return(id){await actor();return unpack(await db.rpc('pelak_storefront_review',{p_id:id,p_return:true}));},
  async counts(){await actor();return Object.fromEntries((unpack(await db.rpc('pelak_storefront_review_count'))??[]).map(r=>[r.category,Number(r.pending_count)]));},
  async pending(k){await this.counts();return unpack(await db.from(table).select(select).eq('category',key(k)).eq('status','pending').order('created_at',{ascending:true}).limit(50))??[];},
  async publish(id,on){await actor();return unpack(await db.rpc('pelak_storefront_publish',{p_id:id,p_publish:on===true}));},
  async directory(k,location){key(k);if(k==='stay')return [];let q=db.from(pub).select('id,name,city,neighborhood,description,contact_phone,trade_key').eq('category',k);if(location)q=applySearchLocation(q,location);return unpack(await q.order('city').order('name').limit(100))??[];},
  async searchDirectory(k,{query='',trade='',city='',offset=0,limit=25,location}={}){key(k);if(k==='stay')return [];const text=String(query??'').trim().slice(0,100);const matches=k==='business'&&text?findTrades(text).slice(0,30).map(t=>t.id):[];if(location?.cities?.length){const term=String(text).normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();let q=applySearchLocation(db.from(pub).select('id,category,name,city,neighborhood,description,contact_phone,trade_key').eq('category',k),location);if(trade)q=q.eq('trade_key',trade);if(term)q=q.or(['name','city','description'].map(f=>f+'.ilike.%'+term+'%').concat(matches.filter(t=>/^[a-z0-9-]+$/.test(t)).map(t=>'trade_key.eq.'+t)).join(','));return unpack(await q.order('city').order('name').order('id').range(offset,offset+limit-1))??[];}return unpack(await db.rpc('pelak_search_storefronts_v1',{p_category:k,p_query:text,p_trade_matches:matches,p_trade:trade,p_city:city,p_offset:offset,p_limit:limit}))??[];}
 };
}
export function mountStorefrontDirectory(root,db,{category,initialStoreId=null,location}){
 const k=key(category),api=storefrontAPI(db),message=el('p'),grid=el('div'),detail=el('section'),registration=el('section'),search=el('input'),city=el('input'),suggestions=el('div');
 let active=true,epoch=0,offset=0,timer=null,cleanup=null,cards=[],inventoryCleanup=null;
 search.type='search';search.placeholder=k==='business'?'جست‌وجوی نام یا رستهٔ کسب‌وکار':'جست‌وجوی نام';search.setAttribute('aria-label','جست‌وجوی کسب‌وکار');
 city.type='search';city.placeholder='شهر (اختیاری)';city.setAttribute('aria-label','شهر');message.setAttribute('role','status');
 suggestions.className='pelak-category-subtabs';suggestions.setAttribute('aria-label','رسته‌های مرتبط');
 const sector=el('select');sector.setAttribute('aria-label','رستهٔ شغلی');fillTradeSelect(sector,'','همهٔ رسته‌ها');
 const more=btn('فروشگاه‌های بیشتر',()=>{});more.onclick=null;const pager=bindNearEnd(more,fetchPage);
 function paintSuggestions(){suggestions.replaceChildren();if(k!=='business'||!search.value.trim()||sector.value)return;for(const t of findTrades(search.value).slice(0,6)){suggestions.append(btn(t.label,()=>{sector.value=t.id;search.value='';reset();}));}}
 function clearCards(){cards.splice(0).forEach(c=>c.dispose());grid.replaceChildren();}
 function openStore(x,card){++epoch;inventoryCleanup?.();inventoryCleanup=null;grid.hidden=true;pager.reset(false);const back=btn('بازگشت به فهرست',()=>{inventoryCleanup?.();inventoryCleanup=null;detail.replaceChildren();if(initialStoreId){initialStoreId=null;reset();}else{grid.hidden=false;pager.reset(more.dataset.available==='1');card?.node.querySelector('button')?.focus();}});
 const heading=el('h3',x.name);heading.tabIndex=-1;
 detail.replaceChildren(back,heading,el('p',[x.city,x.neighborhood,tradeById[x.trade_key]?.label].filter(Boolean).join(' · ')),el('p',x.description));
 if(digits.test(x.contact_phone??'')){const a=el('a','تماس با فروشگاه');a.href='tel:'+x.contact_phone;detail.append(a);}const stock=el('section');detail.append(stock);inventoryCleanup=mountCategoryCatalog(stock,db,{category:k==='business'?'services':k,storefrontId:x.id});heading.focus();}
 function draw(rows){for(const x of rows){let card;card=createCategoryCard({...x,category:k},{db,category:k,store:true,onOpen:()=>openStore(x,card)});cards.push(card);grid.append(card.node);}}
 async function fetchPage(){
  const v=epoch,current=offset;message.textContent='در حال جست‌وجو…';
  try{const rows=await api.searchDirectory(k,{query:search.value,trade:k==='business'?sector.value:'',city:city.value,offset:current,limit:26,location});if(!active||v!==epoch)return false;
   if(current===0){clearCards();detail.replaceChildren();grid.hidden=false;}
   draw(rows.slice(0,25));offset=current+Math.min(rows.length,25);more.dataset.available=rows.length>25?'1':'0';
   message.textContent=grid.children.length?'':'کسب‌وکار مرتبط ثبت و تأیید نشده است.';return rows.length>25;
  }catch(e){if(active&&v===epoch){message.textContent='دریافت کسب‌وکارها انجام نشد.';}throw e;}
 }
 function reset(){inventoryCleanup?.();inventoryCleanup=null;clearTimeout(timer);++epoch;offset=0;clearCards();detail.replaceChildren();grid.hidden=false;pager.reset();paintSuggestions();void pager.start();}
 function debounce(){clearTimeout(timer);epoch++;pager.reset(false);paintSuggestions();timer=setTimeout(reset,260);}
 search.addEventListener('input',debounce);city.addEventListener('input',debounce);sector.addEventListener('change',reset);
 root.replaceChildren(el('h2',labels[k]),btn(k==='property'?'ثبت دفتر مشاور املاک':k==='stay'?'ثبت اقامتگاه':k==='business'?'ثبت کسب‌وکار':'ثبت فروشگاه',()=>{cleanup?.();cleanup=mountStorefrontOwner(registration,db,{category:k});}),search,suggestions,...(!location?[city]:[]),...(k==='business'?[sector]:[]),message,grid,more,detail,registration);
 if(k==='stay')message.textContent='فهرست عمومی این بخش هنوز فعال نیست.';
 else if(initialStoreId&&/^[a-f0-9-]{36}$/i.test(initialStoreId)){const v=++epoch;message.textContent='در حال دریافت فروشگاه…';void db.from(pub).select('id,category,name,city,neighborhood,description,contact_phone,trade_key').eq('id',initialStoreId).eq('category',k).maybeSingle().then(r=>{if(!active||epoch!==v)return;if(r.error||!r.data){message.textContent='فروشگاه در دسترس نیست.';return;}message.textContent='';openStore(r.data,null);}).catch(()=>{if(active)message.textContent='فروشگاه در دسترس نیست.';});}else reset();
 return ()=>{active=false;epoch++;clearTimeout(timer);pager.close();clearCards();inventoryCleanup?.();cleanup?.();root.replaceChildren();};
}
export function mountStorefrontOwner(root,db,{category}){
 const k=key(category),api=storefrontAPI(db),form=el('form'),status=el('p'),controls=el('div');let row,active=true,busy=false;
 const fields={tradeKey:el('select'),name:el('input'),city:el('input'),neighborhood:el('input'),description:el('textarea'),consent:el('input')};
 fields.consent.type='checkbox';fields.name.required=fields.city.required=true;fields.name.minLength=fields.city.minLength=2;
 fields.name.maxLength=100;fields.city.maxLength=80;fields.neighborhood.maxLength=100;fields.description.maxLength=700;
 status.setAttribute('role','status');
 function label(text,a){const l=el('label',text);l.append(a);return l;}
 if(k==='business'){
  const tradeSearch=el('input');tradeSearch.type='search';tradeSearch.placeholder='مثلاً لوله‌کش';
  fields.tradeKey.name='tradeKey';fields.tradeKey.required=true;fillTradeSelect(fields.tradeKey,'','رسته را انتخاب کن');
  tradeSearch.oninput=()=>fillTradeSelect(fields.tradeKey,tradeSearch.value,'رسته را انتخاب کن',fields.tradeKey.value);
  form.append(label('جست‌وجوی رسته',tradeSearch),label('رستهٔ شغلی',fields.tradeKey));
 }
 for(const [a,text] of [['name','نام دفتر یا فروشگاه'],['city','شهر'],['neighborhood','محله'],['description','معرفی کوتاه']])form.append(label(text,fields[a]));
 if(k!=='stay')form.append(label('اجازه می‌دهم بعد از تأیید، شمارهٔ تأییدشدهٔ حسابم نمایش داده شود.',fields.consent));
 const save=el('button','ذخیرهٔ پیش‌نویس');save.type='submit';form.append(save);
 async function doAction(f){if(busy)return;busy=true;try{await f();await refresh();}catch(e){if(active)status.textContent=e.message==='PELAK_VERIFIED_IR_PHONE_REQUIRED'?'پیش‌نویس ذخیره شد؛ برای ارسال، شمارهٔ همراه ایران را در پلاک من تأیید کن.':e.message;}finally{busy=false;}}
 async function refresh(){
  row=await api.mine(k);if(!active)return;
  for(const a of ['name','city','neighborhood','description'])fields[a].value=row?.[a]??'';
  fields.consent.checked=row?.share_verified_phone===true;if(k==='business'){fillTradeSelect(fields.tradeKey,'','رسته را انتخاب کن',row?.trade_key??'');}
  form.hidden=!!row&&!['draft','returned'].includes(row.status);
  status.textContent=row?({draft:'پیش‌نویس',pending:'منتظر بررسی',returned:'برگشت برای اصلاح',approved:'نمایش عمومی فعال است'}[row.status]??''):'';
  controls.replaceChildren();
  if(row&&['draft','returned'].includes(row.status)&&k!=='stay')controls.append(btn('ارسال برای بررسی',()=>void doAction(()=>api.send(row.id))));
  if(row?.status==='approved')controls.append(btn('توقف نمایش عمومی',()=>void doAction(()=>api.publish(row.id,false))));
 }
 form.onsubmit=e=>{e.preventDefault();void doAction(()=>api.save(k,Object.fromEntries(Object.entries(fields).map(([a,i])=>[a,a==='consent'?i.checked:i.value])),row?.id));};
 root.replaceChildren(el('h3','درخواست ثبت'),form,controls,status);window.PelakLocation?.bindCityInput(fields.city);void refresh().catch(error=>{if(active)status.textContent=error.message;});
 return ()=>{active=false;root.replaceChildren();};
}
export function mountStorefrontReview(root,db){
 const api=storefrontAPI(db),nav=el('nav'),status=el('p'),list=el('div');let k='property',epoch=0;
 const controls=Object.fromEntries(Object.keys(labels).map(a=>[a,btn(labels[a],()=>{k=a;void render();})]));
 status.setAttribute('role','status');nav.setAttribute('aria-label','صف ثبت دفتر و فروشگاه');nav.append(...Object.values(controls));
 root.replaceChildren(el('h2','بررسی درخواست دفتر و فروشگاه'),nav,status,list);
 async function render(){const current=++epoch,category=k;list.replaceChildren();
  try{
   const counts=await api.counts();if(current!==epoch)return;
   for(const [a,b] of Object.entries(controls)){b.textContent=labels[a]+(counts[a]?' ('+counts[a].toLocaleString('fa-IR')+')':'');b.setAttribute('aria-pressed',String(a===category));}
   const rows=await api.pending(category);if(current!==epoch)return;status.textContent=rows.length?'':'درخواست منتظر بررسی نیست.';
   list.replaceChildren(...rows.map(x=>{const row=el('article');
    const action=(label,fn)=>btn(label,async ev=>{ev.currentTarget.disabled=true;const b=ev.currentTarget;try{await fn();await render();}catch(e){if(current===epoch){status.textContent=e.message;b.disabled=false;}}});
    row.append(el('strong',x.name),el('p',[x.city,tradeById[x.trade_key]?.label].filter(Boolean).join(' · ')),el('p',x.description),action('برگرداندن برای اصلاح',()=>api.return(x.id)));
    if(category!=='stay'&&!(category==='business'&&tradeById[x.trade_key]?.review))row.append(action('تأیید و نمایش عمومی',()=>api.publish(x.id,true)));
    if(category==='business'&&tradeById[x.trade_key]?.review)row.append(el('p','این رسته نیاز به بررسی جداگانه دارد.'));
    return row;
   }));
  }catch(error){if(current===epoch){status.textContent=error.message;for(const [a,b] of Object.entries(controls))b.textContent=labels[a];}}
 }
 const listener=db.auth.onAuthStateChange?.(()=>{++epoch;list.replaceChildren();for(const [a,b] of Object.entries(controls))b.textContent=labels[a];setTimeout(()=>{if(root.contains(nav))void render();},0);});
 void render();return ()=>{++epoch;listener?.data?.subscription?.unsubscribe?.();root.replaceChildren();};
}
