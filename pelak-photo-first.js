/* Staged photo-first listing form. Private uploads only; final save still owns attachment. */
(()=>{'use strict';
const text={fa:['عکس خودرو','مشخصات خودرو','قیمت، تماس و ثبت','عکس‌ها خصوصی هستند؛ هم‌زمان با تکمیل اطلاعات ارسال می‌شوند.','مشخصات خودرو را تکمیل کنید.','قیمت، موقعیت، تماس و توضیحات را تکمیل و پیش‌نویس را ذخیره کنید.','در صف ارسال','آماده‌سازی','در حال ارسال','ارسال شد','ارسال ناموفق؛ تلاش مجدد هنگام ذخیره','عکس‌های ارسال‌شده','تلاش مجدد','ابتدا برند، مدل و سال را انتخاب کنید.','عکس خودرو'],en:['Photos','Vehicle details','Price, contact and save','Photos are private and upload while you complete the form.','Complete vehicle details.','Complete price, location, contact and description, then save.','Queued','Preparing','Uploading','Uploaded','Upload failed; retry on save','Photos uploaded','Retry','Select make, model and year first.','Car photo'],ar:['صور السيارة','مواصفات السيارة','السعر والتواصل والحفظ','الصور خاصة ويتم رفعها أثناء إكمال البيانات.','أكمل مواصفات السيارة.','أكمل السعر والموقع والتواصل والوصف ثم احفظ.','في الانتظار','جارٍ التجهيز','جارٍ الرفع','تم الرفع','تعذر الرفع؛ ستتم إعادة المحاولة عند الحفظ','الصور المرفوعة','إعادة المحاولة','اختر العلامة والطراز والسنة أولاً.','صورة السيارة'],ka:['ფოტოები','ავტომობილის მონაცემები','ფასი და შენახვა','ფოტოები კერძოა და იტვირთება ფორმის შევსებისას.','შეავსეთ ავტომობილის მონაცემები.','შეავსეთ ფასი, მდებარეობა და საკონტაქტო მონაცემები.','რიგშია','მზადდება','იტვირთება','ატვირთულია','ატვირთვა ვერ მოხერხდა; ხელახლა სცადეთ შენახვისას','ატვირთული ფოტოები','ხელახლა ცდა','აირჩიეთ მარკა, მოდელი და წელი.','ავტომობილის ფოტო']};
function install(){
 const form=document.getElementById('listingForm'),input=document.getElementById('photos'),status=document.getElementById('pelakPhotoStatus'),next=document.getElementById('pelakStepNext'),back=document.getElementById('pelakStepBack'),legacy=window.pelakShowListingStep;
 if(!form||!input||!status||!next||!back||typeof legacy!=='function'||typeof uploadFiles!=='function'||form.dataset.pelakPhotoFirst)return;
 const parts=[1,2,3,4].map(n=>form.querySelector('[data-pelak-step="'+n+'"]'));
 const tabs=[...form.querySelectorAll('[data-step-indicator]')],photoField=input.closest('.field');
 if(parts.some(x=>!x)||tabs.length!==4||!photoField)return;
 form.dataset.pelakPhotoFirst='1';
 const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
 const lang=()=>text[document.documentElement.lang]||text.fa;
 const owner=()=>typeof user!=='undefined'?user?.id:null;
 const bucket=()=>db.storage.from('car-images');
 const photoPart=el('section','pelak-listing-step');photoPart.dataset.pelakPhotoFirstSection='1';
 const photoTitle=el('h4','pelak-step-title span-all'),hint=el('p','hint span-all'),grid=el('div','pelak-early-photo-grid span-all');
 grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(95px,1fr));gap:8px';
 const summary=el('p','hint span-all');summary.setAttribute('role','status');summary.setAttribute('aria-live','polite');
 form.querySelector('.pelak-step-header').after(summary,photoPart);
 photoPart.append(photoTitle,hint,photoField,grid);
 const retry=el('button','btn outline');retry.type='button';photoPart.append(retry);retry.hidden=true;
 const entries=new Map();let running=0,stage=0,invalidScheduled=false,account=owner();
 const selected=()=>Array.from(input.files||[]);
 function paint(){
  const t=lang();photoTitle.textContent=t[0];hint.textContent=t[3];retry.textContent=t[12];
  const files=selected(),active=files.map(f=>entries.get(f)).filter(Boolean);
  summary.textContent=files.length?t[11]+': '+active.filter(e=>e.state==='uploaded').length+' / '+files.length:'';
  summary.hidden=!files.length;retry.hidden=!active.some(e=>e.state==='failed'&&!e.claimed);
  for(const e of active)if(e.label)e.label.textContent=t[{queued:6,preparing:7,uploading:8,uploaded:9,failed:10}[e.state]||6];
 }
 function show(n){
  stage=Math.max(0,Math.min(2,n));legacy(stage===2?4:1);
  photoPart.hidden=stage!==0;photoPart.classList.toggle('is-active',stage===0);
  parts.forEach((p,i)=>{const visible=stage===1?i===0:stage===2&&i>0;p.hidden=!visible;p.classList.toggle('is-active',visible)});
  const t=lang();tabs.forEach((tab,i)=>{tab.hidden=i>=3;tab.classList.toggle('is-active',i===stage);tab.classList.toggle('is-done',i<stage);if(i===stage)tab.setAttribute('aria-current','step');else tab.removeAttribute('aria-current');const label=tab.querySelector('span');if(label&&i<3)label.textContent=t[i]});
  const intro=document.getElementById('pelakStepIntro');if(intro)intro.textContent=t[3+stage];
  back.hidden=stage===0;next.hidden=stage===2;paint();
 }
 function checkSpecs(){
  const get=id=>document.getElementById(id),make=get('make').value.trim(),model=get('model').value.trim(),year=get('year').value;
  if(make&&model&&year&&!get('title').value.trim())get('title').value=[make,model,get('trim').value.trim(),year].filter(Boolean).join(' ');
  if(!make||!model||!year){document.getElementById('pelakStepError').textContent=lang()[13];return false}
  for(const field of parts[0].querySelectorAll('input,select,textarea'))if(!field.checkValidity()){field.reportValidity();return false}
  return true;
 }
 function move(n){if(window.pelakSavingListing)return;if(n>stage&&stage===1&&!checkSpecs())return;show(n);form.querySelector('.pelak-step-header')?.scrollIntoView({block:'start'});}
 document.addEventListener('click',e=>{if(e.target.closest('#pelakStepNext,#pelakStepBack')){e.preventDefault();e.stopImmediatePropagation();move(stage+(e.target.closest('#pelakStepNext')?1:-1));}},true);
 document.addEventListener('submit',e=>{if(e.target!==form)return;if(stage!==2){e.preventDefault();e.stopImmediatePropagation();move(stage+1);return;}if(!checkSpecs()){e.preventDefault();e.stopImmediatePropagation();show(1);return;}},true);
 form.addEventListener('invalid',e=>{if(invalidScheduled)return;invalidScheduled=true;const wanted=parts[0].contains(e.target)?1:photoPart.contains(e.target)?0:2;if(wanted!==stage)show(wanted);queueMicrotask(()=>{invalidScheduled=false})},true);
 // Old external callers use logical steps 1..4. Preserve their validation paths.
 window.pelakShowListingStep=n=>show(n===1?0:2);
 function release(e){
  if(e.preview)URL.revokeObjectURL(e.preview);
  e.removed=true;
  if(!e.claimed&&!e.pending&&e.path&&e.owner===owner())void clean(e);
 }
 async function clean(e){try{if(!e.claimed&&e.owner===owner()&&e.path&&e.uploaded)await bucket().remove([e.path])}catch(_){/* Release blocked until server retention cleanup is verified. */}}
 function sync(){
  const files=selected().slice(0,8),keep=new Set(files);
  for(const [f,e] of entries)if(!keep.has(f)||e.owner!==owner()){entries.delete(f);release(e)}
  grid.replaceChildren();
  for(const f of files){
   let e=entries.get(f);
   if(!e&&owner()){
    e={file:f,owner:owner(),state:'queued',claimed:false,removed:false,preview:URL.createObjectURL(f),path:null,safe:null,uploaded:false,attempted:false,pending:null};
    entries.set(f,e);
   }
   if(!e)continue;
   const box=el('div');box.style.cssText='min-width:0;border:1px solid #dfe4ec;border-radius:10px;padding:5px';
   const im=el('img');im.alt=lang()[14];im.src=e.preview;im.style.cssText='width:100%;height:78px;object-fit:cover;border-radius:6px';e.label=el('small');box.append(im,e.label);grid.append(box);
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
   if(!e.safe)e.safe=await pelakPrepareDraftImage(e.file);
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
 input.addEventListener('change',sync);
 window.addEventListener('online',()=>{for(const e of entries.values())if(e.state==='failed'&&e.retryable&&!e.claimed)e.state='queued';pump()});
 window.addEventListener('offline',paint);
 // Do not upload one person's selection to a different authenticated account.
 function accountChanged(){const nextOwner=owner();if(account===nextOwner)return;if(account!==null){input.value='';for(const e of entries.values())release(e);entries.clear();}account=nextOwner;sync()}
 if(typeof db!=='undefined'&&db?.auth)db.auth.onAuthStateChange(()=>setTimeout(accountChanged,0));
 form.addEventListener('reset',()=>setTimeout(()=>{sync();show(0)},0));
 document.getElementById('resetForm')?.addEventListener('click',()=>setTimeout(()=>{sync();show(0)},0));
 window.addEventListener('pelak:language-changed',()=>show(stage));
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
 show(0);sync();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();