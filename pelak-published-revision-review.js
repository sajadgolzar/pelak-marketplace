/* Staff-only second version review. Private originals are never copied directly to publication. */
(function(){
'use strict';
const allowed=new Set(['admin','super_admin']);let role,section,uid,version=0,box;
const account=()=>typeof user==='undefined'?null:user?.id;
const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x;};
const btn=(text,click)=>{const b=el('button',text);b.type='button';b.className='btn outline mini';b.onclick=click;return b;};
const active=()=>allowed.has(role)&&uid===account()&&!!uid&&section==='listings'&&document.getElementById('adminStatusFilter')?.value==='pending';
const rpc=async(name,args)=>{const {data,error}=await db.rpc(name,args);if(error)throw error;return data;};
let wasActive=false;
function mount(){
 if(box?.isConnected)return true;
 box=document.getElementById('pelakAdminPendingRevisions');
 if(!box)return false;
 document.getElementById('adminRefresh')?.addEventListener('click',()=>{if(active())void load(0);});
 return true;
}
function state(){
 if(!mount())return;
 const on=active();
 if(on&&!wasActive)void load(0);
 if(!on){box.hidden=true;version++;box.replaceChildren();}
 wasActive=on;
}
async function load(offset){
 if(!active()||!mount())return;
 box.hidden=false;
 const seq=++version,live=()=>seq===version&&active()&&!box.hidden,owner=uid;
 box.querySelector('[data-revision-queue]')?.remove();
 const list=el('div');list.dataset.revisionQueue='1';const status=el('p','در حال بارگذاری…');status.setAttribute('role','status');list.append(status);box.append(list);
 try{
  const result=await rpc('pelak_admin_published_listing_revisions',{p_offset:offset});
  if(!live())return;
  const rows=Array.isArray(result)?result:[];
  if(!rows.length&&offset>0){await load(Math.max(0,offset-50));return;}
  if(!rows.length){box.hidden=true;return;}
  status.remove();
  for(const row of rows.slice(0,50))render(row,owner,live,list,()=>load(offset));
  if(offset>0)list.append(btn('صفحهٔ قبل',()=>load(Math.max(0,offset-50))));
  if(rows.length>50)list.append(btn('صفحهٔ بعد',()=>load(offset+50)));
 }catch(e){if(live())status.textContent=['PGRST202','42883'].includes(e?.code)?'سرویس بررسی درخواست‌های ویرایش روی سرور در دسترس نیست؛ با پشتیبانی فنی تماس بگیر.':e?.code==='42501'?'حساب فعلی مجوز بررسی درخواست‌های ویرایش را ندارد.':'بارگذاری درخواست‌ها ناموفق بود. اتصال را بررسی و دوباره به‌روزرسانی کن.';}
}
const labels={title:'عنوان',make:'برند',model:'مدل',trim:'تیپ',year:'سال',mileage_km:'کارکرد',price:'قیمت',currency:'ارز',country:'کشور',city:'شهر',description:'توضیحات',vehicle_status:'وضعیت',price_negotiable:'توافقی',engine_cc:'حجم موتور',engine_power_hp:'قدرت موتور',body_condition:'بدنه',technical_condition:'وضعیت فنی',comprehensive_insurance:'بیمه بدنه',third_party_insurance:'بیمه شخص ثالث'};
function render(row,owner,live,list,refresh){
 const card=el('article');card.className='panel';card.dataset.revisionCard='1';
 const badge=el('span','ویرایش‌شده');badge.className='badge pelak-edited-badge';
 card.append(el('h4',row.fields?.title||'آگهی'),badge);
 const details=el('details');details.append(el('summary','مشاهده و بررسی کامل آگهی'));
 for(const [key,label] of Object.entries(labels)){
  const after=row.fields?.[key],before=row.base_fields?.[key];
  if(after===before)continue;
  const p=el('p');p.style.whiteSpace='pre-wrap';p.textContent=label+': '+(before??'—')+' ← '+(after??'—');details.append(p);
 }
 const status=el('p','عکس‌های تازه را قبل از تأیید جداگانه بررسی کن.');status.setAttribute('role','status');
 const final=row.image_paths.map(path=>row.base_paths.includes(path)?path:null);
 const controls=el('div');
 const reason=el('textarea');reason.rows=2;reason.maxLength=500;reason.setAttribute('aria-label','دلیل رد درخواست');
 let busy=false;
 for(const [i,path] of row.image_paths.entries()){
  const wrap=el('div');wrap.append(el('p',(final[i]?'عکس موجود ':'عکس تازه ')+(i+1)));
  wrap.append(btn('دیدن عکس',async(e)=>{
   if(!live())return;const trigger=e.currentTarget;trigger.disabled=true;
   try{
    const b=db.storage.from('car-images'),{data,error}=await b.createSignedUrl(path,180);
    if(error||!data?.signedUrl)throw error||Error('image');
    const im=new Image();im.crossOrigin='anonymous';im.src=data.signedUrl;await im.decode();
    if(!live())return;
    if(final[i]){im.alt='عکس بررسی‌شده';im.style.maxWidth='100%';wrap.append(im);return;}
    const canvas=el('canvas'),scale=Math.min(1,1400/Math.max(im.width,im.height));
    canvas.width=Math.round(im.width*scale);canvas.height=Math.round(im.height*scale);canvas.style.cssText='max-width:100%;touch-action:none';
    const ctx=canvas.getContext('2d');let start=null,mask=null;
    const pos=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(canvas.width,(e.clientX-r.left)*canvas.width/r.width)),Math.max(0,Math.min(canvas.height,(e.clientY-r.top)*canvas.height/r.height))];};
    function paint(){ctx.drawImage(im,0,0,canvas.width,canvas.height);if(mask){ctx.fillStyle='#172638';ctx.fillRect(...mask);}}
    canvas.onpointerdown=e=>{start=pos(e);canvas.setPointerCapture(e.pointerId);};
    canvas.onpointerup=e=>{if(!start)return;const end=pos(e);mask=[Math.min(start[0],end[0]),Math.min(start[1],end[1]),Math.abs(end[0]-start[0]),Math.abs(end[1]-start[1])];start=null;paint();};
    const saveCopy=btn('ذخیرهٔ نسخهٔ بررسی‌شده',async()=>{
     if(!live()||saveCopy.disabled||(!mask&&!noPlate.checked)){status.textContent='روی پلاک بکش یا تأیید کن که پلاکی دیده نمی‌شود.';return;}
     if(mask&&(mask[2]<6||mask[3]<6)){status.textContent='محدودهٔ پوشش پلاک را بزرگ‌تر کن.';return;}
     saveCopy.disabled=true;
     try{
      const source=path.split('/').pop().replace(/\.jpg$/,'');
      const finalPath=[owner,row.listing_id,row.review_token,source,crypto.randomUUID()+'.jpg'].join('/');
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));
      if(!blob||!live())throw Error('image');
      const {error}=await b.upload(finalPath,blob,{contentType:'image/jpeg',upsert:false});
      if(error)throw error;if(!live())return;
      final[i]=finalPath;status.textContent='نسخهٔ بررسی‌شدهٔ عکس آماده است.';if(final.every(Boolean))approve.disabled=false;
     }catch{if(live()){status.textContent='ذخیرهٔ نسخهٔ بررسی‌شده ممکن نشد.';saveCopy.disabled=false;}}
    });
    const label=el('label','این عکس پلاک خوانا ندارد.');const noPlate=el('input');noPlate.type='checkbox';label.prepend(noPlate);
    paint();wrap.append(el('p','در صورت دیده‌شدن پلاک، روی آن بکش تا پوشانده شود.'),canvas,label,saveCopy);
   }catch{if(live()){status.textContent='عکس قابل دریافت نیست.';trigger.disabled=false;}}
  }));
  controls.append(wrap);
 }
 const submit=async accepted=>{
  if(!live()||busy)return;
  if((accepted&&!final.every(Boolean))||(!accepted&&!reason.value.trim())){status.textContent='ابتدا عکس‌ها را کامل بررسی کن یا دلیل رد را بنویس.';return;}
  busy=true;approve.disabled=true;reject.disabled=true;
  try{
   const ok=await rpc('pelak_admin_review_published_listing_revision',{p_revision_id:row.revision_id,p_review_token:row.review_token,p_approve:accepted,p_reviewed_image_paths:accepted?final:null,p_reason:accepted?null:reason.value.trim()});
   if(!live())return;if(ok!==true)throw Error('stale');await refresh();
  }catch{if(live()){status.textContent='نتیجه ذخیره نشد؛ فهرست را تازه کن.';approve.disabled=!final.every(Boolean);reject.disabled=false;}}
  finally{busy=false;}
 };
 const approve=btn('تأیید و جایگزینی نسخهٔ عمومی',()=>submit(true)),reject=btn('رد درخواست',()=>submit(false));
 approve.disabled=!final.every(Boolean);
 details.append(controls,status,reason,approve,reject);card.append(details);list.append(card);
}
window.addEventListener('pelak:admin-role',e=>{role=e.detail?.role;uid=account();version++;wasActive=false;state();});
window.addEventListener('pelak:admin-section',e=>{section=e.detail?.section;state();});
window.addEventListener('pelak:admin-listing-status',state);
async function initialiseRole(){
 const actor=account(),seq=version;if(!actor)return;
 try{const next=await rpc('pelak_my_admin_role');if(seq!==version||actor!==account())return;role=next;uid=actor;state();}catch(_){}
}
void initialiseRole();
})();
