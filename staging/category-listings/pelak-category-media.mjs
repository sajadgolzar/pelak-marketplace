const bucketName='pelak-category-photos';
const draftTable='pelak_category_listing_drafts';
const publicTable='pelak_category_public_listings';
const photoRE=/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.jpg$/;
const uuidRE=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const publicCols='id,category,title,city,details,photo_paths,contact_phone,published_at,expires_at';
function checkedId(id){if(typeof id!=='string'||!uuidRE.test(id))throw new Error('آگهی معتبر نیست.');return id;}
function checkedPath(path,id){if(typeof path!=='string'||!photoRE.test(path)||!path.startsWith(checkedId(id)+'/'))throw new Error('عکس معتبر نیست.');return path;}
function unwrap(result,text='انجام نشد. دوباره تلاش کن.'){if(result.error){const e=new Error(text);e.code=result.error.code;throw e;}return result.data;}
export async function makeListingJpeg(file){
 if(!file || !['image/jpeg','image/webp','image/png'].includes(file.type)||file.size<1||file.size>12*1024*1024)throw new Error('عکس JPEG، WebP یا PNG تا ۱۲ مگابایت انتخاب کن.');
 let bitmap;let objectUrl='';
 try{
  if(typeof createImageBitmap==='function'){
   try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{}
  }
  if(!bitmap){
   objectUrl=URL.createObjectURL(file);
   const img=new Image();img.src=objectUrl;try{await img.decode();}catch{throw new Error('عکس قابل خواندن نیست؛ یک عکس JPEG، PNG یا WebP دیگر انتخاب کن.');}bitmap=img;
  }
  const w=bitmap.naturalWidth??bitmap.width,h=bitmap.naturalHeight??bitmap.height;
  if(!w||!h||w*h>50_000_000)throw new Error('ابعاد عکس بیش از حد بزرگ است.');
  const scale=Math.min(1,1440/Math.max(w,h)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('آماده‌سازی عکس روی این دستگاه ممکن نیست.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.84));
  if(!jpeg||jpeg.type!=='image/jpeg'||jpeg.size>5*1024*1024)throw new Error('عکس آماده نشد؛ عکس سبک‌تری انتخاب کن.');
  return jpeg;
 }finally{if(objectUrl)URL.revokeObjectURL(objectUrl);bitmap?.close?.();}
}
export function createCategoryMediaAPI(db){
 const bucket=db.storage.from(bucketName);
 async function draft(id){
  const u=unwrap(await db.auth.getUser(),'اول وارد حساب پلاک شو.')?.user?.id;
  if(!u)throw new Error('اول وارد حساب پلاک شو.');
  const d=unwrap(await db.from(draftTable).select('id,status,photo_paths').eq('id',checkedId(id)).eq('owner_id',u).in('status',['draft','returned']).maybeSingle());
  if(!d)throw new Error('این پیش‌نویس قابل ویرایش نیست.');
  return {d,u};
 }
 return Object.freeze({
  async upload(id,file){
   const {d,u}=await draft(id);const paths=d.photo_paths??[];
   if(paths.length>=8)throw new Error('برای هر آگهی حداکثر ۸ عکس.');
   const jpeg=await makeListingJpeg(file),path=checkedPath(id+'/'+crypto.randomUUID()+'.jpg',id);
   unwrap(await bucket.upload(path,jpeg,{contentType:'image/jpeg',cacheControl:'120',upsert:false}),'بارگذاری عکس ناموفق بود.');
   try{
    const attached=unwrap(await db.from(draftTable).update({photo_paths:[...paths,path]}).eq('id',id).eq('owner_id',u)
     .eq('photo_paths','{'+paths.map(x=>checkedPath(x,id)).join(',')+'}').in('status',['draft','returned']).select('photo_paths').maybeSingle());
    if(!attached)throw new Error('پیش‌نویس هم‌زمان تغییر کرد؛ دوباره تلاش کن.');
    return attached.photo_paths;
   }catch(e){try{await bucket.remove([path]);}catch{}throw e;}
  },
  async remove(id,path){
   const {d,u}=await draft(id);checkedPath(path,id);const paths=d.photo_paths??[];
   if(!paths.includes(path))return paths;
   const updated=unwrap(await db.from(draftTable).update({photo_paths:paths.filter(x=>x!==path)}).eq('id',id)
    .eq('owner_id',u).eq('photo_paths','{'+paths.map(x=>checkedPath(x,id)).join(',')+'}').in('status',['draft','returned']).select('photo_paths').maybeSingle());
   if(!updated)throw new Error('پیش‌نویس هم‌زمان تغییر کرد؛ دوباره تلاش کن.');
   await bucket.remove([path]);
   return updated.photo_paths;
  },
  async preview(path,id){return unwrap(await bucket.createSignedUrl(checkedPath(path,id),120),'عکس در دسترس نیست.').signedUrl;},
  async list(category){
   if(!['motor','parts','newspaper','jobs','lost_items','lost_documents','roommates'].includes(category))return [];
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
