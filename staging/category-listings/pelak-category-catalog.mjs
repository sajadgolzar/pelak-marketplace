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
export function mountCategoryCatalog(root,db,{category,onRegister,storefrontId=null}={}){
 if(!allowed.has(category))throw Error('دستهٔ عمومی معتبر نیست.');
 let intent=category==='car_wanted'?'wanted':'offer',sort='newest',offset=0,epoch=0,closed=false,timer=null,observer=null,rows=[];
 const status=el('p'),controls=el('div'),choices=el('div'),search=el('input'),city=el('input'),sortBox=el('select'),grid=el('div'),more=btn('آگهی‌های بیشتر',()=>void load(true));
 status.setAttribute('role','status');controls.className='pelak-category-catalog-controls';grid.className='pelak-category-catalog-grid';choices.className='pelak-category-subtabs';
 search.type='search';search.placeholder='جستجو در همین دسته';search.setAttribute('aria-label','جستجو در دسته انتخاب‌شده');city.type='search';city.placeholder='شهر';city.setAttribute('aria-label','شهر');
 for(const [v,t] of [['newest','جدیدترین'],['cheap','ارزان‌ترین'],['expensive','گران‌ترین']]){const o=el('option',t);o.value=v;sortBox.append(o);}
 sortBox.setAttribute('aria-label','مرتب‌سازی');const priced=['services','motor','parts','car_wanted'].includes(category);
 if(!storefrontId&&['services','motor','parts'].includes(category)){for(const [v,t] of (category==='services'?[['offer','ارائه خدمات'],['wanted','درخواست خدمات']]:[['offer','فروش'],['wanted','درخواست خرید']])){const b=btn(t,()=>{intent=v;sort='newest';sortBox.value='newest';refresh();});b.dataset.intent=v;choices.append(b);}}
 const register=btn('＋ ثبت آگهی',()=>onRegister?.(category,intent));controls.append(search,city);if(priced)controls.append(sortBox);if(onRegister)controls.append(register);
 root.replaceChildren(choices,controls,status,grid,more);more.hidden=true;
 function paintChoices(){for(const b of choices.children)b.setAttribute('aria-pressed',String(b.dataset.intent===intent));}
 function refresh(){clearTimeout(timer);epoch++;offset=0;rows=[];grid.replaceChildren();more.hidden=true;paintChoices();void load(false);}
 function debounce(){clearTimeout(timer);timer=setTimeout(refresh,280);}
 search.addEventListener('input',debounce);city.addEventListener('input',debounce);sortBox.addEventListener('change',()=>{sort=sortBox.value;refresh();});
 function addImage(card,row){const path=row.photo_paths?.[0];if(!path||!String(path).startsWith(row.id+'/'))return;
  const pic=el('img');pic.alt='عکس آگهی '+row.title;pic.width=320;pic.height=200;pic.decoding='async';pic.loading='lazy';card.prepend(pic);
  const read=async()=>{try{const r=await db.storage.from('pelak-category-photos').createSignedUrl(path,120);if(!closed&&pic.isConnected&&!r.error&&r.data?.signedUrl)pic.src=r.data.signedUrl;else pic.remove();}catch{pic.remove();}};
  if(typeof IntersectionObserver==='function'){observer ||= new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){observer.unobserve(e.target);e.target._load?.();}},{rootMargin:'200px'});pic._load=read;observer.observe(pic);}else void read();
 }
 function draw(row){
  const card=el('article');card.className='pelak-category-catalog-card';const heading=el('h3',row.title),meta=el('p',row.city+' · '+(row.category==='services'?(row.intent==='wanted'?'درخواست خدمات':'ارائه خدمات'):(row.intent==='wanted'?'درخواست خرید':'آگهی فروش')));card.append(heading,meta);const amount=number(row.amount_toman);
  if(amount!==null)card.append(el('strong',(row.intent==='wanted'?'بودجه: ':'قیمت: ')+amount.toLocaleString('fa-IR')+' تومان'));
  addImage(card,row);const d=el('details'),summary=el('summary','مشاهدهٔ آگهی کامل');d.append(summary);let fields={};try{fields=JSON.parse(row.details)}catch{}
  for(const [key,value] of Object.entries(fields).slice(0,12))if(typeof value==='string'&&value.trim())d.append(el('p',key+': '+value));
  if(/^\+98[0-9]{10}$/.test(row.contact_phone??'')){const a=el('a','تماس');a.href='tel:'+row.contact_phone;d.append(a);}card.append(d);grid.append(card);
 }
 async function load(append){
  const current=++epoch,oldOffset=append?offset:0;more.disabled=true;status.textContent='در حال دریافت آگهی‌ها…';
  try{const res=await publicCatalogQuery(db,{category,intent,query:search.value,city:city.value,sort,offset:oldOffset,storefrontId});if(closed||current!==epoch)return;
   if(res.error)throw Error('دریافت آگهی‌ها انجام نشد.');
   const incoming=res.data??[];if(!Array.isArray(incoming)||incoming.some(row=>row.category!==category||row.intent!==intent))throw Error('پاسخ دسته معتبر نیست.');
   if(!append){grid.replaceChildren();rows=[];}
   const slice=incoming.slice(0,9),seen=new Set(rows.map(r=>r.id));for(const row of slice)if(!seen.has(row.id)){seen.add(row.id);rows.push(row);draw(row);}
   offset=oldOffset+slice.length;status.textContent=rows.length?'':'هنوز آگهی منتشرشده‌ای مطابق جستجو وجود ندارد.';more.hidden=incoming.length<=9;
  }catch(e){if(!closed&&current===epoch){status.textContent=e.message;more.hidden=false;more.textContent='تلاش دوباره';}}
  finally{if(!closed&&current===epoch)more.disabled=false;}
 }
 paintChoices();void load(false);
 return ()=>{closed=true;epoch++;clearTimeout(timer);observer?.disconnect();root.replaceChildren();};
}
