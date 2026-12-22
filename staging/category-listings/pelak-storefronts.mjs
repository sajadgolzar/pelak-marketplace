import {tradeGroups,tradeById,findTrades,normalizeTrade} from './pelak-trade-taxonomy.mjs';
const labels=Object.freeze({property:'مشاوران املاک',stay:'اقامتگاه‌ها',motor:'فروشگاه‌های موتورسیکلت',parts:'فروشگاه‌های قطعات',business:'کسب‌وکارها و خدمات'});
const table='pelak_storefront_drafts',pub='pelak_public_category_storefronts';
const select='id,category,trade_key,name,city,neighborhood,description,status,share_verified_phone';
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const btn=(label,action)=>{const x=el('button',label);x.type='button';x.onclick=action;return x;};
function unpack(r){if(r.error)throw new Error('عملیات انجام نشد. دسترسی یا اطلاعات را بررسی کن.');return r.data;}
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
  async directory(k){key(k);if(['property','stay'].includes(k))return [];return unpack(await db.from(pub).select('id,name,city,neighborhood,description,contact_phone,trade_key').eq('category',k).order('city').order('name').limit(100))??[];}
 };
}
export function mountStorefrontDirectory(root,db,{category}){
 const k=key(category),api=storefrontAPI(db),message=el('p'),grid=el('div'),detail=el('section'),registration=el('section'),search=el('input'),city=el('select');
 let rows=[],active=true;
 search.type='search';search.placeholder=k==='business'?'جست‌وجوی نام یا رسته':'جست‌وجوی نام';search.setAttribute('aria-label','جست‌وجوی نام');
 city.setAttribute('aria-label','شهر');message.setAttribute('role','status');
 const sector=el('select');sector.setAttribute('aria-label','رستهٔ شغلی');
 fillTradeSelect(sector,'','همهٔ رسته‌ها');
 const draw=()=>{const q=normalizeTrade(search.value), matches=new Set(k==='business'?findTrades(search.value).map(t=>t.id):[]);
  const hits=rows.filter(x=>(!q||normalizeTrade(x.name).includes(q)||matches.has(x.trade_key))&&(!city.value||x.city===city.value)&&(!sector.value||sector.value===x.trade_key));
  grid.replaceChildren(...hits.map(x=>btn([x.name,x.city,tradeById[x.trade_key]?.label].filter(Boolean).join(' · '),()=>{
   grid.hidden=true;const back=btn('بازگشت به فهرست',()=>{detail.replaceChildren();grid.hidden=false;grid.querySelector('button')?.focus();});
   const heading=el('h3',x.name);heading.tabIndex=-1;
   detail.replaceChildren(back,heading,el('p',[x.city,x.neighborhood,tradeById[x.trade_key]?.label].filter(Boolean).join(' · ')),el('p',x.description));
   if(digits.test(x.contact_phone??'')){const a=el('a','تماس با فروشگاه');a.href='tel:'+x.contact_phone;detail.append(a);}
   heading.focus();
  })));
  message.textContent=hits.length?'':['property','stay'].includes(k)?'فهرست عمومی این بخش هنوز فعال نیست.':'فروشگاهی برای نمایش پیدا نشد.';
 };
 search.oninput=draw;city.onchange=draw;sector.onchange=draw;
 let cleanup;
 root.replaceChildren(el('h2',labels[k]),btn(k==='property'?'ثبت دفتر مشاور املاک':k==='stay'?'ثبت اقامتگاه':k==='business'?'ثبت کسب‌وکار':'ثبت فروشگاه',()=>{cleanup?.();cleanup=mountStorefrontOwner(registration,db,{category:k});}),search,city,...(k==='business'?[sector]:[]),message,grid,detail,registration);
 api.directory(k).then(ret=>{if(!active)return;rows=ret;const o=el('option','همهٔ شهرها');o.value='';city.replaceChildren(o,...[...new Set(rows.map(x=>x.city))].map(x=>{const a=el('option',x);a.value=x;return a;}));draw();}).catch(error=>{if(active)message.textContent=error.message;});
 return ()=>{active=false;cleanup?.();root.replaceChildren();};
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
 if(!['property','stay'].includes(k))form.append(label('اجازه می‌دهم بعد از تأیید، شمارهٔ تأییدشدهٔ حسابم نمایش داده شود.',fields.consent));
 const save=el('button','ذخیرهٔ پیش‌نویس');save.type='submit';form.append(save);
 async function doAction(f){if(busy)return;busy=true;try{await f();await refresh();}catch(e){if(active)status.textContent=e.message;}finally{busy=false;}}
 async function refresh(){
  row=await api.mine(k);if(!active)return;
  for(const a of ['name','city','neighborhood','description'])fields[a].value=row?.[a]??'';
  fields.consent.checked=row?.share_verified_phone===true;if(k==='business'){fillTradeSelect(fields.tradeKey,'','رسته را انتخاب کن',row?.trade_key??'');}
  form.hidden=!!row&&!['draft','returned'].includes(row.status);
  status.textContent=row?({draft:'پیش‌نویس',pending:'منتظر بررسی',returned:'برگشت برای اصلاح',approved:'نمایش عمومی فعال است'}[row.status]??''):'';
  controls.replaceChildren();
  if(row&&['draft','returned'].includes(row.status))controls.append(btn('ارسال برای بررسی',()=>void doAction(()=>api.send(row.id))));
  if(row?.status==='approved')controls.append(btn('توقف نمایش عمومی',()=>void doAction(()=>api.publish(row.id,false))));
 }
 form.onsubmit=e=>{e.preventDefault();void doAction(()=>api.save(k,Object.fromEntries(Object.entries(fields).map(([a,i])=>[a,a==='consent'?i.checked:i.value])),row?.id));};
 root.replaceChildren(el('h3','درخواست ثبت'),form,controls,status);void refresh().catch(error=>{if(active)status.textContent=error.message;});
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
    if(!['property','stay'].includes(category)&&!(category==='business'&&tradeById[x.trade_key]?.review))row.append(action('تأیید و نمایش عمومی',()=>api.publish(x.id,true)));
    if(category==='business'&&tradeById[x.trade_key]?.review)row.append(el('p','این رسته نیاز به بررسی جداگانه دارد.'));
    return row;
   }));
  }catch(error){if(current===epoch){status.textContent=error.message;for(const [a,b] of Object.entries(controls))b.textContent=labels[a];}}
 }
 const listener=db.auth.onAuthStateChange?.(()=>{++epoch;list.replaceChildren();for(const [a,b] of Object.entries(controls))b.textContent=labels[a];setTimeout(()=>{if(root.contains(nav))void render();},0);});
 void render();return ()=>{++epoch;listener?.data?.subscription?.unsubscribe?.();root.replaceChildren();};
}
