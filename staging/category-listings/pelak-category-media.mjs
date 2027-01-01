import {prepareListingJpeg} from '../../pelak-listing-image.mjs';
const bucketName='pelak-category-photos';
const draftTable='pelak_category_listing_drafts';
const publicTable='pelak_category_public_listings';
const photoRE=/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.jpg$/;
const uuidRE=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const publicCols='id,category,title,city,details,photo_paths,contact_phone,published_at,expires_at';
function checkedId(id){if(typeof id!=='string'||!uuidRE.test(id))throw new Error('آگهی معتبر نیست.');return id;}
function checkedPath(path,id){if(typeof path!=='string'||!photoRE.test(path)||!path.startsWith(checkedId(id)+'/'))throw new Error('عکس معتبر نیست.');return path;}
function unwrap(result,text='انجام نشد. دوباره تلاش کن.'){if(result.error){const e=new Error(text);e.code=result.error.code;throw e;}return result.data;}
// Never expose arbitrary provider response bodies, storage paths or account identifiers.
// Classify only stable HTTP/status codes; callers retain the photo and may retry.
export function categoryUploadFailure(error){
 const http=Number(error?.status??error?.statusCode),code=String(error?.code??error?.statusCode??'');
 let key='UNKNOWN',reason='بارگذاری عکس ناموفق بود.';
 if(http===401||['InvalidJWT','JwtExpired','PGRST301'].includes(code)){key='SESSION';reason='اعتبار ورود به حساب برای بارگذاری عکس تأیید نشد؛ دوباره وارد همین حساب شو.';}
 else if(http===403||['42501','AccessDenied','Unauthorized'].includes(code)){key='DENIED';reason='سرور اجازهٔ ذخیرهٔ عکس را نداد؛ دوباره تلاش کن و اگر تکرار شد با پشتیبانی تماس بگیر.';}
 else if(http===413||['EntityTooLarge','PayloadTooLarge'].includes(code)){key='SIZE';reason='سرور حجم این عکس را نپذیرفت؛ عکس کوچک‌تری انتخاب کن.';}
 else if(http===415||['InvalidMimeType','UnsupportedMediaType'].includes(code)){key='FORMAT';reason='سرور قالب تصویر را نپذیرفت؛ عکس JPEG یا PNG دیگری امتحان کن.';}
 else if(http===429){key='RATE';reason='تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کن.';}
 else if(http>=500&&http<=599){key='SERVER';reason='سرویس ذخیرهٔ عکس موقتاً پاسخ درست نداد؛ دوباره تلاش کن.';}
 else if(['StorageUnknownError','TypeError','AbortError'].includes(error?.name)||code==='FETCH'){key='NETWORK';reason='ارتباط با سرویس ذخیرهٔ عکس کامل نشد؛ اتصال را بررسی و دوباره تلاش کن.';}
 const e=new Error(reason+' عکس محفوظ است.');e.code='PELAK_PHOTO_'+key;return e;
}
export async function makeListingJpeg(file){return prepareListingJpeg(file,{maxBytes:12*1024*1024,maxEdge:1440,quality:.84,maxPixels:50_000_000,maxOutputBytes:5*1024*1024});}
export function createCategoryMediaAPI(db){
 const bucket=db.storage.from(bucketName);
 async function draft(id,expected){
  const u=unwrap(await db.auth.getUser(),'اول وارد حساب پلاک شو.')?.user?.id;
  if(!u)throw new Error('اول وارد حساب پلاک شو.');if(expected&&u!==expected)throw Error('حساب کاربری تغییر کرده است.');
  const d=unwrap(await db.from(draftTable).select('id,status,photo_paths').eq('id',checkedId(id)).eq('owner_id',u).in('status',['draft','returned']).maybeSingle());
  if(!d)throw new Error('این پیش‌نویس قابل ویرایش نیست.');
  return {d,u};
 }
 async function putStable(id,path,jpeg){
  let result;try{result=await bucket.upload(path,jpeg,{contentType:'image/jpeg',cacheControl:'120',upsert:false});}catch(error){result={error};}
  if(result?.error){
   // A dropped response can leave the exact same random path saved on the server.
   // Reconcile only the owner's scoped folder without overwriting any existing file.
   let found=null;try{found=await bucket.list?.(id,{search:path.split('/')[1]});}catch{}
   if(found?.error||!found?.data?.some(x=>x.name===path.split('/')[1]&&Number(x.metadata?.size)===jpeg.size))throw categoryUploadFailure(result.error);
  }
 }
 return Object.freeze({
  async removeReserved(id,photoId,owner){
   const u=unwrap(await db.auth.getUser(),'اول وارد حساب پلاک شو.')?.user?.id;
   if(!u||u!==owner)throw Error('حساب کاربری تغییر کرده است.');
   return unwrap(await bucket.remove([checkedPath(checkedId(id)+'/'+checkedId(photoId)+'.jpg',id)]),'حذف عکس انجام نشد. دوباره تلاش کن.');
  },
  async uploadReserved(id,file,{photoId,jpeg,owner}={}){
   const u=unwrap(await db.auth.getUser(),'اول وارد حساب پلاک شو.')?.user?.id;
   if(!u||u!==owner)throw Error('حساب کاربری تغییر کرده است.');
   const path=checkedPath(checkedId(id)+'/'+checkedId(photoId)+'.jpg',id);
   jpeg=jpeg??await makeListingJpeg(file);await putStable(id,path,jpeg);return path;
  },
  async upload(id,file,{photoId=crypto.randomUUID(),jpeg,owner}={}){
   const {d,u}=await draft(id,owner);const paths=d.photo_paths??[];
   const path=checkedPath(id+'/'+checkedId(photoId)+'.jpg',id);
   if(paths.includes(path))return paths;
   if(paths.length>=8)throw new Error('برای هر آگهی حداکثر ۸ عکس.');
   jpeg=jpeg??await makeListingJpeg(file);
   await putStable(id,path,jpeg);
   await draft(id,u);
   try{
    const attached=unwrap(await db.from(draftTable).update({photo_paths:[...paths,path]}).eq('id',id).eq('owner_id',u)
     .eq('photo_paths','{'+paths.map(x=>checkedPath(x,id)).join(',')+'}').in('status',['draft','returned']).select('photo_paths').maybeSingle());
    if(!attached)throw new Error('پیش‌نویس هم‌زمان تغییر کرد؛ دوباره تلاش کن.');
    return attached.photo_paths;
   }catch(e){const current=await draft(id,u).catch(()=>null);if(current?.d?.photo_paths?.includes(path))return current.d.photo_paths;throw e;}
  },
  async discardCandidate(id,photoId,owner){
   const {d}=await draft(id,owner);const path=checkedPath(id+'/'+checkedId(photoId)+'.jpg',id);
   if(d.photo_paths?.includes(path))return this.remove(id,path,{owner});
   unwrap(await bucket.remove([path]),'حذف عکس انجام نشد. دوباره تلاش کن.');
   return d.photo_paths??[];
  },
  async remove(id,path,{owner}={}){
   const {d,u}=await draft(id,owner);checkedPath(path,id);const paths=d.photo_paths??[];
   if(!paths.includes(path))return paths;
   const updated=unwrap(await db.from(draftTable).update({photo_paths:paths.filter(x=>x!==path)}).eq('id',id)
    .eq('owner_id',u).eq('photo_paths','{'+paths.map(x=>checkedPath(x,id)).join(',')+'}').in('status',['draft','returned']).select('photo_paths').maybeSingle());
   if(!updated)throw new Error('پیش‌نویس هم‌زمان تغییر کرد؛ دوباره تلاش کن.');
   await bucket.remove([path]);
   return updated.photo_paths;
  },
  async preview(path,id){return unwrap(await bucket.createSignedUrl(checkedPath(path,id),120),'عکس در دسترس نیست.').signedUrl;},
  async list(category){
   if(!['motor','parts','newspaper','other','jobs','lost_items','lost_documents','roommates'].includes(category))return [];
   return unwrap(await db.from(publicTable).select(publicCols).eq('category',category).order('published_at',{ascending:false}).limit(30))??[];
  },
  async detail(id){
   return unwrap(await db.from(publicTable).select(publicCols).eq('id',checkedId(id)).maybeSingle());
  },
  async approve(id){unwrap(await db.rpc('pelak_category_approve',{p_id:checkedId(id)}),'تأیید نشد. عکس، شمارهٔ تأییدشده و اجازهٔ نمایش شماره را بررسی کن.');},
  async withdraw(id){unwrap(await db.rpc('pelak_category_withdraw',{p_id:checkedId(id)}),'برداشتن آگهی انجام نشد.');}
 });
}
const e=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
export function mountCategoryPublic(root,db,{category}){
 const api=createCategoryMediaAPI(db),grid=e('div'),detail=e('section'),message=e('p');message.setAttribute('role','status');
 let version=0;root.replaceChildren(message,grid,detail);
 const title=category==='motor'?'موتورسیکلت':'لوازم یدکی';
 const show=async id=>{const current=++version;message.textContent='در حال دریافت آگهی…';detail.replaceChildren();
  try{
   const row=await api.detail(id);
   if(current!==version)return;
   if(!row||row.category!==category){message.textContent='آگهی در دسترس نیست.';return;}
   message.textContent='';grid.hidden=true;
   const back=e('button','بازگشت به فهرست');back.type='button';back.onclick=()=>{++version;detail.replaceChildren();grid.hidden=false;grid.querySelector('button')?.focus();};
   const heading=e('h2',row.title);heading.tabIndex=-1;
   let fields={};try{fields=JSON.parse(row.details)}catch{}
   const props=e('dl');if(fields&&typeof fields==='object'&&!Array.isArray(fields))for(const [k,v] of Object.entries(fields).slice(0,8)){if(typeof v==='string'&&v.trim())props.append(e('dt',k),e('dd',v));}
   const a=e('a','تماس با فروشنده');if(/^\+98[0-9]{10}$/.test(row.contact_phone??''))a.href='tel:'+row.contact_phone;
   const gallery=e('div');
   detail.append(back,heading,e('p',row.city),props,gallery,a);heading.focus();
   for(const path of (row.photo_paths??[]).slice(0,8)){
    try{const u=await api.preview(path,row.id);if(current!==version)return;
     const img=e('img');img.src=u;img.alt='عکس آگهی '+row.title;img.loading='lazy';img.decoding='async';img.style.maxWidth='100%';gallery.append(img);
    }catch{}
   }
  }catch(error){if(current===version)message.textContent=error.message;}
 };
 (async()=>{const current=++version;message.textContent='در حال دریافت آگهی‌ها…';
  try{const rows=await api.list(category);if(current!==version)return;
   message.textContent=rows.length?'':'هنوز آگهی منتشرشده‌ای در این دسته نیست.';
   grid.replaceChildren(e('h2',title),...rows.map(row=>{const b=e('button',row.title+' · '+row.city);b.type='button';b.onclick=()=>void show(row.id);return b;}));
  }catch(error){if(current===version)message.textContent=error.message;}
 })();
 return ()=>{++version;root.replaceChildren();};
}
