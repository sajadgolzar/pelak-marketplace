import {tradeGroups} from './pelak-trade-taxonomy.mjs';
import { createCategoryMediaAPI } from './pelak-category-media.mjs';
// Staging adapter, using the existing authenticated Supabase client.
// Deliberately never provisions a client or writes to production by itself.
export const categoryLabels = Object.freeze({services:'آگهی خدماتی',car_wanted:'درخواست خرید خودرو',motor:'موتورسیکلت',parts:'لوازم یدکی',property:'املاک',stay:'اقامت',newspaper:'آگهی روزنامه‌ای',jobs:'فرصت‌های شغلی',lost_items:'گمشده و پیداشده',lost_documents:'مدارک مفقودی',roommates:'هم‌خانه'});
export const categoryFields = Object.freeze({
 services:['رستهٔ شغلی','شرح خدمات','محدودهٔ خدمت'],
 car_wanted:['برند و مدل موردنظر','حدود سال ساخت','توضیحات'],
 motor:['مدل','سال ساخت','کارکرد (کیلومتر)','قیمت (تومان)'],
 parts:['نام قطعه','سازگار با چه خودرویی؟','وضعیت قطعه','قیمت (تومان)'],
 property:['فروش یا رهن‌واجاره','محله','متراژ','قیمت یا ودیعه و اجاره'],
 stay:['نوع اقامتگاه','ظرفیت','تعداد اتاق','قیمت هر شب'],
 newspaper:['متن آگهی'],
 jobs:['نام کارفرما','رستهٔ شغلی','نوع همکاری','شیوهٔ کار','شرح موقعیت'],
 lost_items:['وضعیت','نوع وسیله','محدودهٔ تقریبی','توضیحات'],
 lost_documents:['نوع مدرک','محدودهٔ تقریبی','توضیحات'],
 roommates:['نوع درخواست','محلهٔ تقریبی','سهم ماهانه (تومان)','توضیحات']
});
const table='pelak_category_listing_drafts';
function exactCategory(key){if(!Object.hasOwn(categoryLabels,key))throw new Error('دستهٔ آگهی معتبر نیست.');return key;}
function tidy(value,min,max){if(typeof value!=='string')throw new Error('ورودی معتبر نیست.');const s=value.trim();if(s.length<min||s.length>max)throw new Error('طول ورودی معتبر نیست.');return s;}
function dataOrThrow(res){if(res.error){const e=new Error('دریافت یا ذخیره انجام نشد. دوباره تلاش کن.'); e.code=res.error.code;throw e;}return res.data;}
export function createCategoryDraftAPI(db,{mediaEnabled=false}={}){
 if(!db?.auth?.getUser||!db?.from||!db?.rpc)throw new TypeError('An existing Supabase client is required');
 async function owner(){const res=await db.auth.getUser();if(res.error||!res.data?.user?.id)throw new Error('اول وارد حساب پلاک شو.');return res.data.user.id}
 const selected='id,category,title,city,details,status,created_at,intent,amount_toman'+(mediaEnabled?',photo_paths,share_verified_phone':'');
 return Object.freeze({
  async mine(category){
   const id=await owner();let query=db.from(table).select(selected).eq('owner_id',id);
   if(category!==undefined)query=query.eq('category',exactCategory(category));
   return dataOrThrow(await query.order('created_at',{ascending:false}).limit(50))??[];
  },
  async save(category,fields,id){
   const actor=await owner(); const k=exactCategory(category);
   const payload={title:tidy(fields.title,1,100),city:tidy(fields.city,1,80),details:tidy(fields.details??'',0,1500),intent:fields.intent==='wanted'?'wanted':'offer',amount_toman:fields.amount??null};if(mediaEnabled)payload.share_verified_phone=fields.shareVerifiedPhone===true;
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
export function mountCategorySeller(root,db,{category,mediaEnabled=false,initialIntent='offer'}){
 const k=exactCategory(category),api=createCategoryDraftAPI(db,{mediaEnabled}),media=mediaEnabled?createCategoryMediaAPI(db):null;
 const community=['lost_items','lost_documents','roommates'].includes(k);
 const mediaFields=media&&k!=='lost_documents';
 const canWant=['services','car_wanted','motor','parts','property','stay'].includes(k);
 const draftField=s=>{
  const choices={'نوع همکاری':['تمام‌وقت','پاره‌وقت','پروژه‌ای','کارآموزی'],'شیوهٔ کار':['حضوری','دورکاری','ترکیبی'],'وضعیت':['گمشده','پیداشده'],'نوع مدرک':['مدرک هویتی','مدرک خودرو','مدرک تحصیلی','سایر مدارک'],'نوع درخواست':['دنبال هم‌خانه‌ام','دنبال اتاق در خانهٔ مشترک هستم']};
  const add=(parent,value,label=value)=>{const a=node('option',label);a.value=value;parent.append(a);};
  if((k==='jobs'||k==='services'||community)&&(choices[s]||s==='رستهٔ شغلی')){
   const select=node('select');select.required=true;add(select,'','انتخاب کن');
   if(choices[s])choices[s].forEach(x=>add(select,x));
   else tradeGroups.forEach(g=>{const group=node('optgroup');group.label=g.label;g.trades.forEach(t=>add(group,t.id,t.label));select.append(group);});
   return select;
  }
  const input=node(k==='newspaper'||s==='شرح موقعیت'||s==='شرح خدمات'||s==='توضیحات'?'textarea':'input');
  if(k==='newspaper'||k==='jobs'||(k==='services'&&s==='شرح خدمات')||(community&&!['محدودهٔ تقریبی','سهم ماهانه (تومان)'].includes(s)))input.required=true;
  input.maxLength=k==='newspaper'?1300:s==='شرح موقعیت'||s==='شرح خدمات'?1100:s==='توضیحات'?950:(k==='jobs'||community)?80:180;
  if(k==='newspaper'||s==='شرح موقعیت'||s==='شرح خدمات'||s==='توضیحات'){input.minLength=8;input.rows=6;}
  return input;
 };
 const form=node('form'),list=node('div'),status=node('p'),title=node('input'),city=node('input'),detailBox=node('div'),intent=node('select'),amount=node('input');
 const isPriced=canWant;
 const buyerFields={services:categoryFields.services,car_wanted:categoryFields.car_wanted,motor:['مدل موردنظر','حدود سال ساخت','توضیحات'],parts:['نام قطعه','سازگار با چه خودرویی؟','وضعیت موردنظر','توضیحات'],property:['نوع درخواست خرید یا اجاره','محله','متراژ موردنظر','توضیحات'],stay:['نوع اقامتگاه','ظرفیت','تاریخ مدنظر','توضیحات']};
 const offerFields=categoryFields[k].filter(name=>!(isPriced&&/قیمت|ودیعه/.test(name)));
 let details={};
 for(const [v,t] of (k==='car_wanted'?[['wanted','خریدارم']] :k==='services'?[['offer','ارائه‌دهنده خدماتم'],['wanted','درخواست خدمات دارم']]:[['offer','فروشنده‌ام'],['wanted','خریدارم']])){const o=node('option',t);o.value=v;intent.append(o);}
 intent.value=k==='car_wanted'||initialIntent==='wanted'?'wanted':'offer';
 if(!canWant)intent.value='offer';
 amount.inputMode='numeric';amount.placeholder='تومان';amount.maxLength=20;
 const amountLabel=node('label');const amountText=node('span');amountLabel.append(amountText,amount);
 function paintFields(values={}){
  details=Object.fromEntries((canWant&&intent.value==='wanted'?buyerFields[k]:offerFields).map(s=>[s,draftField(s)]));
  detailBox.replaceChildren(...Object.entries(details).map(([s,a])=>{a.value=typeof values[s]==='string'?values[s]:'';return field(s,a);}));
  amountText.textContent=intent.value==='wanted'?'حداکثر بودجه (تومان، اختیاری)':k==='services'?'دستمزد تقریبی (تومان، اختیاری)':'قیمت پیشنهادی (تومان، اختیاری)';
  amountLabel.hidden=!isPriced;
 }
 function parseAmount(v){const digits=String(v).replace(/[۰-۹٠-٩]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.includes(d)?'۰۱۲۳۴۵۶۷۸۹'.indexOf(d):'٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٬,\s]/g,'');if(!digits)return null;if(!/^\d{1,16}$/.test(digits)||!Number.isSafeInteger(Number(digits)))throw Error('مبلغ را به تومان و فقط با عدد وارد کن.');return Number(digits);}
 
 let edit=null,busy=false,epoch=0,photos=[];
 const consent=node('input');consent.type='checkbox';
 const picture=node('input');picture.type='file';picture.accept='image/jpeg,image/png,image/webp';
 const photoPanel=node('div');
 title.required=city.required=true;title.maxLength=100;city.maxLength=80;
 status.setAttribute('role','status');
 function field(c,a){const l=node('label',c);l.append(a);return l;}

 const save=node('button','ذخیرهٔ پیش‌نویس');save.type='submit';
 const preview=node('section');preview.hidden=true;preview.setAttribute('aria-label','پیش‌نمایش آگهی');
 const submissionCategories=new Set(['services','car_wanted','motor','parts','newspaper','jobs','lost_items','lost_documents','roommates']);
 const previewButton=button('پیش‌نمایش و ارسال',showPreview);
 function closePreview(){preview.hidden=true;preview.replaceChildren();}
 function resetForm(){
  edit=null;photos=[];form.reset();intent.value=k==='car_wanted'||initialIntent==='wanted'?'wanted':'offer';
  closePreview();paintFields();paintPhotos();
 }
 const reset=button('فرم جدید',()=>{if(!busy)resetForm();});
 function readFields(){return {title:title.value.trim(),city:city.value.trim(),shareVerifiedPhone:consent.checked,intent:canWant?intent.value:'offer',amount:isPriced?parseAmount(amount.value):null,details:JSON.stringify(Object.fromEntries(Object.entries(details).map(([name,input])=>[name,input.value.trim()]))) };}
 async function saveCurrent(fields){
  const row=await api.save(k,fields,edit);
  edit=row.id;photos=row.photo_paths??[];paintPhotos();
  return row;
 }
 function showPreview(){
  if(!media||!submissionCategories.has(k)||busy||!form.reportValidity())return;
  let fields;
  try{
   fields=readFields();
   if(!fields.title||!fields.city)throw Error('عنوان و شهر را وارد کن.');
   if(!fields.shareVerifiedPhone)throw Error('برای ارسال، اجازهٔ نمایش شمارهٔ تأییدشده را فعال کن.');
   if(fields.intent==='offer'&&!['services','jobs','lost_items','lost_documents','roommates'].includes(k)&&!photos.length)throw Error('پیش‌نویس را ذخیره و دست‌کم یک عکس اضافه کن.');
  }catch(e){status.textContent=e.message;return;}
  status.textContent='';
  const send=button('ارسال برای بررسی',async()=>{
   if(busy||preview.hidden)return;busy=true;send.disabled=true;save.disabled=true;previewButton.disabled=true;
   try{
    const row=await saveCurrent(fields);
    await api.submit(row.id);
    resetForm();status.textContent='آگهی برای بررسی ارسال شد. وضعیت را همین‌جا ببین.';await sync();
   }catch(e){status.textContent=e.message;await sync();}
   finally{busy=false;send.disabled=false;save.disabled=false;previewButton.disabled=false;}
  });
  const back=button('برگشت به ویرایش',()=>{if(!busy){closePreview();title.focus();}});
  const heading=node('h3','پیش‌نمایش آگهی');heading.tabIndex=-1;
  preview.replaceChildren(heading,node('strong',fields.title),node('p',fields.city+' · '+(fields.intent==='wanted'?'درخواست':'آگهی')+' · '+photos.length+' عکس'));
  if(fields.amount!==null)preview.append(node('p',fields.amount.toLocaleString('fa-IR')+' تومان'));
  for(const [name,value] of Object.entries(JSON.parse(fields.details)))if(value)preview.append(node('p',name+': '+value));
  preview.append(back,send);preview.hidden=false;heading.focus();
 }
 form.addEventListener('input',closePreview);
 form.addEventListener('change',closePreview);
 if(canWant)form.append(field('نوع آگهی',intent));form.append(field(k==='newspaper'?'تیتر آگهی':k==='jobs'?'عنوان موقعیت شغلی':'عنوان',title),field('شهر',city),detailBox,amountLabel);intent.addEventListener('change',()=>{paintFields();paintPhotos();});paintFields();
 if(media && ['services','car_wanted','motor','parts','newspaper','jobs','lost_items','lost_documents','roommates'].includes(k))form.append(field('اجازه می‌دهم شمارهٔ تأییدشدهٔ حسابم بعد از تأیید آگهی به خریدار نمایش داده شود.',consent));
 if(k==='lost_documents')form.append(node('p','عکس مدرک، شمارهٔ شناسایی و نشانی دقیق را وارد نکن. این آگهی جایگزین اعلام رسمی نیست.'));
 if(k==='roommates')form.append(node('p','برای یافتن هم‌خانه؛ آگهی اجارهٔ مستقل در بخش املاک ثبت می‌شود.'));
 if(mediaFields)form.append(photoPanel);form.append(save);if(media&&submissionCategories.has(k))form.append(previewButton);form.append(reset);
 function paintPhotos(){
  if(!mediaFields)return;
  photoPanel.replaceChildren(node('p',intent.value==='wanted'||k==='services'?'عکس اختیاری است؛ '+photos.length+' عکس پیوست':edit?'عکس‌های پیوست: '+photos.length:'برای افزودن عکس اول پیش‌نویس را ذخیره کن.'));
  if(!edit)return;
  photoPanel.append(field('افزودن عکس',picture),...photos.map((path,i)=>{const a=button('حذف عکس '+(i+1),async()=>{
   if(busy)return;closePreview();busy=true;try{photos=await media.remove(edit,path);paintPhotos();await sync();}catch(e){status.textContent=e.message;}finally{busy=false;}
  });return a;}));
 }
 picture.addEventListener('change',async()=>{if(!mediaFields||!edit||busy||!picture.files?.[0])return;busy=true;picture.disabled=true;
  try{photos=await media.upload(edit,picture.files[0]);paintPhotos();status.textContent='عکس اضافه شد.';await sync();}catch(e){status.textContent=e.message;}finally{picture.value='';picture.disabled=false;busy=false;}
 });
 paintPhotos();
 async function sync(){
  const v=++epoch;
  try {const rows=await api.mine(k);if(v!==epoch)return;
   list.replaceChildren(...rows.map(x=>{const row=node('article');row.append(node('p',x.title+' · '+(x.intent==='wanted'?'خریدار · ':'')+({draft:'پیش‌نویس',pending:'منتظر بررسی',returned:'برگشت برای اصلاح',approved:'منتشرشده',sold:'فروخته‌شده / تکمیل‌شده'}[x.status]??'')));if(x.status==='approved'&&media){row.append(button(x.intent==='wanted'||k==='services'?'درخواست تکمیل شد':'فروخته شد',async()=>{if(busy)return;busy=true;try{await dataOrThrow(await db.rpc('pelak_category_mark_sold',{p_id:x.id}));status.textContent='آگهی از نمایش عمومی خارج شد.';await sync();}catch(e){status.textContent=e.message;}finally{busy=false;}}),button('برداشتن آگهی از نمایش عمومی',async()=>{if(busy)return;busy=true;try{await media.withdraw(x.id);status.textContent='نمایش عمومی متوقف شد.';await sync();}catch(e){status.textContent=e.message;}finally{busy=false;}}));}
   if(['draft','returned'].includes(x.status)){
    row.append(button('ویرایش و ادامه',()=>{if(busy)return;closePreview();edit=x.id;photos=x.photo_paths??[];consent.checked=x.share_verified_phone===true;intent.value=x.intent??'offer';amount.value=x.amount_toman??'';title.value=x.title;city.value=x.city;let p={};try{p=JSON.parse(x.details)}catch{}paintFields(p);paintPhotos();title.focus();}));
   }return row;}));
  }catch(e){if(v===epoch){list.replaceChildren();status.textContent=e.message;}}
 }
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;busy=true;save.disabled=true;
  try{closePreview();await saveCurrent(readFields());if(!media)resetForm();status.textContent='پیش‌نویس ذخیره شد.';await sync();}
  catch(e){status.textContent=e.message;}finally{busy=false;save.disabled=false;}
 });
 root.replaceChildren(node('h2','ثبت آگهی '+categoryLabels[k]),form,preview,status,list);window.PelakLocation?.bindCityInput(city);void sync();
 return ()=>{++epoch;root.replaceChildren();};
}
export function mountCategoryReview(root,db,{mediaEnabled=false}={}){
 const api=createCategoryDraftAPI(db,{mediaEnabled}),media=mediaEnabled?createCategoryMediaAPI(db):null,tabs=node('nav'),list=node('div'),status=node('p');status.setAttribute('role','status');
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
   list.replaceChildren(...rows.map(x=>{const row=node('article');const review=node('pre',x.details);const a=button('برگرداندن برای اصلاح',async()=>{a.disabled=true;try{await api.returnForEdit(x.id);await sync();}catch(e){status.textContent=e.message;a.disabled=false;}});row.append(node('strong',x.title),node('p',x.city),review,a);
    if(media){
     const preview=node('div');row.append(preview);
     for(const path of (x.photo_paths??[]).slice(0,8))media.preview(path,x.id).then(url=>{if(v!==epoch)return;const img=node('img');img.src=url;img.alt='عکس پیوست';img.width=120;img.loading='lazy';preview.append(img);}).catch(()=>{});
     if(['services','car_wanted','motor','parts','newspaper','jobs','lost_items','lost_documents','roommates'].includes(x.category)){const publish=button('تأیید و انتشار',async()=>{publish.disabled=true;try{await media.approve(x.id);await sync();}catch(error){status.textContent=error.message;publish.disabled=false;}});row.append(publish);}
    }
    return row;}));
  }catch(e){if(v===epoch){for(const [a,b] of Object.entries(buttons))b.textContent=categoryLabels[a];status.textContent=e.message;}}
 }
 root.replaceChildren(node('h2','صف بررسی دسته‌های تازه'),tabs,status,list);
 const listener=db.auth.onAuthStateChange?.(()=>{++epoch;list.replaceChildren();for(const [k,b] of Object.entries(buttons))b.textContent=categoryLabels[k];setTimeout(()=>{if(root.contains(tabs))void sync();},0);});
 void sync();return ()=>{++epoch;listener?.data?.subscription?.unsubscribe?.();root.replaceChildren();};
}
