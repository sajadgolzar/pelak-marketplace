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
 if(error?.code==='PELAK_PHOTO_TIMEOUT'){return error;}
 if(http===401||['InvalidJWT','JwtExpired','PGRST301'].includes(code)){key='SESSION';reason='اعتبار ورود به حساب برای بارگذاری عکس تأیید نشد؛ دوباره وارد همین حساب شو.';}
 else if(http===403||['42501','AccessDenied','Unauthorized'].includes(code)){key='DENIED';reason='سرور اجازهٔ ذخیرهٔ عکس را نداد؛ دوباره تلاش کن و اگر تکرار شد با پشتیبانی تماس بگیر.';}
 else if(http===413||['EntityTooLarge','PayloadTooLarge'].includes(code)){key='SIZE';reason='سرور حجم این عکس را نپذیرفت؛ عکس کوچک‌تری انتخاب کن.';}
 else if(http===415||['InvalidMimeType','UnsupportedMediaType'].includes(code)){key='FORMAT';reason='سرور قالب تصویر را نپذیرفت؛ عکس JPEG یا PNG دیگری امتحان کن.';}
 else if(http===429){key='RATE';reason='تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کن.';}
 else if(http===409){key='CONFLICT';reason='مطابقت عکس ذخیره‌شده تأیید نشد؛ دوباره تلاش کن.';}
 else if(http>=500&&http<=599){key='SERVER';reason='سرویس ذخیرهٔ عکس موقتاً پاسخ درست نداد؛ دوباره تلاش کن.';}
 else if(['StorageUnknownError','TypeError','AbortError'].includes(error?.name)||code==='FETCH'){key='NETWORK';reason='ارتباط با سرویس ذخیرهٔ عکس کامل نشد؛ اتصال را بررسی و دوباره تلاش کن.';}
 const e=new Error(reason+' عکس محفوظ است.');e.code='PELAK_PHOTO_'+key;return e;
}
const categoryImageBase={maxBytes:12*1024*1024,maxPixels:50_000_000,maxOutputBytes:5*1024*1024};
const categoryImageTarget=384*1024,categoryImageFallback=512*1024;
export async function makeListingJpeg(file,prepare=prepareListingJpeg){
 // Preserve the usual 1440px/84% output unless its ACTUAL JPEG bytes exceed
 // the mobile transfer budget. The shared helper has a bounded compact pass.
 let jpeg=await prepare(file,{...categoryImageBase,maxEdge:1440,quality:.84,compactThreshold:categoryImageTarget,compactQuality:.78,compactMinEdge:1280});
 if(jpeg.size>categoryImageFallback){
  // One extra decode from the ORIGINAL, never repeatedly transcode the JPEG.
  // If it fails or grows, keep the previous valid bytes. The editor also
  // retains the original file, and existing prepared retry jobs are untouched.
  try{const compact=await prepare(file,{...categoryImageBase,maxEdge:1280,quality:.76,compactThreshold:categoryImageTarget,compactQuality:.72,compactMinEdge:1200});if(compact.size>0&&compact.size<jpeg.size)jpeg=compact;}catch{}
 }
 return jpeg;
}
// Isolated SDK receiver: forwards the existing authenticated fetch with a real
// abort signal, without changing shared auth, headers, client or other uploads.
// Promise.race also releases UI if a transport ignores cancellation.
function categoryPhotoTimeout(method){const stage=method==='getUser'?'auth':method==='upload'?'upload':'verify';const messages={auth:'بررسی ورود به حساب دیر پاسخ داد؛ عکس محفوظ است. دوباره تلاش کن.',upload:'ارسال عکس به سرور طول کشید؛ عکس محفوظ است. دوباره تلاش کن.',verify:'بررسی عکس ذخیره‌شده دیر پاسخ داد؛ عکس محفوظ است. دوباره تلاش کن.'};const e=Error(messages[stage]);e.code='PELAK_PHOTO_TIMEOUT';e.stage=stage;return e;}
// 12 seconds can expire while a valid prepared JPEG is still uploading over
// a weak mobile connection. A larger bound does not delay successful calls.
// Keep the serial queue, per-call cancellation, stable paths and a finite cap.
export function categoryUploadDeadline(jpeg){const size=Number(jpeg?.size);return Math.min(90000,Math.max(45000,12000+Math.ceil((Number.isFinite(size)&&size>0?size:0)/4096)*1000));}
function categoryPhotoCancelled(){const e=Error('بارگذاری متوقف شد. عکس محفوظ است.');e.code='PELAK_PHOTO_CANCELLED';return e;}
function categoryPhotoGuard({active,signal}={}){if(signal?.aborted||active&&!active())throw categoryPhotoCancelled();}
export async function categoryPhotoCall(receiver,method,args,options={},ms=method==='upload'?12000:7000){
 categoryPhotoGuard(options);const control=new AbortController(),isolated=Object.create(receiver);
 if(typeof receiver.fetch==='function')isolated.fetch=(input,init={})=>receiver.fetch(input,{...init,signal:control.signal});
 let timer,abort;const expiry=new Promise((_resolve,reject)=>{timer=setTimeout(()=>{reject(categoryPhotoTimeout(method));control.abort();},ms);abort=()=>{reject(categoryPhotoCancelled());control.abort();};options.signal?.addEventListener('abort',abort,{once:true});if(options.signal?.aborted)abort();});
 try{const result=await Promise.race([Promise.resolve().then(()=>{categoryPhotoGuard(options);return isolated[method](...args);}),expiry]);categoryPhotoGuard(options);return result;}
 finally{clearTimeout(timer);options.signal?.removeEventListener('abort',abort);}
}
export function createCategoryMediaAPI(db,{deadlines={}}={}){
 const bucket=db.storage.from(bucketName);
 const storage=(method,args,options)=>categoryPhotoCall(bucket,method,args,options,deadlines[method]??(method==='upload'?categoryUploadDeadline(args[1]):10000));
 const auth=options=>categoryPhotoCall({getUser:()=>db.auth.getUser()},'getUser',[],options,deadlines.auth??10000);
 async function draft(id,expected,options={}){
  const u=unwrap(await auth(options),'اول وارد حساب پلاک شو.')?.user?.id;
  if(!u)throw new Error('اول وارد حساب پلاک شو.');if(expected&&u!==expected)throw Error('حساب کاربری تغییر کرده است.');
  const d=unwrap(await db.from(draftTable).select('id,status,photo_paths').eq('id',checkedId(id)).eq('owner_id',u).in('status',['draft','returned']).maybeSingle());
  if(!d)throw new Error('این پیش‌نویس قابل ویرایش نیست.');
  return {d,u};
 }
 // Retry only an explicit transient server/gateway status. A conflict, denied
 // request, expired session, network exception or arbitrary 4xx is never retried.
 const retryDelays=[350,1200];
 const retryable=http=>[500,502,503,504].includes(http);
 function cancelled(){return categoryPhotoCancelled();}
 function guard({active,signal}={}){if(signal?.aborted||active&&!active())throw cancelled();}
 async function currentOwner(expected,options={}){guard(options);const r=await auth(options);guard(options);const u=unwrap(r,'اول وارد حساب پلاک شو.')?.user?.id;if(!u||u!==expected)throw Error('حساب کاربری تغییر کرده است.');return u;}
 function pause(ms,options){guard(options);return new Promise((resolve,reject)=>{const signal=options.signal;const finish=()=>{signal?.removeEventListener('abort',abort);resolve();};const timer=setTimeout(finish,ms);function abort(){clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(cancelled());}signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();});}
 // A same path + same size is not sufficient proof of the bytes. Read only the
 // owner's exact candidate and compare it before acknowledging an ambiguous write.
 async function reconcile(id,path,jpeg,options){
  const name=path.split('/')[1];let found;try{found=typeof bucket.list==='function'?await storage('list',[id,{search:name}],options):null;}catch(e){guard(options);if(e?.code==='PELAK_PHOTO_TIMEOUT')throw e;}
  guard(options);
  if(found?.error){const http=Number(found.error.status??found.error.statusCode);if(http===401||http===403)throw categoryUploadFailure(found.error);return 'unknown';}
  if(!Array.isArray(found?.data))return 'unknown';
  const existing=found.data.find(x=>x.name===name);if(!existing)return 'missing';
  if(Number(existing.metadata?.size)!==jpeg.size||typeof bucket.download!=='function')return 'conflict';
  let response;try{response=await storage('download',[path],options);}catch(e){guard(options);if(e?.code==='PELAK_PHOTO_TIMEOUT')throw e;}
  guard(options);if(response?.error){const http=Number(response.error.status??response.error.statusCode);if(http===401||http===403)throw categoryUploadFailure(response.error);return 'conflict';}
  const data=response?.data;if(!data||data.size!==jpeg.size)return 'conflict';
  let actual,expected;try{[actual,expected]=await Promise.all([data.arrayBuffer(),jpeg.arrayBuffer()]);}catch{}guard(options);if(!actual||!expected)return 'conflict';
  const a=new Uint8Array(actual),b=new Uint8Array(expected);return a.length===b.length&&a.every((x,i)=>x===b[i])?'saved':'conflict';
 }
 async function putStable(id,path,jpeg,owner,options={}){
  for(let attempt=0;;attempt++){
   guard(options);let result;try{result=await storage('upload',[path,jpeg,{contentType:'image/jpeg',cacheControl:'120',upsert:false}],options);}catch(error){result={error};}
   guard(options);if(!result?.error)return;
   const error=result.error,http=Number(error?.status??error?.statusCode),code=String(error?.code??error?.statusCode??'');
   const ambiguousNetwork=(!Number.isFinite(http)||http===0)&&!['InvalidJWT','JwtExpired','PGRST301','42501','AccessDenied','Unauthorized'].includes(code)&&(['StorageUnknownError','TypeError','AbortError'].includes(error?.name)||code==='FETCH');
   if(error?.code==='PELAK_PHOTO_TIMEOUT'){
    // A client timeout is an ambiguous write, not proof of failure. Once only,
    // verify the exact owner/path/bytes. Never issue another automatic POST.
    await currentOwner(owner,options);const outcome=await reconcile(id,path,jpeg,options);guard(options);
    if(outcome==='saved'){await currentOwner(owner,options);return;}
    throw error;
   }
   if(!retryable(http)&&http!==409&&!ambiguousNetwork)throw categoryUploadFailure(error);
   // Fresh identity check on the error path ONLY (no extra request on success).
   await currentOwner(owner,options);
   const outcome=await reconcile(id,path,jpeg,options);guard(options);
   if(outcome==='saved'){await currentOwner(owner,options);return;}
   if(outcome!=='missing'||!retryable(http)||attempt>=retryDelays.length)throw categoryUploadFailure(error);
   await pause(retryDelays[attempt],options);
   await currentOwner(owner,options);guard(options);
   // The candidate path, prepared JPEG and reservation never change across attempts.
  }
 }
 return Object.freeze({
  async removeReserved(id,photoId,owner){
   const u=unwrap(await db.auth.getUser(),'اول وارد حساب پلاک شو.')?.user?.id;
   if(!u||u!==owner)throw Error('حساب کاربری تغییر کرده است.');
   return unwrap(await bucket.remove([checkedPath(checkedId(id)+'/'+checkedId(photoId)+'.jpg',id)]),'حذف عکس انجام نشد. دوباره تلاش کن.');
  },
  async uploadReserved(id,file,{photoId,jpeg,owner,active,signal}={}){
   const options={active,signal};await currentOwner(owner,options);
   const path=checkedPath(checkedId(id)+'/'+checkedId(photoId)+'.jpg',id);
   jpeg=jpeg??await makeListingJpeg(file);guard(options);await putStable(id,path,jpeg,owner,options);guard(options);return path;
  },
  async upload(id,file,{photoId=crypto.randomUUID(),jpeg,owner,active,signal}={}){
   const options={active,signal};guard(options);
   const {d,u}=await draft(id,owner,options);guard(options);const paths=d.photo_paths??[];
   const path=checkedPath(id+'/'+checkedId(photoId)+'.jpg',id);
   if(paths.includes(path))return paths;
   if(paths.length>=8)throw new Error('برای هر آگهی حداکثر ۸ عکس.');
   jpeg=jpeg??await makeListingJpeg(file);guard(options);
   await putStable(id,path,jpeg,u,options);guard(options);
   await draft(id,u,options);guard(options);
   try{
    const attached=unwrap(await db.from(draftTable).update({photo_paths:[...paths,path]}).eq('id',id).eq('owner_id',u)
     .eq('photo_paths','{'+paths.map(x=>checkedPath(x,id)).join(',')+'}').in('status',['draft','returned']).select('photo_paths').maybeSingle());
    guard(options);if(!attached)throw new Error('پیش‌نویس هم‌زمان تغییر کرد؛ دوباره تلاش کن.');
    return attached.photo_paths;
   }catch(e){guard(options);const current=await draft(id,u,options).catch(()=>null);guard(options);if(current?.d?.photo_paths?.includes(path))return current.d.photo_paths;throw e;}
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
