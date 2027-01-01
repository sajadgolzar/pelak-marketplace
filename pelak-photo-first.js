/* Staged photo-first listing form. Private uploads only; final save still owns attachment. */
(()=>{'use strict';
const text={fa:['عکس خودرو','مشخصات خودرو','قیمت، تماس و ثبت','عکس‌ها خصوصی هستند؛ هم‌زمان با تکمیل اطلاعات ارسال می‌شوند.','مشخصات خودرو را تکمیل کنید.','قیمت، موقعیت، تماس و توضیحات را تکمیل و پیش‌نویس را ذخیره کنید.','در صف ارسال','آماده‌سازی','در حال ارسال','ارسال شد','ارسال ناموفق','عکس‌های ارسال‌شده','تلاش مجدد','ابتدا برند، مدل و سال را انتخاب کنید.','عکس خودرو'],en:['Photos','Vehicle details','Price, contact and save','Photos are private and upload while you complete the form.','Complete vehicle details.','Complete price, location, contact and description, then save.','Queued','Preparing','Uploading','Uploaded','Upload failed','Photos uploaded','Retry','Select make, model and year first.','Car photo'],ar:['صور السيارة','مواصفات السيارة','السعر والتواصل والحفظ','الصور خاصة ويتم رفعها أثناء إكمال البيانات.','أكمل مواصفات السيارة.','أكمل السعر والموقع والتواصل والوصف ثم احفظ.','في الانتظار','جارٍ التجهيز','جارٍ الرفع','تم الرفع','تعذر الرفع','الصور المرفوعة','إعادة المحاولة','اختر العلامة والطراز والسنة أولاً.','صورة السيارة'],ka:['ფოტოები','ავტომობილის მონაცემები','ფასი და შენახვა','ფოტოები კერძოა და იტვირთება ფორმის შევსებისას.','შეავსეთ ავტომობილის მონაცემები.','შეავსეთ ფასი, მდებარეობა და საკონტაქტო მონაცემები.','რიგშია','მზადდება','იტვირთება','ატვირთულია','ატვირთვა ვერ მოხერხდა','ატვირთული ფოტოები','ხელახლა ცდა','აირჩიეთ მარკა, მოდელი და წელი.','ავტომობილის ფოტო']};
function install(){
 const form=document.getElementById('listingForm'),input=document.getElementById('photos'),status=document.getElementById('pelakPhotoStatus'),grid=document.getElementById('pelakEarlyPhotoGrid');
 if(!form||!input||!status||!grid||typeof uploadFiles!=='function'||form.dataset.pelakPhotoFirst)return;
 form.dataset.pelakPhotoFirst='1';
 const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
 const lang=()=>text[document.documentElement.lang]||text.fa;
 const owner=()=>typeof user!=='undefined'?user?.id:null;
 const bucket=()=>db.storage.from('car-images');
 const entries=new Map(),replacements=new Map(),previews=new Map();let running=0,files=[],account=owner(),boundDb=null,selectionError='';
 const selected=()=>files;
 const signature=f=>[f.name,f.size,f.lastModified,f.type].join('|');
 const savedGrid=document.getElementById('pelakSavedPhotoGrid'),reviewGrid=document.getElementById('pelakVehicleReviewPhotos');
 const editId=()=>document.getElementById('editingId')?.value;
 const revisionPaths=()=>window.pelakPublishedRevisionPaths?.(editId());
 const savedPaths=()=>{const rev=revisionPaths();if(Array.isArray(rev))return rev;const uid=owner(),row=uid&&myRows.find(r=>r.id===editId()&&r.user_id===uid);return Array.isArray(row?.image_paths)?row.image_paths:[];};
 const validSavedPath=path=>typeof path==='string'&&path.length<=1024&&/^[A-Za-z0-9._/-]+$/.test(path)&&path.split('/').length>1&&path.split('/').every(part=>part&&part!=='.'&&part!=='..');
 const previous=()=>savedPaths().length;
 window.pelakDraftPhotoReplacement=f=>replacements.get(f);
 function savedPhotos(){
  if(!savedGrid)return;
  const paths=savedPaths(),uid=owner(),id=editId();
  savedGrid.hidden=!paths.length;savedGrid.replaceChildren();
  paths.forEach((path,index)=>{
   const box=el('div','pelak-saved-photo');
   const image=el('img');image.alt='عکس ذخیره‌شده '+(index+1);image.hidden=true;
   const pending=[...replacements.values()].includes(path);
   const note=el('small','',pending?'در صف جایگزینی':'عکس '+(index+1));
   const picker=el('input');picker.type='file';picker.accept='image/*,.heic,.heif';picker.hidden=true;
   const action=el('button','btn outline mini','تعویض عکس');action.type='button';action.disabled=pending||!validSavedPath(path);action.setAttribute('aria-label','تعویض عکس '+(index+1));
   action.addEventListener('click',()=>{if(!window.pelakSavingListing&&uid===owner()&&id===editId()){picker.value='';picker.click();}});
   picker.addEventListener('change',()=>{
    const file=picker.files?.[0];
    if(!file||window.pelakSavingListing||uid!==owner()||id!==editId()||[...replacements.values()].includes(path))return;
    if(!validFile(file)||!file.size||file.size>10485760){status.textContent='عکس معتبر تا ۱۰ مگابایت انتخاب کنید.';return;}
    if(files.some(f=>signature(f)===signature(file))){status.textContent='این عکس قبلاً انتخاب شده است.';return;}
    selectionError='';replacements.set(file,path);files.push(file);sync();
   });
   box.append(image,note,action,picker);
   if(revisionPaths()){
    for(const [caption,move] of [['حذف',0],['↑',-1],['↓',1]]){
     const control=el('button','btn outline mini',caption);control.type='button';
     control.setAttribute('aria-label',(move===0?'حذف':move<0?'انتقال به قبل':'انتقال به بعد')+' عکس '+(index+1));
     control.disabled=pending||(move<0&&index===0)||(move>0&&index===paths.length-1);
     control.addEventListener('click',()=>window.pelakPublishedRevisionModifyPhoto?.(path,move));box.append(control);
    }
   }
   savedGrid.append(box);
   if(!validSavedPath(path)){note.textContent='پیش‌نمایش در دسترس نیست';return;}
   if(!previews.has(path)){
    const request=Promise.resolve().then(()=>bucket().createSignedUrl(path,600)).then(({data})=>data?.signedUrl||null).catch(()=>null);
    previews.set(path,request);
   }
   previews.get(path).then(url=>{if(uid!==owner()||id!==editId()||!box.isConnected)return;if(url){image.addEventListener('load',()=>{image.hidden=false;});image.addEventListener('error',()=>{image.hidden=true;if(!pending)note.textContent='پیش‌نمایش در دسترس نیست';});image.src=url;}else if(!pending)note.textContent='پیش‌نمایش در دسترس نیست';});
  });
 }
 window.pelakRefreshSavedPhotos=()=>{previews.clear();savedPhotos();paint();};
 window.pelakGalleryFiles=()=>files.slice();
 window.pelakRestoreGalleryFiles=(restored,replacePaths=[])=>{
  if(!owner()||window.pelakSavingListing||!Array.isArray(restored)||files.length)return;
  const paths=savedPaths(),used=new Set();
  for(let i=0;i<restored.length;i++){
   const f=restored[i],path=Array.isArray(replacePaths)?replacePaths[i]:null;
   if(!(f instanceof File)||!f.size||f.size>10485760||!validFile(f)||files.some(x=>signature(x)===signature(f)))continue;
   if(path&&paths.includes(path)&&!used.has(path)){replacements.set(f,path);used.add(path);}
   else if(path)continue;
   else if(files.length+paths.length-replacements.size+smartShots.length>=8)continue;
   files.push(f);
  }
  sync();
 };
 window.pelakReplaceVehicleIntakeFiles=restored=>{
  if(!owner()||window.pelakSavingListing||editId()||!Array.isArray(restored)||restored.length>8||savedPaths().length||[...entries.values()].some(e=>e.claimed))return false;
  const seen=new Set();for(const f of restored){if(!(f instanceof File)||!f.size||f.size>10485760||!validFile(f)||seen.has(signature(f)))return false;seen.add(signature(f));}
  smartShots=[];smartGallery();replacements.clear();files=restored.slice();selectionError='';input.value='';sync();return true;
 };
 const skip=document.getElementById('pelakGallerySkipRejected');
 window.pelakGallerySelectionWarning=()=>selectionError;
 if(skip)skip.addEventListener('click',()=>{selectionError='';if(!files.length)input.value='';paint();});
 const validFile=f=>String(f.type||'').startsWith('image/')||/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);
 const objectUrl=f=>{try{return URL.createObjectURL(f)}catch(_){return null}};
 function previewTile(src,label){
  const box=el('div','pelak-vehicle-review-photo'),img=el('img'),fallback=el('small','pelak-photo-preview-fallback','پیش‌نمایش عکس در حال آماده‌سازی است.');
  img.alt='عکس آگهی';img.hidden=true;fallback.hidden=false;img.addEventListener('load',()=>{img.hidden=false;fallback.hidden=true;});img.addEventListener('error',()=>{img.hidden=true;fallback.hidden=false;fallback.textContent='پیش‌نمایش در دسترس نیست.';});
  const update=value=>{if(!value)return;img.hidden=true;fallback.hidden=false;img.src=value;};
  update(src);box.append(img,fallback,el('small','',label));return {box,update,fallback};
 }
 function paintReview(){
  if(!reviewGrid||reviewGrid.closest('[data-pelak-step]')?.hidden)return;
  const uid=owner(),id=editId();if(!uid){reviewGrid.replaceChildren();return;}
  const existing=savedPaths(),chosen=files.filter(f=>entries.get(f)?.owner===uid),label=f=>lang()[{queued:6,preparing:7,uploading:8,uploaded:9,failed:10}[entries.get(f)?.state]||6];
  const nodes=[];
  const queuedTile=f=>previewTile(entries.get(f)?.preview,label(f)).box;
  for(const path of existing){
   const replacement=chosen.find(f=>replacements.get(f)===path);
   if(replacement){nodes.push(queuedTile(replacement));continue;}
   const tile=previewTile(null,'عکس ذخیره‌شده');nodes.push(tile.box);
   if(!validSavedPath(path)){tile.fallback.textContent='پیش‌نمایش در دسترس نیست.';continue;}
   if(!previews.has(path))previews.set(path,Promise.resolve().then(()=>bucket().createSignedUrl(path,600)).then(({data})=>data?.signedUrl||null).catch(()=>null));
   previews.get(path).then(url=>{if(uid!==owner()||id!==editId()||!tile.box.isConnected)return;if(url)tile.update(url);else tile.fallback.textContent='پیش‌نمایش در دسترس نیست.';});
  }
  for(const src of smartShots)nodes.push(previewTile(src,'عکس انتخاب‌شده').box);
  for(const f of chosen)if(!replacements.has(f))nodes.push(queuedTile(f));
  reviewGrid.replaceChildren(...(nodes.length?nodes:[el('p','hint','عکسی انتخاب نشده است؛ فقط ذخیرهٔ پیش‌نویس ممکن است.')]));
 }
 window.pelakVehiclePaintReviewPhotos=paintReview;
 function paint(){
  const t=lang(),active=files.map(f=>entries.get(f)).filter(Boolean);
  const progress=files.length?t[11]+': '+active.filter(e=>e.state==='uploaded').length+' / '+files.length+' — '+(files.length+previous()-replacements.size+smartShots.length)+' / 8':(previous()+smartShots.length)+' / 8';
  status.textContent=progress+(selectionError?' — '+selectionError:'')+(navigator.onLine===false?' — اینترنت قطع است؛ عکس‌ها برای ادامه در صف می‌مانند.':'');
  if(skip)skip.hidden=!selectionError||!!files.length;
  for(const e of active){
   if(e.label)e.label.textContent=t[{queued:6,preparing:7,uploading:8,uploaded:9,failed:10}[e.state]||6];
   if(e.image&&e.preview&&e.displayedPreview!==e.preview){e.displayedPreview=e.preview;e.image.hidden=true;e.fallback.hidden=false;e.image.src=e.preview;}
   if(e.retry){
    e.retry.hidden=e.state!=='failed'||e.claimed;
    e.retry.disabled=navigator.onLine===false;
    e.retry.textContent=t[12];
   }
  }
  paintReview();
 }
 function release(e){
  if(e.preview)URL.revokeObjectURL(e.preview);
  if(e.rawPreview&&e.rawPreview!==e.preview)URL.revokeObjectURL(e.rawPreview);
  e.removed=true;e.controller?.abort();
  if(!e.claimed&&!e.pending&&e.path&&e.owner===owner())void clean(e);
 }
 async function clean(e){if(e.cleaning)return e.cleaning;e.cleaning=(async()=>{try{if(!e.claimed&&e.owner===owner()&&e.path&&e.uploaded){const {error}=await bucket().remove([e.path]);if(!error)e.uploaded=false;}}catch(_){/* Retention audit will report leftovers. */}})();try{await e.cleaning;}finally{e.cleaning=null;}}
 function sync(){
  const currentFiles=selected(),keep=new Set(currentFiles);
  for(const [f,e] of entries)if(!keep.has(f)||e.owner!==owner()){entries.delete(f);release(e)}
  grid.replaceChildren();
  for(const f of currentFiles){
   let e=entries.get(f);
   if(!e){
    const rawPreview=objectUrl(f);e={file:f,owner:owner(),state:'queued',claimed:false,removed:false,preview:rawPreview,rawPreview,path:null,safe:null,uploaded:false,attempted:false,pending:null};
    entries.set(f,e);
   }
   if(!e)continue;
   const box=el('div');box.style.cssText='min-width:0;border:1px solid #dfe4ec;border-radius:10px;padding:5px';
   const im=el('img');im.alt=lang()[14];im.style.cssText='width:100%;height:78px;object-fit:cover;border-radius:6px';
   const fallback=el('small','pelak-photo-preview-fallback',f.name);
   fallback.hidden=false;im.hidden=true;
   im.addEventListener('load',()=>{im.hidden=false;fallback.hidden=true;});
   im.addEventListener('error',()=>{im.hidden=true;fallback.hidden=false;});
   if(e.preview)im.src=e.preview;e.image=im;e.fallback=fallback;e.displayedPreview=e.preview;e.label=el('small');const remove=el('button','btn outline mini',({fa:'حذف',en:'Remove',ar:'حذف',ka:'წაშლა'})[document.documentElement.lang]||'حذف');remove.type='button';remove.setAttribute('aria-label',remove.textContent+' '+f.name);remove.addEventListener('click',()=>{if(window.pelakSavingListing||e.claimed)return;filesRemove(f)});const actions=el('div','pelak-photo-actions'),replace=el('button','btn outline mini',({fa:'جایگزینی',en:'Replace',ar:'استبدال',ka:'ჩანაცვლება'})[document.documentElement.lang]||'جایگزینی'),picker=el('input');picker.type='file';picker.accept='image/*,.heic,.heif';picker.hidden=true;replace.type='button';replace.setAttribute('aria-label',replace.textContent+' '+f.name);
   replace.addEventListener('click',()=>{if(!window.pelakSavingListing&&!e.claimed&&files.includes(f)&&e.owner===owner()){picker.value='';picker.click();}});
   picker.addEventListener('change',()=>{const newFile=Array.from(picker.files||[])[0];if(!newFile||window.pelakSavingListing||e.claimed||!files.includes(f)||e.owner!==owner())return;if(newFile.size>10485760||(!String(newFile.type||'').startsWith('image/')&&!/\.(jpe?g|png|webp|heic|heif)$/i.test(newFile.name))){status.textContent='عکس معتبر تا ۱۰ مگابایت انتخاب کنید.';return;}if(files.some(x=>x!==f&&signature(x)===signature(newFile))){status.textContent='این عکس قبلاً انتخاب شده است.';return;}if(replacements.has(f)){replacements.set(newFile,replacements.get(f));replacements.delete(f);}files=files.map(x=>x===f?newFile:x);sync();});
   e.retry=el('button','btn outline mini pelak-photo-retry',lang()[12]);e.retry.type='button';e.retry.hidden=true;
   e.retry.setAttribute('aria-label',lang()[12]+' '+f.name);
   e.retry.addEventListener('click',()=>{
    if(e.state!=='failed'||e.claimed||e.removed||e.owner!==owner()||navigator.onLine===false||window.pelakSavingListing)return;
    e.state='queued';pump();
   });
   actions.append(remove,replace,e.retry);box.append(im,e.label,actions,picker,fallback);grid.append(box);
  }
  savedPhotos();paint();pump();window.pelakVehicleDraftPhotoChanged?.();
 }
 function pump(){
  if(revisionPaths()){paint();return;}
  while(running<2&&owner()&&typeof db!=='undefined'&&db?.storage&&navigator.onLine!==false){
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
   if(!e.safe){e.safe=await pelakPrepareDraftImage(e.file);if(!e.removed&&e.owner===owner()&&e.safe!==e.file){const prepared=objectUrl(e.safe);if(prepared)e.preview=prepared;}paint();}
   if(e.safe.size>10485760)throw Error('size');
   if(navigator.onLine===false){e.state='queued';return;}
   if(e.removed||e.owner!==owner())return;
   if(!e.path)e.path=e.owner+'/preupload/'+crypto.randomUUID()+'.jpg';
   e.state='uploading';paint();
   // Hash in parallel with transfer; final save shares the same promise.
   void pelakDraftPhotoDigest(e.file).catch(()=>{});
   e.controller=typeof AbortController==='function'?new AbortController():null;
   const options={signal:e.controller?.signal,active:()=>!e.removed&&e.owner===owner()};
   await pelakTransferVehiclePhoto(bucket(),e,e.owner,options,2);
   if(!e.removed&&e.owner===owner())e.state='uploaded';
  }catch(error){if(e.removed||e.owner!==owner())return;if(navigator.onLine===false){e.state='queued';return;}e.retryable=pelakVehicleStorageRetryable(error)||pelakVehicleStorageAmbiguous(error);e.state='failed'}finally{e.controller=null;}
 }
 function filesRemove(f){replacements.delete(f);files=files.filter(x=>x!==f);input.value='';sync();}
 function reset(){replacements.clear();previews.clear();if(savedGrid){savedGrid.replaceChildren();savedGrid.hidden=true;}files=[];selectionError='';input.value='';for(const e of entries.values())release(e);entries.clear();grid.replaceChildren();status.textContent='0 / 8';paint();}
 window.pelakResetEarlyPhotos=reset;
 function bindAuth(){if(typeof db!=='undefined'&&db?.auth&&boundDb!==db){boundDb=db;db.auth.onAuthStateChange(()=>setTimeout(accountChanged,0));}}
 function capture(){
  if(window.pelakSavingListing)return;
  // Copy the browser's selection first. Do not clear the iOS picker on receipt.
  const picked=Array.from(input.files||[]);
  if(!picked.length)return;
  accountChanged();bindAuth();
  const existing=new Set(files.map(signature));
  let limit=false,large=false,invalid=false,added=false;
  for(const f of picked){
   if(existing.has(signature(f)))continue;
   if(!validFile(f)||f.size===0){invalid=true;continue;}
   if(f.size>10485760){large=true;continue;}
   if(files.length+previous()-replacements.size+smartShots.length>=8){limit=true;continue;}
   files.push(f);existing.add(signature(f));added=true;
  }
  if(limit||large||invalid)selectionError=[limit?'حداکثر ۸ عکس مجاز است.':'',large?'حجم هر عکس باید حداکثر ۱۰ مگابایت باشد.':'',invalid?'عکس قابل خواندن نیست؛ یک عکس دیگر انتخاب کن.':''].filter(Boolean).join(' ');
  else if(added)selectionError='';
  if(added)sync();else paint();
 }
 input.addEventListener('input',capture);
 input.addEventListener('change',capture);
 window.addEventListener('pelak:db-ready',()=>{bindAuth();accountChanged();pump()});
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
  paint();
  let saved=false;
  try{
  // A queued job may start after an earlier job completes; wait only for selected jobs.
  for(const e of chosen){if(!e||e.owner!==currentOwner)continue;
   while(e.state==='queued'||e.pending){if(e.pending)await e.pending;else{pump();if(e.pending)continue;const inFlight=[...entries.values()].map(x=>x.pending).filter(Boolean);if(!inFlight.length)break;await Promise.race(inFlight)}}
  }
  if(currentOwner!==owner())throw Error('حساب کاربری تغییر کرده است.');
  if(navigator.onLine===false)throw Error('اینترنت قطع است؛ عکس‌های ارسال‌شده محفوظ هستند. پس از اتصال دوباره ذخیره کنید.');
  // Keep the original listing folder convention for moderation and retention.
  // Copy inside Storage; the device never transmits the JPEG again if this succeeds.
  const finalEntries=[];
  for(const e of chosen)if(e&&e.owner===currentOwner&&!e.removed)e.state='uploading';paint();
  for(let i=0;i<files.length;i++){
   const e=chosen[i];if(!e||e.owner!==currentOwner||!e.safe||!e.path)continue;
   const digest=await pelakDraftPhotoDigest(files[i]);
   const replacePath=replacements.get(files[i]);
   const key=currentOwner+'|'+id+'|'+(replacePath?'replace:'+replacePath:i)+'|'+digest;e.finalKey=key;
   if(!pelakUploadedPhotoKeys.has(key)){
    const destination=currentOwner+'/'+id+'/'+e.path.split('/').pop();
    finalEntries.push({e,key,destination});
   }
  }
  for(let i=0;i<finalEntries.length;i+=2){
   await Promise.all(finalEntries.slice(i,i+2).map(async({e,key,destination})=>{
    if(owner()!==currentOwner)throw Error('حساب کاربری تغییر کرده است.');
    const options={signal:window.pelakVehicleSaveSignal,active:()=>owner()===currentOwner&&!e.removed};
    const item={path:destination,safe:e.safe,uploaded:false,attempted:false};pelakUploadedPhotoKeys.set(key,item);
    if(e.uploaded){
     item.attempted=true;let error;try{({error}=await pelakVehicleStorageCall(bucket(),'copy',[e.path,destination],options));}catch(x){error=x;}
     pelakVehiclePhotoGuard(options);
     if(!error)item.uploaded=true;
     else if([401,403].includes(pelakVehicleStorageStatus(error))||error?.code==='PELAK_VEHICLE_PHOTO_TIMEOUT')throw error;
     else{await pelakVehicleCheckRetryOwner(currentOwner,options);const proof=await pelakVehiclePhotoProbe(bucket(),destination,e.safe,options);if(proof==='saved')item.uploaded=true;else if(proof!=='missing'||pelakVehicleStorageStatus(error)===409)throw error;else item.attempted=false;}
    }
    // Failed or expired preupload can use original prepared JPEG only at the
    // same immutable final destination; never create another photo UUID.
    pelakVehiclePhotoGuard(options);
   }));
  }
  const result=await original.call(this,files,id,oldPaths,sourceKeys);
  saved=true;
  return result;
  }finally{
   // A failed save must not leave the photos locked or hide their retry controls.
   for(const e of chosen)if(e&&e.owner===currentOwner){
    e.claimed=false;if(!e.removed&&e.owner===owner())e.state=saved||pelakUploadedPhotoKeys.get(e.finalKey)?.uploaded?'uploaded':'failed';
    if(saved&&e.uploaded&&e.path&&owner()===currentOwner)void clean(e);
   }
   paint();
  }
 };
 if(input.files?.length)capture();else sync();
}
if(document.getElementById('listingForm'))install();
else document.addEventListener('DOMContentLoaded',install,{once:true});
})();
