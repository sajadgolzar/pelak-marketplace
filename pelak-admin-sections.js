(function(){'use strict';
 const titles={
  fa:{followup:'✎ ثبت‌های ناتمام',accounts:'👤 ورود حساب‌ها',stats:'📊 آمار',reports:'🚩 گزارش آگهی',listings:'🚗 آگهی‌ها',showrooms:'🏬 نمایشگاه‌ها',support:'💬 پشتیبانی',bugs:'🛠 گزارش خطا',access:'🔐 دسترسی مدیران',waiting:'در حال آماده‌سازی این بخش…'},
  en:{followup:'✎ Unfinished listings',accounts:'👤 Account sign-ins',stats:'📊 Statistics',reports:'🚩 Listing reports',listings:'🚗 Listings',showrooms:'🏬 Showrooms',support:'💬 Support',bugs:'🛠 Bug reports',access:'🔐 Admin access',waiting:'Preparing this section…'},
  ar:{followup:'✎ إعلانات غير مكتملة',accounts:'👤 تسجيل الدخول',stats:'📊 الإحصاءات',reports:'🚩 بلاغات الإعلانات',listings:'🚗 الإعلانات',showrooms:'🏬 المعارض',support:'💬 الدعم',bugs:'🛠 تقارير الأخطاء',access:'🔐 صلاحيات الإدارة',waiting:'جارٍ تجهيز القسم…'},
  ka:{followup:'✎ დაუსრულებელი განცხადებები',accounts:'👤 ანგარიშში შესვლები',stats:'📊 სტატისტიკა',reports:'🚩 განცხადების საჩივრები',listings:'🚗 განცხადებები',showrooms:'🏬 ავტოსალონები',support:'💬 მხარდაჭერა',bugs:'🛠 ხარვეზები',access:'🔐 ადმინისტრატორები',waiting:'სექცია იტვირთება…'}
 };
 function init(){
  const root=document.getElementById('adminPanel');
  const main=root?.querySelector('.wrap > .panel');
  if(document.getElementById('pelakAdminTabs'))return true;
  if(!main)return false;
  const stats=document.getElementById('adminTotal')?.parentElement;
  const filter=document.getElementById('adminReviewPagination');
  const listing=document.getElementById('adminListings');
  const owner=document.getElementById('adminOwnerTools');
  if(!stats||!filter||!listing||!owner)return false;
  const nav=document.createElement('div');nav.id='pelakAdminTabs';nav.setAttribute('role','group');nav.setAttribute('aria-label','بخش‌های مدیریت');
  const panes={},tabs={},headings={},closers={};
  const adminRefresh=document.getElementById('adminRefresh');
  const sections=['listings','stats','accounts','followup','showrooms','reports','support','bugs','access'];
  for(const id of sections){
   const pane=document.createElement('section');pane.id='pelakAdminTab-'+id;pane.className='pelak-admin-pane';pane.hidden=true;panes[id]=pane;
   const tab=document.createElement('button');tab.type='button';tab.dataset.adminTab=id;tab.id='pelakAdminButton-'+id;tab.setAttribute('aria-controls',pane.id);tab.setAttribute('aria-expanded','false');tabs[id]=tab;nav.append(tab);
   const header=document.createElement('div');header.className='pelak-admin-pane-header';
   const heading=document.createElement('h3');heading.id='pelakAdminHeading-'+id;headings[id]=heading;
   const actions=document.createElement('div');actions.className='pelak-admin-pane-actions';
   const close=document.createElement('button');close.type='button';close.className='pelak-admin-pane-close';close.textContent='×';closers[id]=close;
   close.addEventListener('click',()=>closeActive(true));
   if(id==='listings'&&adminRefresh)actions.append(adminRefresh);
   actions.append(close);header.append(heading,actions);pane.append(header);
   pane.setAttribute('aria-labelledby',heading.id);
  }
  const listingTabs=document.createElement('div');
  listingTabs.id='pelakListingStatusTabs';
  listingTabs.className='pelak-listing-status-tabs';
  listingTabs.setAttribute('role','group');
  listingTabs.setAttribute('aria-label','فیلتر وضعیت آگهی‌ها');
  const statusOptions=[
   ['pending','🔎 بررسی و انتشار'],
   ['draft','📝 پیش‌نویس'],
   ['archived','⌛ منقضی‌شده'],
   ['published','🟢 منتشرشده']
  ];
  const statusButtons=[];
  for(const [value,label] of statusOptions){
   const button=document.createElement('button');
   button.type='button';button.className='btn outline mini';button.textContent=label;
   button.dataset.status=value;button.setAttribute('aria-pressed',String(value==='pending'));
   button.addEventListener('click',()=>{
    const select=document.getElementById('adminStatusFilter');
    if(!select)return;
    select.value=value;
    select.dispatchEvent(new Event('change',{bubbles:true}));
    for(const item of statusButtons)item.setAttribute('aria-pressed',String(item===button));
    syncDraftArea();
    paintListingCounts();
    window.dispatchEvent(new CustomEvent('pelak:admin-listing-status',{detail:{status:value}}));
   });
   statusButtons.push(button);listingTabs.append(button);
  }
  const listingStyle=document.createElement('style');
  listingStyle.textContent='#pelakListingStatusTabs{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}#pelakListingStatusTabs button[aria-pressed="true"]{background:#10233f;color:#fff;border-color:#10233f}';
  document.head.append(listingStyle);
  const pendingEdits=document.createElement('div');pendingEdits.id='pelakAdminPendingRevisions';pendingEdits.hidden=true;
  const draftArea=document.createElement('section');draftArea.id='pelakUnifiedDrafts';draftArea.hidden=true;
  const propertyDetails=document.createElement('details');propertyDetails.id='pelakDraftProperty';
  const propertySummary=document.createElement('summary');propertySummary.textContent='🏠 املاک · پیش‌نویس خصوصی';propertyDetails.append(propertySummary);
  draftArea.append(propertyDetails);
  const draftStyle=document.createElement('style');draftStyle.textContent='#pelakUnifiedDrafts[hidden],#pelakDraftProperty[hidden]{display:none!important}#pelakDraftProperty{border:1px solid #d6e0eb;border-radius:12px;padding:10px;margin:12px 0;background:#f7f9fc}#pelakDraftProperty summary{cursor:pointer;font-weight:750;color:#16304d}';
  document.head.append(draftStyle);
  panes.listings.append(listingTabs,draftArea,stats,pendingEdits,filter,listing);
  panes.access.append(owner);

  // Owner-only showroom management; every RPC repeats the super_admin check.
  const showroomTabLabel=document.createElement('span');
  const showroomBadge=document.createElement('span');
  showroomBadge.className='pelak-admin-showroom-review-count';
  showroomBadge.setAttribute('role','status');
  showroomBadge.hidden=true;
  tabs.showrooms.append(showroomTabLabel,showroomBadge);
  // The listing count is the actual pending moderation queue, not all drafts.
  const listingTabLabel=document.createElement('span'),listingBadge=document.createElement('span');
  const pendingButton=statusButtons.find(b=>b.dataset.status==='pending');
  const pendingBadge=document.createElement('span');
  for(const badge of [listingBadge,pendingBadge]){
   badge.className='pelak-admin-pending-count';badge.hidden=true;
  }
  listingBadge.setAttribute('role','status');
  tabs.listings.append(listingTabLabel,listingBadge);pendingButton.append(pendingBadge);
  const categoryTabs=document.createElement('nav');categoryTabs.id='pelakAdminPendingCategoryTabs';categoryTabs.hidden=true;
  categoryTabs.setAttribute('aria-label','دسته‌های آگهی‌های منتظر بررسی');
  filter.prepend(categoryTabs);
  let countActor=null,countEpoch=0,countBusy=false,countAgain=false,countChecked=0,countState=null;
  const countNumber=value=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;
  function paintCount(badge,value,visible){
   const current=visible?(value===null?'—':value.toLocaleString('fa-IR')):'';
   if(badge.textContent!==current)badge.textContent=current;
   badge.hidden=!visible;
   badge.dataset.state=value===0?'clear':'attention';
   badge.title=value===null?'شمارش در دسترس نیست':'منتظر بررسی: '+current;
   badge.setAttribute('aria-label',badge.title);
  }
  function countVisible(){return !!adminUser()&&!root.hidden&&!root.classList.contains('hidden')&&!document.hidden;}
  function clearListingCounts(){
   ++countEpoch;countActor=null;countBusy=false;countAgain=false;countChecked=0;countState=null;
   paintCount(listingBadge,null,false);paintCount(pendingBadge,null,false);
   categoryTabs.hidden=true;categoryTabs.replaceChildren();
   filter.querySelector('select[aria-label="فیلتر دستهٔ آگهی‌های مدیریت"]')?.parentElement.classList.remove('pelak-counted-category-select');
  }
  function paintListingCounts(){
   const visible=countVisible()&&countActor===adminUser()&&countState!==null;
   paintCount(listingBadge,countState?.total??null,visible);
   paintCount(pendingBadge,countState?.total??null,visible);
   const select=filter.querySelector('select[aria-label="فیلتر دستهٔ آگهی‌های مدیریت"]');
   const showCategories=visible&&countState.role==='super_admin'&&active==='listings'&&
    document.getElementById('adminStatusFilter').value==='pending'&&select&&!select.parentElement.hidden;
   categoryTabs.hidden=!showCategories;
   select?.parentElement.classList.toggle('pelak-counted-category-select',!!showCategories);
   if(!showCategories)return;
   const options=[...select.options];
   if(categoryTabs.children.length!==options.length||options.some((o,i)=>categoryTabs.children[i]?.dataset.category!==o.value)){
    categoryTabs.replaceChildren(...options.map(option=>{
     const b=document.createElement('button');b.type='button';b.className='btn outline mini';b.dataset.category=option.value;
     const caption=document.createElement('span');caption.textContent=option.textContent;
     const badge=document.createElement('span');badge.className='pelak-admin-pending-count';b.append(caption,badge);
     b.onclick=()=>{if(!countVisible()||countActor!==adminUser()||countState?.role!=='super_admin')return;select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));paintListingCounts();};
     return b;
    }));
   }
   for(const b of categoryTabs.children){
    const value=b.dataset.category==='all'?countState.total:countState.byCategory[b.dataset.category]??null;
    b.setAttribute('aria-pressed',String(select.value===b.dataset.category));
    paintCount(b.lastElementChild,value,true);
   }
  }
  async function loadListingCounts(force=false){
   if(!countVisible())return;
   const actor=adminUser();
   if(countActor!==actor){clearListingCounts();countActor=actor;}
   if(countBusy){if(force)countAgain=true;return;}
   if(!force&&countChecked&&Date.now()-countChecked<45000)return;
   const epoch=++countEpoch;
   const current=()=>epoch===countEpoch&&actor===adminUser()&&countVisible();
   countBusy=true;countChecked=Date.now();
   try{
    const roleResult=await db.rpc('pelak_my_admin_role');
    if(!current())return;
    if(roleResult.error||!['super_admin','owner','admin','moderator'].includes(roleResult.data)){clearListingCounts();return;}
    const verifiedRole=roleResult.data;
    const queue=window.PelakCategories?.adminQueue;
    const [car,category]=await Promise.allSettled([
     db.rpc('pelak_admin_review_page_v1',{p_status:'pending',p_risk:'all',p_offset:0,p_limit:1}),
     verifiedRole==='super_admin'?db.rpc('pelak_category_review_counts'):Promise.resolve(null)
    ]);
    if(!current())return;
    const result=car.status==='fulfilled'&&!car.value?.error?car.value?.data:null;
    const carCount=countNumber(result?.matching);
    const byCategory={car:carCount};
    let categoryTotal=verifiedRole==='super_admin'?null:0;
    if(verifiedRole==='super_admin'&&queue){
     const records=category.status==='fulfilled'&&!category.value?.error&&Array.isArray(category.value?.data)?category.value.data:[];
     const keys=Object.keys(queue.queueLabels);
     for(const key of keys){
      const matches=records.filter(row=>row.category===key);
      byCategory[key]=matches.length===1?countNumber(matches[0].pending_count):null;
     }
     // Older servers can lack the grouped RPC. Use the existing exact, RLS-
     // protected queue counter in bounded batches; never infer zero on error.
     const missing=keys.filter(key=>byCategory[key]===null);
     if(typeof queue.categoryReviewCount==='function'){
      for(let i=0;i<missing.length;i+=4){
       if(!current())return;
       await Promise.all(missing.slice(i,i+4).map(async key=>{
        try{byCategory[key]=countNumber(await queue.categoryReviewCount(db,{status:'pending',category:key}));}catch{}
       }));
      }
     }
     if(!current())return;
     if(keys.every(key=>byCategory[key]!==null)){
      categoryTotal=countNumber(keys.reduce((n,key)=>n+byCategory[key],0));
     }
    }
    const total=carCount===null||categoryTotal===null?null:countNumber(carCount+categoryTotal);
    countState={total,byCategory,role:verifiedRole};
    paintListingCounts();
   }catch{
    if(current()){countState={total:null,byCategory:{},role:null};paintListingCounts();}
   }finally{
    if(epoch===countEpoch){countBusy=false;if(countAgain){countAgain=false;void loadListingCounts(true);}}
   }
  }
  // Existing list refresh runs after moderation and is also used after a filter change.
  window.pelakRefreshAdminPendingCounts=()=>{paintListingCounts();void loadListingCounts(true);};
  const countStyle=document.createElement('style');countStyle.textContent=
   '.pelak-admin-pending-count:not([hidden]){display:inline-block;margin-inline-start:.35em;border-radius:20px;padding:2px 7px;background:#ffe5a8;color:#654009;font-size:.81em;font-weight:800}'+
   '.pelak-admin-pending-count[data-state="clear"]{background:#e5f3ed;color:#225a44}'+
   '#pelakAdminPendingCategoryTabs:not([hidden]){display:flex;gap:6px;overflow-x:auto;padding:3px 1px 9px;margin:6px 0;max-width:100%}'+
   '#pelakAdminPendingCategoryTabs[hidden],.pelak-counted-category-select{display:none!important}'+
   '#pelakAdminPendingCategoryTabs button{flex:none;white-space:nowrap;min-height:44px}#pelakAdminPendingCategoryTabs button[aria-pressed="true"]{background:#10233f;color:#fff;border-color:#10233f}';
  document.head.append(countStyle);

  const reviewNames={
   fa:['در انتظار تأیید','شمارش در دسترس نیست','حداقل'],
   en:['Awaiting approval','Count unavailable','At least'],
   ar:['بانتظار الموافقة','العدد غير متاح','على الأقل'],
   ka:['დასამტკიცებელია','რაოდენობა მიუწვდომელია','მინიმუმ']
  };
  const badgeStyle=document.createElement('style');
  badgeStyle.textContent='#pelakAdminButton-showrooms .pelak-admin-showroom-review-count:not([hidden]){display:inline-block;margin-inline-start:.5em;border-radius:20px;padding:2px 8px;background:#ffe5a8;color:#654009;font-size:.81em;font-weight:800}#pelakAdminButton-showrooms .pelak-admin-showroom-review-count[data-state="clear"]{background:#e5f3ed;color:#225a44}';
  document.head.append(badgeStyle);
  const showroomTitle=document.createElement('h3');showroomTitle.textContent='🏬 مدیریت نمایشگاه‌های ثبت‌شده';
  const showroomHint=document.createElement('p');showroomHint.className='hint';
  showroomHint.textContent='تمام نمایشگاه‌ها؛ مشاهده جزئیات، تغییر وضعیت تأیید و نمایش عمومی. حذف دائمی فقط وقتی داده وابسته‌ای وجود نداشته باشد مجاز است.';
  const showroomControls=document.createElement('div');showroomControls.className='pelak-admin-showroom-controls';
  const showroomSearch=document.createElement('input');showroomSearch.type='search';
  showroomSearch.placeholder='جست‌وجوی نام نمایشگاه، شهر یا ایمیل';
  showroomSearch.setAttribute('aria-label','جست‌وجوی نمایشگاه');
  const showroomFilter=document.createElement('select');showroomFilter.setAttribute('aria-label','فیلتر وضعیت نمایشگاه');
  for(const [value,label] of [['','همه وضعیت‌ها'],['approved','تأییدشده'],['pending','در انتظار'],['rejected','ردشده']]){
   const option=document.createElement('option');option.value=value;option.textContent=label;showroomFilter.append(option);
  }
  const showroomRefresh=document.createElement('button');showroomRefresh.type='button';
  showroomRefresh.className='btn outline mini';showroomRefresh.textContent='🔄 به‌روزرسانی نمایشگاه‌ها';
  showroomControls.append(showroomSearch,showroomFilter,showroomRefresh);
  const showroomNotice=document.createElement('p');showroomNotice.className='hint';showroomNotice.setAttribute('role','status');
  const showroomList=document.createElement('div');showroomList.className='pelak-admin-showroom-list';
  panes.showrooms.append(showroomTitle,showroomHint,showroomControls,showroomNotice,showroomList);
  let showroomRows=[],showroomRequest=0,showroomState=null,showroomBusy=false,showroomCheckedAt=0,showroomActor=null;
  const adminUser=()=>typeof user==='undefined'?null:user?.id;
  const showroomAllowed=()=>!!adminUser()&&!root.classList.contains('hidden')&&!root.hidden&&!owner.classList.contains('hidden');
  function paintShowroomBadge(){
   const lang=document.documentElement.lang||'fa';
   const [label,unavailable,atLeast]=reviewNames[lang]||reviewNames.fa;
   const count=showroomState?.count;
   const capped=showroomState?.capped;
   const value=showroomState?(typeof count!=='number'||(capped&&!count)?unavailable:capped?atLeast+' '+count.toLocaleString(lang)+' '+label:count.toLocaleString(lang)+' '+label):'';
   if(showroomBadge.textContent!==value)showroomBadge.textContent=value;
   showroomBadge.hidden=!value||!showroomAllowed();
   showroomBadge.dataset.state=count===0&&!capped?'clear':'attention';
  }
  function clearShowroomState(){
   showroomRequest++;showroomActor=null;showroomBusy=false;showroomCheckedAt=0;
   showroomRows=[];showroomState=null;showroomRefresh.disabled=false;
   if(showroomList.childNodes.length)showroomList.replaceChildren();
   if(showroomNotice.textContent)showroomNotice.textContent='';
   paintShowroomBadge();
  }
  function maybeLoadShowrooms(){
   if(!showroomAllowed())return;
   if(showroomActor&&showroomActor!==adminUser())clearShowroomState();
   if(!showroomBusy&&(!showroomCheckedAt||Date.now()-showroomCheckedAt>=45000))void loadShowrooms();
  }
  function renderShowrooms(){
   showroomList.replaceChildren();
   const term=showroomSearch.value.trim().toLocaleLowerCase();
   const matches=showroomRows.filter(p=>
    (!showroomFilter.value||p.status===showroomFilter.value)
    && (!term||[p.business_name,p.city,p.owner_email,p.slug].some(v=>String(v||'').toLocaleLowerCase().includes(term)))
   );
   showroomNotice.textContent='نمایش '+matches.length.toLocaleString('fa-IR')+' مورد از '+showroomRows.length.toLocaleString('fa-IR')+' نمایشگاه ثبت‌شده';
   if(!matches.length){
    const empty=document.createElement('p');empty.className='hint';empty.textContent='نمایشگاهی با این فیلتر پیدا نشد.';
    showroomList.append(empty);return;
   }
   const labels={approved:'تأییدشده',pending:'در انتظار بررسی',rejected:'ردشده'};
   const el=(tag,cls,value)=>{
    const result=document.createElement(tag);
    if(cls)result.className=cls;
    if(value!==undefined)result.textContent=String(value);
    return result;
   };
   const makeButton=(name,style,fn)=>{
    const btn=el('button','btn '+(style||'outline')+' mini',name);
    btn.type='button';
    btn.addEventListener('click',fn);
    return btn;
   };
   for(const r of matches){
    const card=el('article','pelak-admin-showroom-card');
    const header=el('div','pelak-admin-showroom-card-head');
    const name=el('strong','',r.business_name||'بدون نام');
    const state=el('span','pelak-admin-showroom-state',labels[r.status]||r.status||'نامشخص');
    state.dataset.state=r.status||'unknown';
    header.append(name,state);
    const city=el('p','', '📍 شهر: '+(r.city||'ثبت نشده'));
    const email=el('p','', '👤 حساب مالک: '+(r.owner_email||'ایمیل یافت نشد'));
    email.style.overflowWrap='anywhere';
    const publicFlag=el('p','',r.free_profile_public===true?'🟢 نمایش عمومی رایگان: فعال':'⚪ نمایش عمومی رایگان: غیرفعال');
    const slug=el('small','hint',r.slug?'شناسه نمایشگاه: '+r.slug:'شناسه اختصاصی ثبت نشده');
    const actions=el('div','pelak-admin-showroom-actions');
    const report=el('p','pelak-admin-showroom-feedback');
    report.setAttribute('role','status');
    const detailBox=el('div','pelak-admin-showroom-detail');
    detailBox.hidden=true;
    const detailBtn=makeButton('👁 مشاهده جزئیات','outline',async()=>{
     if(!showroomAllowed())return;
     if(!detailBox.hidden){detailBox.hidden=true;detailBtn.textContent='👁 مشاهده جزئیات';return;}
     detailBox.hidden=false;detailBtn.textContent='بستن جزئیات';
     detailBox.textContent='در حال دریافت جزئیات…';
     try{
      const {data,error}=await db.rpc('pelak_admin_showroom_detail',{p_user_id:r.user_id});
      if(error)throw error;
      if(!showroomAllowed()||!detailBox.isConnected)return;
      detailBox.replaceChildren();
      const fields=[
       ['نام نمایشگاه',data.business_name],['شهر',data.city],
       ['ایمیل مالک',data.owner_email],['وضعیت تأیید',labels[data.status]||data.status],
       ['تماس ثبت‌نامی (خصوصی)',data.contact_phone],
       ['تلفن عمومی',data.public_phone],['آدرس',data.address],
       ['معرفی',data.bio],['شناسه عمومی',data.slug],
       ['لوگو',data.logo_url],['تعداد کل آگهی‌ها',data.total_listings],
       ['آگهی‌های منتشرشده',data.published_listings],
       ['اشتراک پولی معتبر و تأییدشده',data.verified_paid_access?'بله':'خیر'],
       ['زمان ثبت',data.created_at?new Date(data.created_at).toLocaleString('fa-IR'):''],
       ['آخرین ویرایش',data.updated_at?new Date(data.updated_at).toLocaleString('fa-IR'):''],
       ['آخرین بررسی مدیریت',data.reviewed_at?new Date(data.reviewed_at).toLocaleString('fa-IR'):'']
      ];
      for(const [label,value] of fields){
       if(value===null||value===undefined||value==='')continue;
       const line=el('div','pelak-admin-showroom-field');
       const k=el('b','',label+': ');
       const v=el('span','',value);
       line.append(k,v);detailBox.append(line);
      }
      const isValidLink=v=>typeof v==='string'&&/^https:\/\//i.test(v);
      if(isValidLink(data.map_url)){
       const link=el('a','btn outline mini','🗺 موقعیت نمایشگاه');
       link.href=data.map_url;link.rel='noopener noreferrer';link.target='_blank';
       detailBox.append(link);
      }
      if(data.slug){
       const href=new URL('./?showroom='+encodeURIComponent(data.slug),location.href);
       const link=el('a','btn outline mini','🌐 صفحه عمومی نمایشگاه');
       link.href=href.href;link.rel='noopener noreferrer';link.target='_blank';
       detailBox.append(link);
      }
      if(data.free_avatar_path||data.free_cover_path){
       detailBox.append(el('p','hint','تصاویر ثبت‌شده در فضای ذخیره نمایشگاه موجودند؛ برای حذف دائمی باید ابتدا به‌صورت امن پاک‌سازی شوند.'));
      }
     }catch(e){
      if(detailBox.isConnected)detailBox.textContent='خطا در دریافت جزئیات: '+(e.message||e);
     }
    });
    actions.append(detailBtn);
    let busy=false;
    async function apply(action,nextStatus=null){
     if(busy||!showroomAllowed())return;
     let description='';
     if(action==='enable_public')description='نمایشگاه «'+r.business_name+'» برای همه بازدیدکنندگان عمومی شود؟ این کار تأیید مدیریت ایجاد نمی‌کند.';
     else if(action==='disable_public')description='نمایش عمومی رایگان «'+r.business_name+'» غیرفعال شود؟';
     else if(nextStatus==='approved')description='وضعیت نمایشگاه «'+r.business_name+'» به تأییدشده تغییر کند؟ اگر اشتراک پولی معتبر قبلی دارد، دسترسی آن نیز ممکن است دوباره برقرار شود.';
     else if(nextStatus==='pending')description='نمایشگاه «'+r.business_name+'» به وضعیت در انتظار بررسی بازگردد؟ نشان تأیید و دسترسی پولیِ وابسته به آن از دسترس خارج می‌شود.';
     else if(nextStatus==='rejected')description='نمایشگاه «'+r.business_name+'» رد شود؟ نمایش عمومی رایگان خاموش می‌شود و دسترسی پولی غیرفعال خواهد شد.';
     if(!confirm(description))return;
     busy=true;
     for(const b of actions.querySelectorAll('button'))b.disabled=true;
     report.textContent='در حال ذخیره تغییر…';
     try{
      const {data,error}=await db.rpc('pelak_admin_showroom_manage',{
       p_user_id:r.user_id,p_action:action,p_new_status:nextStatus
      });
      if(error)throw error;
      if(!data||data.user_id!==r.user_id)throw Error('پاسخ سرور معتبر نیست.');
      await loadShowrooms();
      showroomNotice.textContent='✅ تغییر وضعیت نمایشگاه ذخیره شد.';
     }catch(e){
      report.textContent='انجام نشد: '+(e.message||e);
      busy=false;
      for(const b of actions.querySelectorAll('button'))b.disabled=false;
     }
    }
    const publicBtn=makeButton(r.free_profile_public?'خاموش‌کردن نمایش عمومی':'فعال‌کردن نمایش عمومی','outline',
     ()=>apply(r.free_profile_public?'disable_public':'enable_public'));
    if(r.status==='rejected'&&!r.free_profile_public){
     publicBtn.disabled=true;publicBtn.title='ابتدا وضعیت نمایشگاه را از ردشده تغییر بده';
    }
    actions.append(publicBtn);
    const manage=el('details','pelak-admin-showroom-manage');
    const summary=el('summary','','⚙️ مدیریت وضعیت و حذف نمایشگاه');
    manage.append(summary);
    const manageActions=el('div','pelak-admin-showroom-manage-actions');
    for(const [status,label] of [
     ['approved','✅ تأیید نمایشگاه'],
     ['pending','🕒 در انتظار بررسی'],
     ['rejected','⛔ رد نمایشگاه']
    ]){
     if(r.status!==status){
      manageActions.append(makeButton(label,'outline',()=>apply('set_status',status)));
     }
    }
    const deleteBtn=makeButton('🗑 حذف دائمی نمایشگاه','outline',async()=>{
     if(busy||!showroomAllowed())return;
     const actor=typeof user!=='undefined'?user?.id:null;
     busy=true;
     const previouslyEnabled=[...actions.querySelectorAll('button'),...manageActions.querySelectorAll('button')].filter(b=>!b.disabled);
     for(const b of previouslyEnabled)b.disabled=true;
     showroomNotice.textContent='تأیید حذف نمایشگاه «'+r.business_name+'»';
     report.textContent='';
     try{
      const accepted=await requestShowroomDelete(r.business_name);
      if(!showroomAllowed()||!actor||user?.id!==actor)return;
      if(!accepted){showroomNotice.textContent='حذف لغو شد؛ چیزی تغییر نکرد.';return;}
      showroomNotice.textContent='در حال بررسی وابستگی‌های نمایشگاه…';
      report.textContent=showroomNotice.textContent;
      const {data,error}=await db.rpc('pelak_admin_showroom_delete',{
       p_user_id:r.user_id,p_confirmation:'DELETE:'+r.user_id
      });
      if(!showroomAllowed()||user?.id!==actor)return;
      if(error)throw error;
      if(data!==true)throw Error('سرور حذف را تأیید نکرد.');
      await loadShowrooms();
      if(showroomAllowed()&&user?.id===actor)showroomNotice.textContent='✅ فقط پروفایل نمایشگاه با موفقیت حذف شد.';
     }catch(e){
      if(showroomAllowed()&&user?.id===actor){
       const reason=showroomDeleteBlocker(e);
       report.textContent='حذف انجام نشد: '+reason;
       showroomNotice.textContent=report.textContent;
      }
     }finally{
      busy=false;
      for(const b of previouslyEnabled)b.disabled=false;
     }
    });
    deleteBtn.classList.add('pelak-admin-showroom-danger');
    manageActions.append(deleteBtn);
    manage.append(manageActions);
    const warning=el('p','hint','فقط پروفایل نمایشگاه حذف می‌شود؛ آگهی‌های حساب حذف نمی‌شوند. عکس‌های آپلودشده یا سوابق وابسته ممکن است مانع حذف شوند. برای پنهان‌کردن بدون حذف، نمایش عمومی را خاموش کن.');
    manage.append(warning);
    card.append(header,city,email,publicFlag,slug,actions,detailBox,manage,report);
    showroomList.append(card);
   }
  }
  function showroomDeleteBlocker(error){
   const code=String(error?.code||''),message=String(error?.message||'');
   if(/has uploaded photos/i.test(message))return 'نمایشگاه عکس آپلودشده دارد. برای پنهان‌کردن بدون حذف عکس‌ها، نمایش عمومی را خاموش کن.';
   if(/owner has listings/i.test(message))return 'نسخهٔ فعلی سرور به‌خاطر آگهی یا سابقهٔ آگهی این حساب، حذف نمایشگاه را متوقف کرد. هیچ آگهی‌ای حذف نشده است.';
   if(/linked records|dependent records|complex relationship/i.test(message))return 'نمایشگاه سابقهٔ وابسته دارد. برای حفظ اطلاعات، حذف دائمی ممکن نیست؛ نمایش عمومی را خاموش کن.';
   if(code==='42501')return 'فقط مدیر اصلی با دسترسی معتبر می‌تواند نمایشگاه را حذف کند.';
   if(code==='P0002')return 'پروفایل نمایشگاه پیدا نشد؛ فهرست را به‌روزرسانی کن.';
   return 'حذف از سمت سرور تأیید نشد. دوباره پس از به‌روزرسانی فهرست تلاش کن.';
  }
  function requestShowroomDelete(name){
   return new Promise(resolve=>{
    const dlg=el('dialog','pelak-admin-showroom-delete-dialog');dlg.dir='rtl';
    dlg.style.cssText='max-width:min(90vw,540px);padding:16px;border:1px solid #dfe4ec;border-radius:12px;color:#10233f;background:#fff';
    dlg.setAttribute('aria-labelledby','pelakShowroomDeleteHeading');
    const heading=el('h3','','حذف دائمی «'+name+'»');heading.id='pelakShowroomDeleteHeading';
    const detail=el('p','','فقط پروفایل نمایشگاه حذف می‌شود؛ آگهی‌های حساب حذف نمی‌شوند. حساب کاربر هم محفوظ است. عکس‌های آپلودشده یا سوابق وابسته ممکن است مانع حذف شوند.');
    const form=el('form',''),label=el('label','','برای تأیید، «حذف» یا DELETE را بنویس.');label.htmlFor='pelakShowroomDeleteWord';
    const field=el('input','');field.id='pelakShowroomDeleteWord';field.type='text';field.autocomplete='off';field.spellcheck=false;field.style.cssText='display:block;width:100%;margin:8px 0';
    const apply=el('button','btn outline pelak-admin-showroom-danger','حذف دائمی');apply.type='submit';apply.disabled=true;
    const back=el('button','btn outline','انصراف');back.type='button';
    const matches=()=>['حذف','DELETE'].includes(field.value.trim());
    field.addEventListener('input',()=>{apply.disabled=!matches();});
    back.addEventListener('click',()=>dlg.close('cancel'));
    form.addEventListener('submit',e=>{e.preventDefault();if(matches())dlg.close('delete');});
    dlg.addEventListener('close',()=>{const accepted=dlg.returnValue==='delete';dlg.remove();resolve(accepted);},{once:true});
    form.append(label,field,apply,back);dlg.append(heading,detail,form);document.body.append(dlg);
    try{dlg.showModal();field.focus();}catch{dlg.remove();resolve(false);}
   });
  }
  async function loadShowrooms(){
   if(!showroomAllowed())return;
   const request=++showroomRequest,actor=adminUser();
   showroomActor=actor;showroomBusy=true;showroomCheckedAt=Date.now();
   showroomNotice.textContent='در حال دریافت نمایشگاه‌ها…';
   showroomRefresh.disabled=true;
   try{
    if(typeof db==='undefined'||!db)throw Error('اتصال به پایگاه داده آماده نیست.');
    const {data,error}=await db.rpc('pelak_admin_showrooms_list');
    if(error)throw error;
    if(!showroomAllowed()||adminUser()!==actor||request!==showroomRequest)return;
    if(!Array.isArray(data))throw Error('پاسخ فهرست معتبر نیست.');
    showroomRows=data;
    showroomState={count:data.filter(r=>r.status==='pending').length,capped:data.length>=500};
    paintShowroomBadge();
    if(active==='showrooms')renderShowrooms();
   }catch(e){
    if(!showroomAllowed()||adminUser()!==actor||request!==showroomRequest)return;
    showroomRows=[];showroomState={};paintShowroomBadge();
    showroomList.replaceChildren();
    showroomNotice.textContent='فهرست نمایشگاه‌ها دریافت نشد. دوباره تلاش کن.';
   }finally{
    if(request===showroomRequest){showroomBusy=false;showroomRefresh.disabled=false;}
   }
  }
  showroomRefresh.addEventListener('click',loadShowrooms);
  showroomSearch.addEventListener('input',()=>{if(showroomRows.length)renderShowrooms();});
  showroomFilter.addEventListener('change',()=>{if(showroomRows.length)renderShowrooms();});
  main.append(nav);
  const adminNotice=document.getElementById('adminMessage');
  if(adminNotice)main.append(adminNotice);
  main.append(...sections.map(id=>panes[id]));
  window.pelakMountAccountActivity?.(panes.accounts);
  if(window.pelakMountListingFollowup)void window.pelakMountListingFollowup(panes.followup);
  const siteHeader=document.querySelector('header.nav.pelak-premium-header');
  if(siteHeader){
   const syncHeader=()=>root.style.setProperty('--pelak-admin-header-offset',Math.ceil(siteHeader.getBoundingClientRect().height)+'px');
   syncHeader();
   if('ResizeObserver' in window)new ResizeObserver(syncHeader).observe(siteHeader);
   else window.addEventListener('resize',syncHeader,{passive:true});
  }
  let active=null,scheduled=false,pilotEpoch=0,pilotUnmount=null;
  let pilotOpen=false;
  const pilotPanel=document.createElement('div');propertyDetails.append(pilotPanel);
  function disposePilot(){++pilotEpoch;pilotUnmount?.();pilotUnmount=null;pilotPanel.replaceChildren();}
  async function openPilot(){
   const epoch=++pilotEpoch;pilotPanel.textContent='در حال آماده‌سازی فرم…';
   try{
    await window.pelakLoadScreenScript('/pelak-property-pilot.js?v=1');
    if(epoch!==pilotEpoch||active!=='listings'||!pilotOpen||draftArea.hidden||!showroomAllowed())return;
    if(typeof window.pelakMountPrivatePropertyPilot!=='function')throw new Error('module');
    pilotUnmount=window.pelakMountPrivatePropertyPilot(pilotPanel,db);
   }catch{if(epoch===pilotEpoch&&active==='listings'&&pilotOpen)pilotPanel.textContent='فرم باز نشد. تب را ببند و دوباره باز کن.';}
  }
  function syncDraftArea(){
   const on=active==='listings'&&document.getElementById('adminStatusFilter').value==='draft'&&showroomAllowed();
   draftArea.hidden=!on;
   if(!on)propertyDetails.open=false;
   propertyDetails.hidden=!on;
   const wantPilot=on&&!propertyDetails.hidden&&propertyDetails.open;
   if(wantPilot!==pilotOpen){pilotOpen=wantPilot;if(wantPilot)void openPilot();else disposePilot();}
  }
  propertyDetails.addEventListener('toggle',syncDraftArea);
  document.getElementById('adminStatusFilter').addEventListener('change',syncDraftArea);
  const lang=()=>titles[document.documentElement.lang]||titles.fa;
  function translate(){
   const closeLabel=({fa:'بستن بخش',en:'Close section',ar:'إغلاق القسم',ka:'სექციის დახურვა'})[document.documentElement.lang]||'بستن بخش';
   for(const id in tabs){
    const title=lang()[id];
    const caption=id==='showrooms'?showroomTabLabel:id==='listings'?listingTabLabel:tabs[id];
    if(caption.textContent!==title)caption.textContent=title;
    if(headings[id].textContent!==title)headings[id].textContent=title;
    const label=closeLabel+': '+title;
    if(closers[id].getAttribute('aria-label')!==label)closers[id].setAttribute('aria-label',label);
   }
   paintShowroomBadge();
   for(const id of ['support','bugs']){
    const note=panes[id].querySelector('[data-admin-wait]');
    if(note&&note.textContent!==lang().waiting)note.textContent=lang().waiting;
   }
  }
  function show(id=null){
   if(id&&(!panes[id]||tabs[id].hidden))return;
   if(active===id)return;
   if(active==='listings'){pilotOpen=false;disposePilot();}
   active=id;
   for(const key of Object.keys(panes)){
    const on=key===id;panes[key].hidden=!on;
    tabs[key].setAttribute('aria-expanded',String(on));
   }
   if(id==='listings'){
    document.getElementById('adminStatusFilter').value='pending';
    for(const button of statusButtons)button.setAttribute('aria-pressed',String(button.dataset.status==='pending'));
   }
   syncDraftArea();
   if(id==='showrooms'){
    const pending=!showroomState||showroomState.count>0;
    showroomSearch.value='';
    showroomFilter.value=pending?'pending':'';
    if(typeof showroomState?.count==='number')renderShowrooms();
    maybeLoadShowrooms();
   }
   window.dispatchEvent(new CustomEvent('pelak:admin-section',{detail:{section:id==='followup'?'listing-followup':id}}));
   paintListingCounts();
  }
  function closeActive(restoreFocus=false){
   const previous=active;
   if(!previous)return;
   show();
   if(restoreFocus)(tabs[previous].hidden?tabs.listings:tabs[previous]).focus();
  }
  for(const id in tabs)tabs[id].addEventListener('click',()=>{
   if(active===id)closeActive(true);
   else show(id);
  });
  root.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!e.defaultPrevented&&active&&panes[active].contains(e.target)){
    e.preventDefault();closeActive(true);
   }
  });
  new MutationObserver(()=>{
   if(root.classList.contains('hidden')||root.hidden){closeActive();clearShowroomState();clearListingCounts();}
   else {maybeLoadShowrooms();void loadListingCounts();}
  }).observe(root,{attributes:true,attributeFilter:['class','hidden']});
  window.addEventListener('focus',maybeLoadShowrooms);
  window.addEventListener('focus',()=>void loadListingCounts());
  window.addEventListener('online',()=>void loadListingCounts(true));
  window.addEventListener('pelak:category-admin-ready',()=>void loadListingCounts(true));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){paintListingCounts();void loadListingCounts();}});
  setInterval(()=>{if(countVisible())void loadListingCounts();},45000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)maybeLoadShowrooms();});
  function relocate(){
   const support=document.getElementById('s47AdminBox');
   if(support&&support.parentElement!==panes.support)panes.support.append(support);
   const bugs=document.getElementById('pelakAdminBugReports');
   if(bugs&&bugs.parentElement!==panes.bugs)panes.bugs.append(bugs);
   for(const id of ['support','bugs']){
    const item=id==='support'?support:bugs;
    let note=panes[id].querySelector('[data-admin-wait]');
    if(!item&&!note){note=document.createElement('p');note.dataset.adminWait='1';note.className='hint';panes[id].append(note);}
    else if(item&&note)note.remove();
   }
   const hidden=owner.classList.contains('hidden');
   tabs.access.hidden=hidden;
   tabs.showrooms.hidden=hidden;
   if(hidden&&!draftArea.hidden)syncDraftArea();
   tabs.accounts.hidden=hidden||!panes.accounts.dataset.accountActivityMounted;
   tabs.followup.hidden=hidden||typeof window.pelakMountListingFollowup!=='function';
   for(const [id,panelId,toggleId] of [['stats','pelakAnalyticsPanel','pelakAnalyticsToggle'],['reports','pelakOwnerReportsPanel','pelakOwnerReportsToggle']]){
    const panel=document.getElementById(panelId),toggle=document.getElementById(toggleId);
    const ready=!!(panel?.dataset.adminPaneReady&&toggle);
    tabs[id].hidden=hidden||(id==='stats'?!ready:!ready);
    if(ready&&panel.parentElement!==panes[id]){
     panel.dataset.adminIntegrated='1';toggle.dataset.adminIntegrated='1';toggle.dataset.adminLegacyToggle='1';
     panes[id].append(panel,toggle);
    }
   }
   if(!showroomAllowed()){if(showroomActor||showroomState||showroomRows.length)clearShowroomState();}
   else maybeLoadShowrooms();
   if(active&&tabs[active].hidden)closeActive(root.contains(document.activeElement));
   translate();
  }
  const observer=new MutationObserver(()=>{
   if(scheduled)return;scheduled=true;
   queueMicrotask(()=>{scheduled=false;relocate();});
  });
  observer.observe(root,{childList:true,subtree:true});
  const ownerObserver=new MutationObserver(relocate);
  ownerObserver.observe(owner,{attributes:true,attributeFilter:['class']});
  window.addEventListener('pelak:admin-role',e=>{clearListingCounts();if(e.detail?.role)setTimeout(()=>void loadListingCounts(),0);setTimeout(relocate,0);});
  window.addEventListener('pelak:language-changed',translate);
  relocate();
  void loadListingCounts();
  return true;
 }
 window.pelakMountAdminSections=init;
})();
