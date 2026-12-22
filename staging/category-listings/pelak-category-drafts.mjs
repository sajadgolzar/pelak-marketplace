// Staging adapter, using the existing authenticated Supabase client.
// Deliberately never provisions a client or writes to production by itself.
export const categoryLabels = Object.freeze({motor:'موتورسیکلت',parts:'لوازم یدکی',property:'املاک',stay:'اقامت'});
export const categoryFields = Object.freeze({
 motor:['مدل','سال ساخت','کارکرد (کیلومتر)','قیمت (تومان)'],
 parts:['نام قطعه','سازگار با چه خودرویی؟','وضعیت قطعه','قیمت (تومان)'],
 property:['فروش یا رهن‌واجاره','محله','متراژ','قیمت یا ودیعه و اجاره'],
 stay:['نوع اقامتگاه','ظرفیت','تعداد اتاق','قیمت هر شب']
});
const table='pelak_category_listing_drafts';
function exactCategory(key){if(!Object.hasOwn(categoryLabels,key))throw new Error('دستهٔ آگهی معتبر نیست.');return key;}
function tidy(value,min,max){if(typeof value!=='string')throw new Error('ورودی معتبر نیست.');const s=value.trim();if(s.length<min||s.length>max)throw new Error('طول ورودی معتبر نیست.');return s;}
function dataOrThrow(res){if(res.error){const e=new Error('دریافت یا ذخیره انجام نشد. دوباره تلاش کن.'); e.code=res.error.code;throw e;}return res.data;}
export function createCategoryDraftAPI(db){
 if(!db?.auth?.getUser||!db?.from||!db?.rpc)throw new TypeError('An existing Supabase client is required');
 async function owner(){const res=await db.auth.getUser();if(res.error||!res.data?.user?.id)throw new Error('اول وارد حساب پلاک شو.');return res.data.user.id}
 const selected='id,category,title,city,details,status,created_at';
 return Object.freeze({
  async mine(){
   const id=await owner();return dataOrThrow(await db.from(table).select(selected).eq('owner_id',id).order('created_at',{ascending:false}).limit(50))??[];
  },
  async save(category,fields,id){
   const actor=await owner(); const k=exactCategory(category);
   const payload={title:tidy(fields.title,1,100),city:tidy(fields.city,1,80),details:tidy(fields.details??'',0,1500)};
   if(!id)return dataOrThrow(await db.from(table).insert({category:k,...payload}).select(selected).single());
   const row=dataOrThrow(await db.from(table).update(payload).eq('id',id).eq('owner_id',actor).eq('category',k).in('status',['draft','returned']).select(selected).maybeSingle());
   if(!row)throw new Error('این پیش‌نویس قابل ویرایش نیست.');return row;
  },
  async submit(id){await owner();dataOrThrow(await db.rpc('pelak_category_draft_submit',{p_id:id}));},
  async counts(){
   await owner();const rows=dataOrThrow(await db.rpc('pelak_category_review_counts'))??[];
   return Object.fromEntries(Object.keys(categoryLabels).map(k=>[k,Number(rows.find(x=>x.category===k)?.pending_count??0)]));
  },
  async pending(category){
   const k=exactCategory(category);
   // Fail before requesting queue rows if the server doesn't recognize the reviewer.
   await this.counts();
   return dataOrThrow(await db.from(table).select(selected).eq('category',k).eq('status','pending').order('created_at',{ascending:true}).limit(50))??[];
  },
  async returnForEdit(id){await owner();dataOrThrow(await db.rpc('pelak_category_draft_return',{p_id:id}));}
 });
}
const node=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const button=(text,action)=>{const a=node('button',text);a.type='button';a.addEventListener('click',action);return a;};
export function mountCategorySeller(root,db,{category}){
 const k=exactCategory(category),api=createCategoryDraftAPI(db);
 const form=node('form'),list=node('div'),status=node('p'),title=node('input'),city=node('input'),details=Object.fromEntries(categoryFields[k].map(s=>[s,node('input')]));
 let edit=null, busy=false,epoch=0;
 title.required=city.required=true;title.maxLength=100;city.maxLength=80;
 status.setAttribute('role','status');
 function field(c,a){const l=node('label',c);l.append(a);return l;}
 for(const a of Object.values(details))a.maxLength=180;
 const save=node('button','ذخیرهٔ پیش‌نویس');save.type='submit';
 const reset=button('فرم جدید',()=>{edit=null;form.reset();});
 form.append(field('عنوان',title),field('شهر',city),...Object.entries(details).map(([s,a])=>field(s,a)),save,reset);
 async function sync(){
  const v=++epoch;
  try {const rows=(await api.mine()).filter(x=>x.category===k);if(v!==epoch)return;
   list.replaceChildren(...rows.map(x=>{const row=node('article');row.append(node('p',x.title+' · '+({draft:'پیش‌نویس',pending:'منتظر بررسی',returned:'برگشت برای اصلاح'}[x.status]??'')));if(x.status!=='pending'){
    row.append(button('ویرایش',()=>{edit=x.id;title.value=x.title;city.value=x.city;let p={};try{p=JSON.parse(x.details)}catch{}for(const [s,a] of Object.entries(details))a.value=typeof p?.[s]==='string'?p[s]:'';title.focus();}),
      button('ارسال برای بررسی',async()=>{if(busy)return;busy=true;try {await api.submit(x.id);status.textContent='برای بررسی ارسال شد.';await sync();}catch(e){status.textContent=e.message;}finally{busy=false;}}));
   }return row;}));
  }catch(e){if(v===epoch){list.replaceChildren();status.textContent=e.message;}}
 }
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;busy=true;save.disabled=true;
  try{await api.save(k,{title:title.value,city:city.value,details:JSON.stringify(Object.fromEntries(Object.entries(details).map(([s,a])=>[s,a.value.trim()])))},edit);edit=null;form.reset();status.textContent='پیش‌نویس ذخیره شد.';await sync();}
  catch(e){status.textContent=e.message;}finally{busy=false;save.disabled=false;}
 });
 root.replaceChildren(node('h2','ثبت آگهی '+categoryLabels[k]),form,status,list);void sync();
 return ()=>{++epoch;root.replaceChildren();};
}
export function mountCategoryReview(root,db){
 const api=createCategoryDraftAPI(db),tabs=node('nav'),list=node('div'),status=node('p');status.setAttribute('role','status');
 let active='motor',epoch=0;
 const buttons=Object.fromEntries(Object.keys(categoryLabels).map(k=>[k,button(categoryLabels[k],()=>{active=k;void sync();})]));
 tabs.setAttribute('aria-label','صف‌های دسته‌های تازه');tabs.append(...Object.values(buttons));
 async function sync(){
  const v=++epoch,k=active;list.replaceChildren();
  try{
   const counts=await api.counts();if(v!==epoch)return;
   for(const [a,b] of Object.entries(buttons)){
    b.textContent=categoryLabels[a]+(counts[a]?' ('+counts[a].toLocaleString('fa-IR')+')':'');
    b.setAttribute('aria-pressed',String(a===k));
   }
   const rows=await api.pending(k);if(v!==epoch)return;
   status.textContent=rows.length===0?'آگهی جدیدی منتظر بررسی نیست.':counts[k]>rows.length?'۵۰ آگهی اول نمایش داده شده‌اند.':'';
   list.replaceChildren(...rows.map(x=>{const row=node('article');const review=node('pre',x.details);const a=button('برگرداندن برای اصلاح',async()=>{a.disabled=true;try{await api.returnForEdit(x.id);await sync();}catch(e){status.textContent=e.message;a.disabled=false;}});row.append(node('strong',x.title),node('p',x.city),review,a);return row;}));
  }catch(e){if(v===epoch){for(const [a,b] of Object.entries(buttons))b.textContent=categoryLabels[a];status.textContent=e.message;}}
 }
 root.replaceChildren(node('h2','صف بررسی دسته‌های تازه'),tabs,status,list);
 const listener=db.auth.onAuthStateChange?.(()=>{++epoch;list.replaceChildren();for(const [k,b] of Object.entries(buttons))b.textContent=categoryLabels[k];setTimeout(()=>{if(root.contains(tabs))void sync();},0);});
 void sync();return ()=>{++epoch;listener?.data?.subscription?.unsubscribe?.();root.replaceChildren();};
}
