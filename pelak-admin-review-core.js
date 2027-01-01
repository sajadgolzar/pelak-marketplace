/* PELAK admin extension. Authorization MUST be enforced by database RPCs. */
(function(){
 if(window.pelakAdminReviewCoreReady)return;
 const get=id=>document.getElementById(id);
 let ownerHealthLoad=null;
 function syncOwnerHealth(){
  const owner=role==='super_admin'&&roleUserId===user?.id;
  if(window.pelakSyncOwnerHealth){window.pelakSyncOwnerHealth(owner?'super_admin':null);return;}
  if(!owner||ownerHealthLoad)return;
  ownerHealthLoad=window.pelakLoadScreenScript('/pelak-owner-health.js?v=2')
   .then(()=>window.pelakSyncOwnerHealth?.(role==='super_admin'&&roleUserId===user?.id?'super_admin':null))
   .catch(()=>{}).finally(()=>{ownerHealthLoad=null;});
 }
 window.pelakLazyOwnerHealthV2=true;
 window.addEventListener('pelak:admin-role',syncOwnerHealth);
 let role=null, adminRows=[], roleUserId=null, retryTimer=null, retryCount=0, roleRequest=0;
 let reviewOffset=0,reviewMatching=0,reviewRequest=0,adminPhotoObserver=null;const reviewPageSize=30;
 window.pelakUnifiedCategoryReviewV2=true;
 let reviewCategory='all',categoryReviewControls=null;
 function syncCategoryReviewControls(){
  const api=window.PelakCategories?.adminQueue;
  const enabled=api&&role==='super_admin';
  if(!enabled){if(categoryReviewControls)categoryReviewControls.hidden=true;reviewCategory='all';return null;}
  if(!categoryReviewControls){
   const label=document.createElement('label'),select=document.createElement('select');
   label.textContent='دستهٔ آگهی ';label.dataset.pelakAdminCategoryFilter='1';label.style.display='block';label.style.marginBottom='8px';
   select.setAttribute('aria-label','فیلتر دستهٔ آگهی‌های مدیریت');
   for(const [value,name] of Object.entries({all:'همهٔ دسته‌ها',car:'خودرو',...api.queueLabels})){
    const o=document.createElement('option');o.value=value;o.textContent=name;select.append(o);
   }
   select.onchange=()=>{reviewCategory=select.value;reviewOffset=0;void refreshAdmin();};
   label.append(select);get('adminReviewPagination').prepend(label);categoryReviewControls=label;
  }
  categoryReviewControls.hidden=false;
  const select=categoryReviewControls.querySelector('select');select.value=reviewCategory;
  window.PelakSearchableSelect?.(select,{label:'دستهٔ آگهی',placeholder:'جست‌وجو در دسته‌ها'});
  select.dispatchEvent(new Event('pelak:searchable-sync'));
  return api;
 }

 const escapeHTML=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function notice(s,error=false){const n=get('adminMessage');n.textContent=s;n.className='notice '+(error?'error':'success');}
 async function rpc(name,args={}){const {data,error}=await db.rpc(name,args);if(error)throw error;return data;}
 async function checkAdmin(){
  if(retryTimer){clearTimeout(retryTimer);retryTimer=null;}
  const request=++roleRequest;
  const uid=(typeof user!=='undefined'&&user?.id)||null;
  if(!db||!uid){role=null;roleUserId=null;retryCount=0;clearAdminReview();window.dispatchEvent(new CustomEvent('pelak:admin-role',{detail:{role:null}}));return;}
  if(roleUserId!==uid){role=null;roleUserId=uid;retryCount=0;clearAdminReview();window.dispatchEvent(new CustomEvent('pelak:admin-role',{detail:{role:null}}));}
  try{
   const next=await rpc('pelak_my_admin_role');
   if(request!==roleRequest||uid!==user?.id)return;
   const allowed=['super_admin','owner','admin','moderator','editor'];
   role=allowed.includes(next)?next:null;retryCount=0;
   window.dispatchEvent(new CustomEvent('pelak:admin-role',{detail:{role}}));
   get('adminOwnerTools').classList.toggle('hidden',role!=='super_admin');
   if(!role){clearAdminReview();return;}
   get('adminRoleLabel').textContent=({super_admin:'مدیر اصلی — مجوز حذف دائمی',owner:'مدیر',admin:'مدیر',moderator:'مدیر محدود',editor:'ویرایشگر'})[role];
   await refreshAdmin();
  }catch(e){
   if(request!==roleRequest||uid!==user?.id)return;
   console.warn('بررسی نقش مدیریت موقتاً ناموفق:',e.message);
   // Keep the last verified role for the SAME authenticated account; SQL remains authoritative.
   // Recheck after reconnection without requiring the user to reload the whole site.
   const wait=Math.min(20000,1200*Math.pow(1.7,Math.min(retryCount++,6)));
   retryTimer=setTimeout(checkAdmin,wait);
   if(role)notice('اتصال مدیریت موقتاً قطع است؛ دوباره بررسی می‌شود.',true);
  }
 }
 window.pelakCheckAdminAgain=checkAdmin;
 window.addEventListener('online',()=>{if(user)checkAdmin();});
 get('pelakMenuTrigger')?.addEventListener('click',()=>{if(user&&!role)checkAdmin();});
 function clearAdminReview(){
  reviewRequest++;reviewOffset=0;reviewMatching=0;adminRows=[];window.pelakAdminRows=[];
  adminPhotoObserver?.disconnect();adminPhotoObserver=null;
  get('adminListings')?.replaceChildren();
  get('adminStatusFilter').value='pending';reviewCategory='all';if(categoryReviewControls)categoryReviewControls.hidden=true;
  for(const [id,label] of [['adminTotal','کل: —'],['adminDraft','پیش‌نویس: —'],['adminPublished','منتشرشده: —'],['adminPageInfo','—']])if(get(id))get(id).textContent=label;
  for(const id of ['adminPagePrev','adminPageNext'])if(get(id))get(id).disabled=true;
 }
 function reviewControls(busy=false){
  get('adminPagePrev').disabled=busy||reviewOffset===0;
  get('adminPageNext').disabled=busy||reviewOffset+reviewPageSize>=reviewMatching;
  get('adminPageInfo').textContent=busy?'در حال دریافت…':reviewMatching?((reviewOffset+1).toLocaleString('fa-IR')+' تا '+Math.min(reviewOffset+reviewPageSize,reviewMatching).toLocaleString('fa-IR')+' از '+reviewMatching.toLocaleString('fa-IR')):'۰ آگهی';
 }
 function adminRiskLabel(r){
  if(r.listing_status!=='draft')return '';
  if(r.risk_score==null)return 'هنوز امتیازدهی نشده';
  return r.risk_score>=70?'اولویت بررسی بالا':r.risk_score>=25?'نیازمند توجه':'بدون نشانه پرخطر در بررسی اولیه';
 }
 function adminRiskReasons(r){
  const reasons=[];
  if(r.similar_listing)reasons.push('مشخصات مشابه');
  if(r.shared_photo_path||r.repeated_photo_path)reasons.push('مسیر عکس تکراری');
  if(Number(r.recent_submissions)>=5)reasons.push('چند ارسال در یک ساعت');
  if(r.photo_limit_mismatch)reasons.push('تعداد عکس نیازمند بررسی');
  return reasons.join(' · ');
 }
 // The existing vehicle RPC has separate archived and sold states.
 // Both belong in the inactive tab, without widening the RPC's permissions.
 async function reviewVehiclePage(status,offset){
  const read=(p_status,p_offset,p_limit)=>rpc('pelak_admin_review_page_v1',{p_status,p_risk:'all',p_offset,p_limit});
  const first=await read(status,offset,reviewPageSize);
  if(status!=='archived')return first;
  if(!first||!Array.isArray(first.rows)||first.rows.length>reviewPageSize||!Number.isSafeInteger(Number(first.matching)))throw Error('پاسخ صفحه مدیریت معتبر نیست.');
  const used=first.rows.length,remaining=reviewPageSize-used;
  const sold=await read('sold',Math.max(0,offset-Number(first.matching)),Math.max(1,remaining));
  if(!sold||!Array.isArray(sold.rows)||sold.rows.length>Math.max(1,remaining)||!Number.isSafeInteger(Number(sold.matching)))throw Error('پاسخ آگهی‌های خاتمه‌یافته معتبر نیست.');
  return {...first,rows:[...first.rows,...sold.rows.slice(0,remaining)],matching:Number(first.matching)+Number(sold.matching)};
 }
 async function refreshAdmin(){if(!role||!user)return;
  const uid=user.id,verifiedRole=role,request=++reviewRequest,active=()=>request===reviewRequest&&uid===user?.id&&role===verifiedRole;
  adminPhotoObserver?.disconnect();adminPhotoObserver=null;adminRows=[];window.pelakAdminRows=[];get('adminListings').replaceChildren();for(const id of ['adminTotal','adminDraft','adminPublished'])get(id).textContent='—';reviewControls(true);
  try{
   const statusFilter=get('adminStatusFilter').value;
   const queue=syncCategoryReviewControls(),category=reviewCategory;
   const includeCars=!queue||category==='all'||category==='car',includeCategories=!!queue&&category!=='car';
   const scope={status:statusFilter,category};
   const catCount=status=>includeCategories?queue.categoryReviewCount(db,{status,category}).catch(()=>null):Promise.resolve(role==='super_admin'&&!queue?null:0);
   const catCounts=['all','draft','published'].map(catCount),catTotals=Promise.all(catCounts);
   const [result,categoryCount,categoryTotals]=await Promise.all([
    includeCars?reviewVehiclePage(statusFilter,reviewOffset):Promise.resolve({rows:[],matching:0,counts:{total:0,draft:0,published:0}}),
    (['all','draft','published'].includes(statusFilter)?catCounts[['all','draft','published'].indexOf(statusFilter)]:catCount(statusFilter)),catTotals
   ]);
   if(!active())return;
   if(!result||!Array.isArray(result.rows)||result.rows.length>reviewPageSize||!Number.isSafeInteger(Number(result.matching)))throw Error('پاسخ صفحه مدیریت معتبر نیست.');
   const carMatching=Number(result.matching);reviewMatching=carMatching+(categoryCount??0);
   if(categoryCount!==null&&reviewOffset>0&&reviewOffset>=reviewMatching){reviewOffset=reviewMatching?Math.floor((reviewMatching-1)/reviewPageSize)*reviewPageSize:0;return refreshAdmin();}
   let rows=result.rows;
   get('adminMessage').classList.add('hidden');
   if(rows.length){
    const {data:details,error:detailsError}=await db.from('listings').select('*').in('id',rows.map(x=>x.id));
    if(!active())return;
    if(detailsError)notice('اطلاعات کامل برای بررسی در دسترس نیست: '+detailsError.message,true);
    else{
     const byId=new Map((details||[]).map(r=>[r.id,r]));
     rows=rows.map(r=>({...r,...(byId.get(r.id)||{}),_fullReviewAllowed:byId.has(r.id)}));
     if(rows.some(r=>!r._fullReviewAllowed))notice('برخی آگهی‌ها برای بررسی کامل در دسترس نیستند.',true);
    }
   }
   if(rows.length){
    const revisionResult=await db.from('pelak_listing_rejections')
      .select('listing_id,review_state')
      .in('listing_id',rows.map(r=>r.id));
    if(!active())return;
    if(!revisionResult.error){
     const editedIds=new Set((revisionResult.data||[])
      .filter(r=>r.review_state==='resubmitted')
      .map(r=>String(r.listing_id)));
     rows=rows.map(r=>({...r,_edited:editedIds.has(String(r.id))}));
    }
   }
   if(statusFilter==='pending')rows=rows.filter(r=>r.listing_status==='draft');
   let categoryRows=[],categoryError=categoryCount===null;
   if(includeCategories&&categoryCount){
    const page=queue.partitionReviewPage({offset:reviewOffset,limit:reviewPageSize,carCount:carMatching,carRows:rows.length,includeCars,includeCategories});
    if(page.limit&&page.offset<categoryCount){
     try{categoryRows=await queue.categoryReviewRows(db,{...scope,...page});}catch{categoryError=true;}
     if(!active())return;
    }
   }
   if(categoryError||categoryTotals.some(n=>n===null))notice('اطلاعات همهٔ دسته‌ها هنوز کامل دریافت نشده؛ لطفاً به‌روزرسانی کن.',true);
   // Alternate the two existing paginated sources so other categories are
   // immediately visible rather than buried after all vehicle cards.
   adminRows=[];for(let i=0;i<Math.max(rows.length,categoryRows.length);i++){
    if(rows[i])adminRows.push(rows[i]);if(categoryRows[i])adminRows.push(categoryRows[i]);
   }window.pelakAdminRows=rows;
   const carCounts=result.counts;
   const summary=[['adminTotal','کل آگهی‌ها','total',categoryTotals[0]],['adminDraft','پیش‌نویس','draft',categoryTotals[1]],['adminPublished','منتشرشده','published',categoryTotals[2]]];
   for(const [id,title,key,categoryTotal] of summary){
    const carTotal=carCounts?.[key],valid=Number.isSafeInteger(carTotal)&&carTotal>=0&&Number.isSafeInteger(categoryTotal)&&categoryTotal>=0;
    get(id).textContent=title+': '+(valid?(carTotal+categoryTotal).toLocaleString('fa-IR'):'—');
    get(id).hidden=false;
   }
   renderAdmin();reviewControls();window.pelakRefreshAdminPendingCounts?.();
   if(categoryError)get('adminPageInfo').textContent='فهرست ناقص — به‌روزرسانی';
  }catch(e){if(active()){reviewMatching=0;reviewControls();notice('خطا در دریافت فهرست مدیریت: '+e.message,true);}}
 }
 function adminPhotoOnDemand(el,item,request,uid){
  if(!item._fullReviewAllowed||!Array.isArray(item.image_paths)||!item.image_paths.length)return;
  const run=async()=>{
   try{
    if(request!==reviewRequest||uid!==user?.id||!role||!el.isConnected)return;
    const {data,error}=await db.storage.from('car-images').createSignedUrl(item.image_paths[0],600);
    if(request!==reviewRequest||uid!==user?.id||!role||!el.isConnected)return;
    if(error||!data?.signedUrl){el.textContent='تصویر قابل نمایش نیست';return;}
    const img=document.createElement('img');img.className='pelak-admin-thumb';img.alt='تصویر خودرو';img.loading='lazy';img.src=data.signedUrl;el.replaceWith(img);
   }catch(_){if(el.isConnected&&request===reviewRequest&&uid===user?.id)el.textContent='تصویر قابل نمایش نیست';}
  };
  if(adminPhotoObserver){el._pelakLoadAdminPhoto=run;adminPhotoObserver.observe(el);}
  else run();
 }
 function renderAdmin(){const target=get('adminListings');target.replaceChildren();adminPhotoObserver?.disconnect();adminPhotoObserver=null;
  if(typeof IntersectionObserver==='function')adminPhotoObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){adminPhotoObserver?.unobserve(entry.target);entry.target._pelakLoadAdminPhoto?.();}},{rootMargin:'160px'});
  const rows=adminRows,request=reviewRequest,uid=user?.id;
  if(!rows.length){target.textContent='';const empty=document.createElement('div');empty.className='empty';empty.textContent=get('adminStatusFilter').value==='pending'?'آگهی تازه‌ای در انتظار تأیید نیست.':'آگهی‌ای برای نمایش وجود ندارد.';target.append(empty);return;}
  for(const item of rows){
   if(item._pelakCategoryReview){
    if(role==='super_admin'&&window.PelakCategories?.adminQueue){
     const active=()=>request===reviewRequest&&uid===user?.id&&role==='super_admin';
     target.append(window.PelakCategories.adminQueue.categoryReviewCard(document,db,item,{active,refresh:refreshAdmin,notice}));
    }
    continue;
   }
   const el=document.createElement('article');el.className='car-card';
   el.innerHTML=(item._url?'<img class="pelak-admin-thumb" src="'+escapeHTML(item._url)+'" alt="تصویر آگهی">': '<div class="pelak-admin-no-photo">'+(item._imageError?'تصویر قابل نمایش نیست':'تصویر آگهی موجود نیست')+'</div>')+'<h3>'+escapeHTML(item.title)+'</h3><div class="meta">'+escapeHTML([item.make,item.model,item.trim,item.year].filter(Boolean).join(' · '))+'</div><p class="meta">وضعیت: '+escapeHTML(({draft:'پیش‌نویس',published:'منتشرشده',archived:'غیرفعال / بایگانی',sold:'فروخته‌شده'})[item.listing_status]||item.listing_status)+' | شناسه: <span dir="ltr">'+escapeHTML(item.id)+'</span></p>';
   {const label=document.createElement('span');label.className='badge';label.textContent='خودرو';el.prepend(label);}
   if(item._edited){
    const edited=document.createElement('span');
    edited.className='badge';
    edited.textContent='✎ ویرایش‌شده';
    edited.style.cssText='display:inline-flex;margin:5px 0;background:#fff3d8;color:#80520a;border:1px solid #e8c98f';
    el.append(edited);
   }
   if(item.listing_status==='draft'){const risk=document.createElement('p');risk.className='meta';risk.textContent=adminRiskLabel(item)+(adminRiskReasons(item)?' — '+adminRiskReasons(item):'');el.append(risk);}
   const review=document.createElement('button');review.type='button';review.className='btn primary mini';review.textContent='مشاهده و بررسی کامل آگهی';review.disabled=!item._fullReviewAllowed;
   review.onclick=()=>{if(typeof window.pelakOpenDetails==='function')window.pelakOpenDetails(item,{admin:true,role,afterChange:refreshAdmin});};
   el.append(review);
   const bar=document.createElement('div');bar.className='card-actions';
   for(const [label,status] of (item.listing_status==='published'?[['غیرفعال‌سازی','archived']]:[])){
    const btn=document.createElement('button');btn.type='button';btn.className='btn outline mini';btn.textContent=label;btn.disabled=item.listing_status===status;
    btn.onclick=async()=>{if(!confirm('وضعیت این آگهی تغییر کند؟'))return;btn.disabled=true;try{await rpc('admin_change_listing_status',{p_listing_id:item.id,p_new_status:status});notice('وضعیت آگهی تغییر کرد.');await refreshAdmin();await loadPublic();}catch(e){notice(e.message,true);btn.disabled=false;}};bar.append(btn);
   }
   if(role==='super_admin'){
    const del=document.createElement('button');del.type='button';del.className='btn outline mini';del.textContent='حذف دائمی';
    del.onclick=async()=>{
     if(!confirm('حذف دائمی این آگهی و تمام عکس‌های متصل به آن؟ این کار قابل بازگشت نیست.'))return;
     const answer=prompt('برای تأیید نهایی واژه «حذف» را تایپ کن:');if(answer!=='حذف')return;
     del.disabled=true;
     try{
      // Step 1: owner authorization and authoritative image paths come from the server.
      // This archives the listing FIRST so a partial cleanup cannot leave it publicly visible.
      notice('در حال بررسی مجوز مالک و بایگانی آگهی…');
      const prepared=await rpc('pelak_super_admin_prepare_delete_listing',{p_listing_id:item.id});
      if(!prepared||prepared.listing_id!==item.id||!Array.isArray(prepared.image_paths)){
       throw Error('پاسخ مرحله آماده‌سازی حذف از سرور معتبر نیست؛ هیچ عکسی حذف نشد.');
      }
      const images=[...new Set(prepared.image_paths.filter(x=>typeof x==='string'&&x.trim()))];
      if(images.length){
       notice('در حال پاک‌سازی '+images.length+' عکس از فضای ذخیره‌سازی…');
       const {error:removeError}=await db.storage.from('car-images').remove(images);
       // Even if Storage reports an error, finalization independently verifies that no linked files remain.
       if(removeError)console.warn('Storage removal returned a warning:',removeError.message);
      }
      // Step 2: server refuses to delete the listing until no linked files remain in Storage.
      notice('در حال تأیید نهایی حذف آگهی و عکس‌ها…');
      const ok=await rpc('pelak_super_admin_finalize_delete_listing',{p_listing_id:item.id});
      if(ok!==true)throw Error('حذف رکورد از سمت سرور تأیید نشد.');
      notice('آگهی و عکس‌های متصل به آن حذف شدند.');
      adminRows=adminRows.filter(row=>row.id!==item.id);renderAdmin();
      await refreshAdmin();await loadPublic();
     }catch(e){
      notice('حذف کامل نشده: '+(String(e.message).includes('schema cache')?'ابتدا SQL همراه نسخه 5.23 را در Supabase فعال کن. ':e.message)+' — آگهی را دوباره بررسی کن. اگر عملیات پس از آماده‌سازی متوقف شده باشد، آگهی بایگانی می‌ماند و می‌توان حذف را بعداً تکمیل کرد.',true);
      try{await refreshAdmin();await loadPublic();}catch(_){}
     }finally{del.disabled=false;}
    };
    bar.append(del);
   }
   el.append(bar);target.append(el);const photo=el.querySelector('.pelak-admin-no-photo');if(photo)adminPhotoOnDemand(photo,item,request,uid);
  }
 }
 get('adminRefresh').onclick=refreshAdmin;
 get('adminStatusFilter').onchange=()=>{reviewOffset=0;refreshAdmin();};
 document.addEventListener('pelak:searchable-select-ready',()=>{if(categoryReviewControls&&!categoryReviewControls.hidden)syncCategoryReviewControls();});
 window.addEventListener('pelak:category-admin-ready',()=>{if(role==='super_admin'&&!get('adminPanel').classList.contains('hidden')){reviewOffset=0;void refreshAdmin();}});
 window.addEventListener('pelak:admin-section',e=>{if(e.detail?.section!=='listings'||!role)return;reviewOffset=0;get('adminStatusFilter').value='pending';refreshAdmin();});
 get('adminPagePrev').onclick=()=>{reviewOffset=Math.max(0,reviewOffset-reviewPageSize);refreshAdmin();};
 get('adminPageNext').onclick=()=>{if(reviewOffset+reviewPageSize<reviewMatching){reviewOffset+=reviewPageSize;refreshAdmin();}};
 get('adminGrant').onclick=async()=>{const id=get('adminUserId').value.trim(),r=get('adminGrantRole').value;if(!confirm('این دسترسی مدیریتی اعطا شود؟'))return;try{await rpc('pelak_owner_set_admin',{p_user_id:id,p_role:r});notice('دسترسی مدیریتی ثبت شد.');}catch(e){notice(e.message,true);}};
 get('adminRevoke').onclick=async()=>{const id=get('adminUserId').value.trim();if(!confirm('دسترسی این مدیر لغو شود؟'))return;try{await rpc('pelak_owner_set_admin',{p_user_id:id,p_role:null});notice('دسترسی لغو شد.');}catch(e){notice(e.message,true);}};
 // Observe login changes without replacing existing authentication logic.
 const wait=setInterval(()=>{if(typeof db!=='undefined'&&db){clearInterval(wait);db.auth.onAuthStateChange(()=>setTimeout(checkAdmin,250));checkAdmin();}},300);
 setTimeout(()=>clearInterval(wait),30000);
 window.pelakAdminReviewCoreReady=true;
})();
