/* Staged photo-first listing form. Private uploads only; final save still owns attachment. */
(()=>{'use strict';
const text={fa:['عکس خودرو','مشخصات خودرو','قیمت، تماس و ثبت','عکس‌ها خصوصی هستند؛ هم‌زمان با تکمیل اطلاعات ارسال می‌شوند.','مشخصات خودرو را تکمیل کنید.','قیمت، موقعیت، تماس و توضیحات را تکمیل و پیش‌نویس را ذخیره کنید.','در صف ارسال','آماده‌سازی','در حال ارسال','ارسال شد','ارسال ناموفق؛ تلاش مجدد هنگام ذخیره','عکس‌های ارسال‌شده','تلاش مجدد','ابتدا برند، مدل و سال را انتخاب کنید.','عکس خودرو'],en:['Photos','Vehicle details','Price, contact and save','Photos are private and upload while you complete the form.','Complete vehicle details.','Complete price, location, contact and description, then save.','Queued','Preparing','Uploading','Uploaded','Upload failed; retry on save','Photos uploaded','Retry','Select make, model and year first.','Car photo'],ar:['صور السيارة','مواصفات السيارة','السعر والتواصل والحفظ','الصور خاصة ويتم رفعها أثناء إكمال البيانات.','أكمل مواصفات السيارة.','أكمل السعر والموقع والتواصل والوصف ثم احفظ.','في الانتظار','جارٍ التجهيز','جارٍ الرفع','تم الرفع','تعذر الرفع؛ ستتم إعادة المحاولة عند الحفظ','الصور المرفوعة','إعادة المحاولة','اختر العلامة والطراز والسنة أولاً.','صورة السيارة'],ka:['ფოტოები','ავტომობილის მონაცემები','ფასი და შენახვა','ფოტოები კერძოა და იტვირთება ფორმის შევსებისას.','შეავსეთ ავტომობილის მონაცემები.','შეავსეთ ფასი, მდებარეობა და საკონტაქტო მონაცემები.','რიგშია','მზადდება','იტვირთება','ატვირთულია','ატვირთვა ვერ მოხერხდა; ხელახლა სცადეთ შენახვისას','ატვირთული ფოტოები','ხელახლა ცდა','აირჩიეთ მარკა, მოდელი და წელი.','ავტომობილის ფოტო']};
function install(){
 const form=document.getElementById('listingForm'),input=document.getElementById('photos'),status=document.getElementById('pelakPhotoStatus'),grid=document.getElementById('pelakEarlyPhotoGrid'),retry=document.getElementById('pelakEarlyPhotoRetry');
 if(!form||!input||!status||!grid||!retry||typeof uploadFiles!=='function'||form.dataset.pelakPhotoFirst)return;
 form.dataset.pelakPhotoFirst='1';
 const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
 const lang=()=>text[document.documentElement.lang]||text.fa;
 const owner=()=>typeof user!=='undefined'?user?.id:null;
 const bucket=()=>db.storage.from('car-images');
 const entries=new Map();let running=0,files=[],account=owner(),boundDb=null;
 const selected=()=>files;
 const signature=f=>[f.name,f.size,f.lastModified,f.type].join('|');
 const previous=()=>{const row=myRows.find(r=>r.id===document.getElementById('editingId')?.value);return Array.isArray(row?.image_paths)?row.image_paths.length:0};
 window.pelakGalleryFiles=()=>files.slice();
 function paint(){
  const t=lang(),active=files.map(f=>entries.get(f)).filter(Boolean);
  if(files.length)status.textContent=t[11]+': '+active.filter(e=>e.state==='uploaded').length+' / '+files.length+' — '+(files.length+previous()+smartShots.length)+' / 8';
  retry.hidden=!active.some(e=>e.state==='failed'&&!e.claimed);
  retry.textContent=t[12];
  for(const e of active)if(e.label)e.label.textContent=t[{queued:6,preparing:7,uploading:8,uploaded:9,failed:10}[e.state]||6];
 }
 function release(e){
  if(e.preview)URL.revokeObjectURL(e.preview);
  e.removed=true;
  if(!e.claimed&&!e.pending&&e.path&&e.owner===owner())void clean(e);
 }
 async function clean(e){if(e.cleaning)return e.cleaning;e.cleaning=(async()=>{try{if(!e.claimed&&e.owner===owner()&&e.path&&e.uploaded){const {error}=await bucket().remove([e.path]);if(!error)e.uploaded=false;}}catch(_){/* Retention audit will report leftovers. */}})();try{await e.cleaning;}finally{e.cleaning=null;}}
 function sync(){
  const currentFiles=selected(),keep=new Set(currentFiles);
  for(const [f,e] of entries)if(!keep.has(f)||e.owner!==owner()){entries.delete(f);release(e)}
  grid.replaceChildren();
  for(const f of currentFiles){
   let e=entries.get(f);
   if(!e&&owner()){
    e={file:f,owner:owner(),state:'queued',claimed:false,removed:false,preview:URL.createObjectURL(f),path:null,safe:null,uploaded:false,attempted:false,pending:null};
    entries.set(f,e);
   }
   if(!e)continue;
   const box=el('div');box.style.cssText='min-width:0;border:1px solid #dfe4ec;border-radius:10px;padding:5px';
   const im=el('img');im.alt=lang()[14];im.src=e.preview;im.style.cssText='width:100%;height:78px;object-fit:cover;border-radius:6px';e.label=el('small');const remove=el('button','btn outline mini',({fa:'حذف',en:'Remove',ar:'حذف',ka:'წაშლა'})[document.documentElement.lang]||'حذف');remove.type='button';remove.setAttribute('aria-label',remove.textContent+' '+f.name);remove.addEventListener('click',()=>{if(window.pelakSavingListing||e.claimed)return;filesRemove(f)});const actions=el('div','pelak-photo-actions'),replace=el('button','btn outline mini',({fa:'جایگزینی',en:'Replace',ar:'استبدال',ka:'ჩანაცვლება'})[document.documentElement.lang]||'جایگزینی'),picker=el('input');picker.type='file';picker.accept='image/*,.heic,.heif';picker.hidden=true;replace.type='button';replace.setAttribute('aria-label',replace.textContent+' '+f.name);
   replace.addEventListener('click',()=>{if(!window.pelakSavingListing&&!e.claimed&&files.includes(f)&&e.owner===owner()){picker.value='';picker.click();}});
   picker.addEventListener('change',()=>{const newFile=Array.from(picker.files||[])[0];if(!newFile||window.pelakSavingListing||e.claimed||!files.includes(f)||e.owner!==owner())return;if(newFile.size>10485760||(!String(newFile.type||'').startsWith('image/')&&!/\.(jpe?g|png|webp|heic|heif)$/i.test(newFile.name))){status.textContent='عکس معتبر تا ۱۰ مگابایت انتخاب کنید.';return;}if(files.some(x=>x!==f&&signature(x)===signature(newFile))){status.textContent='این عکس قبلاً انتخاب شده است.';return;}files=files.map(x=>x===f?newFile:x);sync();});
   actions.append(remove,replace);box.append(im,e.label,actions,picker);grid.append(box);
  }
  paint();pump();
 }
 function pump(){
  while(running<2&&navigator.onLine!==false){
   const e=[...entries.values()].find(x=>x.state==='queued'&&!x.removed&&x.owner===owner());
   if(!e)break;running++;e.state='preparing';
   e.pending=run(e).finally(()=>{running--;e.pending=null;paint();if(e.removed&&!e.claimed)void clean(e);pump()});
  }
  paint();
 }
 async function run(e){
  try{
   if(e.file.size>10485760)throw Error('size');
   if(!String(e.file.type||'').startsWith('image/')&&!/\.(jpe?g|png|webp|heic|heif)$/i.test(e.file.name))throw Error('type');
   if(!e.safe)e.safe=await pelakPrepareDraftImage(e.file);
   if(e.safe.size>10485760)throw Error('size');
   if(navigator.onLine===false){e.state='queued';return;}
   if(e.removed||e.owner!==owner())return;
   if(!e.path)e.path=e.owner+'/preupload/'+crypto.randomUUID()+'.jpg';
   e.state='uploading';paint();
   if(e.attempted&&await pelakPhotoStored(bucket(),e.path,e.safe.size)){e.uploaded=true;e.state='uploaded';return;}
   for(let i=0;i<2;i++){
    if(e.removed||e.owner!==owner())return;
    if(navigator.onLine===false){e.state='queued';return;}
    e.attempted=true;let error;try{({error}=await bucket().upload(e.path,e.safe,{contentType:'image/jpeg',upsert:false}))}catch(x){error=x}
    if(!error){e.uploaded=true;e.state='uploaded';return}
    const transient=pelakTransientUploadError(error);
    if((transient||pelakDuplicatePhotoError(error))&&await pelakPhotoStored(bucket(),e.path,e.safe.size)){e.uploaded=true;e.state='uploaded';return}
    if(!transient||i===1)throw error;
    await new Promise(resolve=>setTimeout(resolve,700));
   }
  }catch(error){e.retryable=navigator.onLine===false||pelakTransientUploadError(error);e.state='failed'}
 }
 retry.addEventListener('click',()=>{for(const e of entries.values())if(e.state==='failed'&&!e.claimed)e.state='queued';pump()});
 function filesRemove(f){files=files.filter(x=>x!==f);sync();if(!files.length)status.textContent=previous()+' / 8';}
 function reset(){files=[];input.value='';for(const e of entries.values())release(e);entries.clear();grid.replaceChildren();status.textContent='0 / 8';paint();}
 window.pelakResetEarlyPhotos=reset;
 function bindAuth(){if(db?.auth&&boundDb!==db){boundDb=db;db.auth.onAuthStateChange(()=>setTimeout(accountChanged,0));}}
 input.addEventListener('change',()=>{if(window.pelakSavingListing)return;accountChanged();bindAuth();const existing=new Set(files.map(signature));let skipped=0;for(const f of Array.from(input.files||[])){if(existing.has(signature(f)))continue;if(files.length+previous()+smartShots.length>=8||f.size>10485760){skipped++;continue;}files.push(f);existing.add(signature(f));}input.value='';sync();if(skipped)status.textContent+='؛ برخی عکس‌ها به دلیل سقف تعداد یا حجم اضافه نشدند.';});
 window.addEventListener('online',()=>{for(const e of entries.values())if(e.state==='failed'&&e.retryable&&!e.claimed)e.state='queued';pump()});
 window.addEventListener('offline',paint);
 // Do not upload one person's selection to a different authenticated account.
 function accountChanged(){const nextOwner=owner();if(account===nextOwner)return;if(account!==null)reset();account=nextOwner;sync();}
 bindAuth();
 form.addEventListener('reset',()=>setTimeout(reset,0));
 window.addEventListener('pelak:language-changed',()=>sync());
 // Reuse the original uploader, including its optimistic attachment and retry checks.
 const original=uploadFiles;
 uploadFiles=async function(files,id,oldPaths,sourceKeys){
  const currentOwner=owner(),chosen=files.map(f=>entries.get(f));
  for(const e of chosen)if(e&&e.owner===currentOwner)e.claimed=true;
  // A queued job may start after an earlier job completes; wait only for selected jobs.
  for(const e of chosen){if(!e||e.owner!==currentOwner)continue;
   while(e.state==='queued'||e.pending){if(e.pending)await e.pending;else{pump();if(e.pending)continue;const inFlight=[...entries.values()].map(x=>x.pending).filter(Boolean);if(!inFlight.length)break;await Promise.race(inFlight)}}
  }
  if(currentOwner!==owner())throw Error('حساب کاربری تغییر کرده است.');
  if(navigator.onLine===false)throw Error('اینترنت قطع است؛ عکس‌های ارسال‌شده محفوظ هستند. پس از اتصال دوباره ذخیره کنید.');
  // Keep the original listing folder convention for moderation and retention.
  // Copy inside Storage; the device never transmits the JPEG again if this succeeds.
  const finalEntries=[];
  for(let i=0;i<files.length;i++){
   const e=chosen[i];if(!e||e.owner!==currentOwner||!e.safe||!e.path)continue;
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await files[i].arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
   const key=currentOwner+'|'+id+'|'+i+'|'+digest;
   if(!pelakUploadedPhotoKeys.has(key)){
    const destination=currentOwner+'/'+id+'/'+e.path.split('/').pop();
    finalEntries.push({e,key,destination});
   }
  }
  for(let i=0;i<finalEntries.length;i+=2){
   await Promise.all(finalEntries.slice(i,i+2).map(async({e,key,destination})=>{
    if(owner()!==currentOwner)throw Error('حساب کاربری تغییر کرده است.');
    let copied=false;
    if(e.uploaded){
     try{
      const {error}=await bucket().copy(e.path,destination);
      copied=!error;
     }catch(_){}
     if(!copied)copied=await pelakPhotoStored(bucket(),destination,e.safe.size);
    }
    // A copy may fail or the temporary file may have expired. Keep the safe
    // JPEG and the same final destination so the original uploader can recover.
    if(owner()!==currentOwner)throw Error('حساب کاربری تغییر کرده است.');
    pelakUploadedPhotoKeys.set(key,{path:destination,safe:e.safe,uploaded:copied,attempted:!copied});
   }));
  }
  const result=await original.call(this,files,id,oldPaths,sourceKeys);
  // Only release the temporary objects, never the canonical listing paths.
  // Deletion failure is harmless; server retention will handle these later.
  for(const e of chosen)if(e&&e.owner===currentOwner&&e.uploaded&&e.path&&owner()===currentOwner){
   e.claimed=false;
   void clean(e);
  }
  return result;
 };
 sync();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();