(function(){'use strict';
 const titles={
  fa:{removals:'🗑 درخواست‌های حذف',followup:'✎ ثبت‌های ناتمام و سوابق',accounts:'👤 ورود حساب‌ها',stats:'📊 آمار',reports:'🚩 گزارش آگهی',listings:'📋 آگهی‌ها',showrooms:'🏬 درخواست‌های کسب‌وکار و نمایشگاه',approvedBusinesses:'✅ کسب‌وکارها و نمایشگاه‌های تأییدشده',support:'💬 پشتیبانی',bugs:'🛠 گزارش خطا',access:'🔐 دسترسی مدیران',waiting:'در حال آماده‌سازی این بخش…'},
  en:{removals:'🗑 Removal requests',followup:'✎ Unfinished listings and records',accounts:'👤 Account sign-ins',stats:'📊 Statistics',reports:'🚩 Listing reports',listings:'📋 Listings',showrooms:'🏬 Business and showroom review',approvedBusinesses:'✅ Approved businesses and showrooms',support:'💬 Support',bugs:'🛠 Bug reports',access:'🔐 Admin access',waiting:'Preparing this section…'},
  ar:{removals:'🗑 طلبات الحذف',followup:'✎ إعلانات غير مكتملة',accounts:'👤 تسجيل الدخول',stats:'📊 الإحصاءات',reports:'🚩 بلاغات الإعلانات',listings:'📋 الإعلانات',showrooms:'🏬 مراجعة المتاجر والمعارض',approvedBusinesses:'✅ المتاجر والمعارض المعتمدة',support:'💬 الدعم',bugs:'🛠 تقارير الأخطاء',access:'🔐 صلاحيات الإدارة',waiting:'جارٍ تجهيز القسم…'},
  ka:{removals:'🗑 წაშლის მოთხოვნები',followup:'✎ დაუსრულებელი განცხადებები',accounts:'👤 ანგარიშში შესვლები',stats:'📊 სტატისტიკა',reports:'🚩 განცხადების საჩივრები',listings:'📋 განცხადებები',showrooms:'🏬 ბიზნესებისა და შოურუმების განხილვა',approvedBusinesses:'✅ დამტკიცებული ბიზნესები და შოურუმები',support:'💬 მხარდაჭერა',bugs:'🛠 ხარვეზები',access:'🔐 ადმინისტრატორები',waiting:'სექცია იტვირთება…'}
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
  const sections=['listings','stats','removals','accounts','followup','showrooms','approvedBusinesses','reports','support','bugs','access'];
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
   ['archived','⌛ غیرفعال / منقضی'],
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
  const garageStats=document.createElement('details');garageStats.className='panel';garageStats.id='pelakAdminGarageStats';const garageLabel=document.createElement('summary');garageLabel.textContent='آمار غیرشخصی گاراژ من';const garageBody=document.createElement('div');garageBody.setAttribute('role','status');garageStats.append(garageLabel,garageBody);panes.stats.append(garageStats);
  garageStats.addEventListener('toggle',async()=>{if(!garageStats.open)return;garageBody.textContent='در حال دریافت آمار…';const actor=typeof user!=='undefined'?user?.id:null;try{const {data,error}=await db.rpc('pelak_garage_report_v1');if(error)throw error;if(!garageStats.open||typeof user==='undefined'||user?.id!==actor||owner.classList.contains('hidden')){garageBody.replaceChildren();return;}if(data?.enabled!==true){garageBody.textContent='گاراژ هنوز فعال نشده است.';return;}const content=document.createElement('ul');for(const [key,label] of Object.entries({users:'کاربران دارای خودرو',vehicles:'تعداد خودروهای خصوصی',active30:'کاربران فعال ۳۰ روز (باز کردن گاراژ یا اعلان‌ها)',reminders:'یادآوری فعال',services:'سوابق سرویس',converted:'آگهی ایجادشده از گاراژ (ذخیره موفق)',errors30:'روز-کاربر-نوع خطای ثبت‌شده در ۳۰ روز'})){const item=document.createElement('li');item.textContent=label+': '+(Number.isSafeInteger(data[key])?data[key].toLocaleString('fa-IR'):'نامشخص');content.append(item)}garageBody.replaceChildren(content);}catch(_){garageBody.textContent='آمار گاراژ در دسترس نیست یا دسترسی کافی ندارید.'}});
  window.addEventListener('pelak:admin-role',()=>{garageStats.open=false;garageBody.replaceChildren()});

  // Owner-only showroom management; every RPC repeats the super_admin check.
  const showroomTabLabel=document.createElement('span');
  const showroomBadge=document.createElement('span');
  showroomBadge.className='pelak-admin-showroom-review-count';
  showroomBadge.setAttribute('role','status');
  showroomBadge.hidden=true;
  tabs.showrooms.append(showroomTabLabel,showroomBadge);
  const approvedBusinessLabel=document.createElement('span'),approvedBusinessBadge=document.createElement('span');
  approvedBusinessBadge.className='pelak-admin-showroom-review-count';approvedBusinessBadge.dataset.state='clear';approvedBusinessBadge.hidden=true;approvedBusinessBadge.setAttribute('role','status');tabs.approvedBusinesses.append(approvedBusinessLabel,approvedBusinessBadge);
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
   const selected=filter.querySelector('select[aria-label="فیلتر دستهٔ آگهی‌های مدیریت"]');
   (selected?.closest?.('[data-pelak-admin-category-filter]')||selected?.parentElement)?.classList.remove('pelak-counted-category-select');
  }
  function paintListingCounts(){
   const visible=countVisible()&&countActor===adminUser()&&countState!==null;
   paintCount(listingBadge,countState?.total??null,visible);
   paintCount(pendingBadge,countState?.total??null,visible);
   const select=filter.querySelector('select[aria-label="فیلتر دستهٔ آگهی‌های مدیریت"]');
   const categoryControl=select?.closest?.('[data-pelak-admin-category-filter]')||select?.parentElement;
   const showCategories=visible&&countState.role==='super_admin'&&active==='listings'&&
    document.getElementById('adminStatusFilter').value==='pending'&&select&&!categoryControl.hidden;
   categoryTabs.hidden=!showCategories;
   categoryControl?.classList.toggle('pelak-counted-category-select',!!showCategories);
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
  badgeStyle.textContent='#pelakAdminTabs .pelak-admin-showroom-review-count:not([hidden]){display:inline-block;margin-inline-start:.5em;border-radius:20px;padding:2px 8px;background:#ffe5a8;color:#654009;font-size:.81em;font-weight:800}#pelakAdminTabs .pelak-admin-showroom-review-count[data-state="clear"]{background:#e5f3ed;color:#225a44}';
  document.head.append(badgeStyle);
  const showroomTitle=document.createElement('h3');showroomTitle.textContent='🏬 مدیریت نمایشگاه‌های ثبت‌شده';
  const showroomHint=document.createElement('p');showroomHint.className='hint';
  showroomHint.textContent='تمام نمایشگاه‌ها؛ مشاهده جزئیات، تغییر وضعیت تأیید و نمایش عمومی. حذف دائمی فقط وقتی داده وابسته‌ای وجود نداشته باشد مجاز است.';
  const showroomControls=document.createElement('div');showroomControls.className='pelak-admin-showroom-controls';
  const showroomSearch=document.createElement('input');showroomSearch.type='search';
  showroomSearch.placeholder='جست‌وجوی نام نمایشگاه، شهر یا ایمیل';
  showroomSearch.setAttribute('aria-label','جست‌وجوی نمایشگاه');
  const showroomRefresh=document.createElement('button');showroomRefresh.type='button';
  showroomRefresh.className='btn outline mini';showroomRefresh.textContent='🔄 به‌روزرسانی نمایشگاه‌ها';
  showroomControls.append(showroomSearch,showroomRefresh);
  const showroomNotice=document.createElement('p');showroomNotice.className='hint';showroomNotice.setAttribute('role','status');
  const showroomList=document.createElement('div');showroomList.className='pelak-admin-showroom-list';
  const showroomArea=document.createElement('section');
  showroomArea.append(showroomTitle,showroomHint,showroomControls,showroomNotice,showroomList);
  const businessNav=document.createElement('nav');businessNav.id='pelakBusinessReviewTabs';
  businessNav.setAttribute('aria-label','دسته‌های تأیید نمایشگاه و فروشگاه');
  const storefrontArea=document.createElement('section');storefrontArea.id='pelakAdminStorefrontReview';storefrontArea.hidden=true;
  panes.showrooms.append(businessNav,showroomArea,storefrontArea);
  let showroomRows=[],showroomRequest=0,showroomState=null,showroomBusy=false,showroomCheckedAt=0,showroomActor=null;
  const adminUser=()=>typeof user==='undefined'?null:user?.id;
  const showroomAllowed=()=>!!adminUser()&&!root.classList.contains('hidden')&&!root.hidden&&!owner.classList.contains('hidden');
  // Combined owner-only moderation centre. This is a UI change only; existing
  // storefront RPCs/RLS and showroom actions remain authoritative.
  const storefrontLabels=Object.freeze({business:'کسب‌وکارها',property:'مشاوران املاک',motor:'فروشگاه موتور',parts:'فروشگاه قطعات',stay:'اقامتگاه‌ها'});
  // Snapshot of the existing trade taxonomy. Unknown/manual-review trades
  // remain blocked except the explicit, server-gated real-estate review path.
  const storefrontTrades=Object.freeze({"grocery":["سوپرمارکت و خواربار",false],"clothes":["پوشاک، کیف و کفش",false],"homegoods":["لوازم خانه و آشپزخانه",false],"furniture":["مبلمان و دکوراسیون",false],"jewelry":["طلا، جواهر و ساعت",true],"electronics":["موبایل و لوازم دیجیتال",false],"stationery":["کتاب و نوشت‌افزار",false],"flowers":["گل و گیاه",false],"wholesale":["عمده‌فروشی و پخش",false],"onlineshop":["فروشگاه اینترنتی",false],"restaurant":["رستوران و کترینگ",false],"cafe":["کافه و نوشیدنی",false],"bakery":["نانوایی و شیرینی‌فروشی",false],"localfood":["محصولات غذایی و محلی",false],"butcher":["پروتئینی و قصابی",false],"fruit":["میوه و تره‌بار",false],"contractor":["ساخت‌وساز و پیمانکاری",false],"decor":["نقاشی و دکوراسیون داخلی",false],"plumber":["لوله‌کشی و تأسیسات",false],"electrician":["برق‌کاری و روشنایی",false],"hvac":["سرمایش و گرمایش",false],"locksmith":["کلیدسازی",false],"carpenter":["نجاری و کابینت",false],"cleaning":["نظافت و شست‌وشو",false],"appliance":["تعمیر لوازم خانگی",false],"gardening":["باغبانی و فضای سبز",false],"autocare":["تعمیرگاه و خدمات خودرو",false],"inspection":["کارشناسی خودرو",false],"carwash":["کارواش و دیتیلینگ",false],"tire":["لاستیک و سرویس چرخ",false],"logistics":["باربری و پیک",false],"courier":["حمل اثاث و بسته‌بندی",false],"parking":["پارکینگ و خدمات توقف",false],"rental":["اجاره خودرو و تجهیزات",true],"salon":["آرایشگاه و پیرایش",false],"tailor":["خیاطی و تعمیر پوشاک",false],"laundry":["خشکشویی و اتوشویی",false],"petcare":["نگهداری و خدمات حیوانات خانگی",false],"personalcare":["مراقبت و خدمات زیبایی",true],"homecare":["مراقبت خانگی و سالمندان",true],"language":["آموزش زبان",false],"tutoring":["تدریس خصوصی",false],"skills":["آموزش مهارتی و فنی",false],"driving":["آموزش رانندگی",true],"kids":["آموزش کودک",true],"music":["آموزش موسیقی",false],"art":["آموزش هنر و صنایع دستی",false],"handicrafts":["تولید و فروش صنایع دستی",false],"handwoven":["قالیبافی، گلیم و بافته‌های حصیری",false],"pottery":["سفالگری و سرامیک هنری",false],"woodcraft":["منبت، معرق و صنایع چوبی هنری",false],"localcraft":["دوخت سنتی و هنرهای بومی",false],"craftshop":["فروشگاه محصولات هنری",false],"web":["طراحی سایت و نرم‌افزار",false],"it":["پشتیبانی رایانه و شبکه",false],"graphic":["طراحی گرافیک و تبلیغات",false],"photography":["عکاسی و فیلم‌برداری",false],"print":["چاپ و بسته‌بندی",false],"content":["تولید محتوا و تدوین",false],"clinic":["پزشکی و درمانگاه",true],"dental":["دندان‌پزشکی",true],"pharmacy":["داروخانه",true],"rehab":["فیزیوتراپی و توان‌بخشی",true],"therapy":["روان‌شناسی و مشاوره",true],"vet":["دام‌پزشکی",true],"gym":["باشگاه و مربیگری ورزش",true],"legal":["وکالت و خدمات حقوقی",true],"accounting":["حسابداری و مالیات",false],"insurance":["بیمه",true],"finance":["خدمات مالی و صرافی",true],"translation":["ترجمه و ویراستاری",false],"consulting":["مشاوره و خدمات کسب‌وکار",false],"engineering":["طراحی و مهندسی",false],"agency":["آژانس و خدمات سفر",true],"guide":["راهنمای گردشگری",true],"event":["برگزاری مراسم",false],"venue":["تالار و سالن پذیرایی",true],"recreation":["تفریح و سرگرمی",false],"metal":["فلزکاری و جوشکاری",false],"machinery":["ماشین‌آلات و ابزار صنعتی",false],"manufacturing":["تولید و ساخت سفارشی",false],"textile":["نساجی و تولید پوشاک",false],"wood":["صنایع چوب و مصنوعات",false],"agriculture":["کشاورزی و باغداری",false],"greenhouse":["گلخانه و نهالستان",false],"livestock":["دام و طیور",true],"fishery":["شیلات و آبزی‌پروری",true],"agritools":["خدمات و تجهیزات کشاورزی",false],"realestate":["مشاور املاک",true],"propertymanage":["مدیریت ساختمان و مجتمع",false],"survey":["نقشه‌برداری و خدمات ملک",true],"homefood":["تولید خوراکی خانگی",false],"homecraft":["تولید محصولات خانگی",false],"freelance":["فریلنسری و خدمات پروژه‌ای",false],"repair-home":["تعمیرات خانگی",false],"cooperative":["تعاونی و انجمن",true],"repair-other":["تعمیرات سایر کالاها",false],"other":["سایر / درخواست افزودن رسته",true]});
  const storeKeys=Object.keys(storefrontLabels);
  let businessCategory='showroom',storeCounts=null,approvedStoreCounts=null,storeCountActor=null,storeCountEpoch=0,storeCountBusy=false,storeCountAgain=false,storeCheckedAt=0;
  let storePageEpoch=0,storePage=0,storeBusy=false,propertyReady=false;
  const storePhotoGates=new Map(),storePhotoUrls=new Set();
  function clearStorePhotos(){for(const url of storePhotoUrls)URL.revokeObjectURL(url);storePhotoUrls.clear();storePhotoGates.clear();}
  function syncStoreButtons(){for(const b of storeRows.querySelectorAll('button'))b.disabled=storeBusy||(storePhotoGates.has(b)&&!storePhotoGates.get(b)());}
  const storeTabButtons={};
  const storeStates={pending:'در انتظار تأیید',draft:'پیش‌نویس',returned:'برگشت برای اصلاح',approved:'منتشرشده',archived:'بایگانی‌شده'};
  function storeEl(tag,caption,cls){const node=document.createElement(tag);if(caption!==undefined)node.textContent=caption;if(cls)node.className=cls;return node;}
  const storeHeading=storeEl('h3','مدیریت فروشگاه‌ها');
  const storeControls=storeEl('div',undefined,'pelak-admin-showroom-controls');
  let storeState='pending';
  // Non-actionable drafts and archived requests live with unfinished registrations.
  // This is a separate records disclosure, never a status switch in either queue.
  const businessRecords=storeEl('details');businessRecords.id='pelakBusinessRecords';
  const recordsLabel=storeEl('summary','پیش‌نویس و بایگانی کسب‌وکارها');businessRecords.append(recordsLabel);
  panes.followup.append(businessRecords);
  const storeRefresh=storeEl('button','🔄 به‌روزرسانی','btn outline mini');storeRefresh.type='button';
  storeControls.append(storeRefresh);
  const storeNotice=storeEl('p','','hint');storeNotice.setAttribute('role','status');
  const storeRows=storeEl('div',undefined,'pelak-admin-showroom-list');storeRows.id='pelakAdminStorefrontRows';
  const pageBar=storeEl('div',undefined,'pelak-storefront-page');
  const prevStore=storeEl('button','قبلی','btn outline mini'),nextStore=storeEl('button','بعدی','btn outline mini');
  prevStore.type=nextStore.type='button';prevStore.disabled=nextStore.disabled=true;pageBar.append(prevStore,nextStore);
  storefrontArea.append(storeHeading,storeControls,storeNotice,storeRows,pageBar);
  const businessStyle=storeEl('style');
  businessStyle.textContent='#pelakBusinessReviewTabs{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0 16px}#pelakBusinessReviewTabs button{flex:1 1 124px;min-height:44px;font:inherit;font-weight:700}#pelakBusinessReviewTabs button[aria-pressed=true]{background:#10233f;color:#fff;border-color:#10233f}#pelakAdminStorefrontReview[hidden],[data-pelak-showroom-area][hidden]{display:none!important}.pelak-storefront-page{display:flex;gap:8px;justify-content:space-between;margin-top:12px}#pelakAdminStorefrontReview article{overflow-wrap:anywhere}#pelakAdminStorefrontReview select{max-width:100%;min-height:44px}';
  businessStyle.textContent+='#pelakBusinessReviewTabs button[hidden]{display:none!important}#pelakBusinessRecords{border:1px solid #d6e0eb;border-radius:12px;padding:12px;margin:12px 0;background:#f7f9fc}#pelakBusinessRecords>summary{cursor:pointer;font-weight:750;color:#16304d}';
  showroomArea.dataset.pelakShowroomArea='1';
  document.head.append(businessStyle);
  function paintBusinessTabs(){
   for(const [key,label] of Object.entries({showroom:'نمایشگاه خودرو',...storefrontLabels})){
    const b=storeTabButtons[key];if(!b)continue;
    const records=active==='followup'&&businessRecords.open;
    b.hidden=records&&key==='showroom';
    const approved=active==='approvedBusinesses';
    const value=key==='showroom'?(approved?showroomState?.approvedCount:showroomState?.count):(approved?approvedStoreCounts?.[key]:storeCounts?.[key]);
    const count=value===undefined||value===null?'—':(key==='showroom'&&showroomState?.capped?'حداقل ':'')+value.toLocaleString('fa-IR');
    const caption=records?label:label+' · '+count;
    if(b.textContent!==caption)b.textContent=caption;
    b.setAttribute('aria-pressed',String(businessCategory===key));
   }
  }
  for(const [key,label] of Object.entries({showroom:'نمایشگاه خودرو',...storefrontLabels})){
   const b=storeEl('button',label,'btn outline mini');b.type='button';storeTabButtons[key]=b;b.onclick=()=>selectBusinessCategory(key);businessNav.append(b);
  }
  function storeCurrent(epoch,actor){return showroomAllowed()&&adminUser()===actor&&isBusinessPane()&&businessCategory!=='showroom'&&epoch===storePageEpoch;}
  function clearStorePage(){++storePageEpoch;storeBusy=false;clearStorePhotos();storeRows.replaceChildren();storeNotice.textContent='';storeRefresh.disabled=false;prevStore.disabled=nextStore.disabled=true;}
  function clearStorefrontState(){
   ++storeCountEpoch;storeCountBusy=false;storeCountAgain=false;storeCountActor=null;storeCheckedAt=0;storeCounts=null;approvedStoreCounts=null;propertyReady=false;
   clearStorePage();paintBusinessTabs();
  }
  async function checkStoreRole(actor){
   if(!showroomAllowed()||adminUser()!==actor)throw Error('دسترسی مدیریت در دسترس نیست.');
   const result=await db.rpc('pelak_my_admin_role');
   if(result.error||result.data!=='super_admin'||!showroomAllowed()||adminUser()!==actor)throw Error('دسترسی مدیریت تأیید نشد.');
  }
  function normalCount(value){
   if(typeof value==='string'&&/^\d+$/.test(value))value=Number(value);
   return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;
  }
  async function loadStoreCounts(force=false){
   if(!showroomAllowed()||document.hidden)return;
   const actor=adminUser();
   if(storeCountActor!==actor){clearStorefrontState();storeCountActor=actor;}
   if(storeCountBusy){if(force)storeCountAgain=true;return;}
   if(!force&&storeCheckedAt&&Date.now()-storeCheckedAt<45000)return;
   const epoch=++storeCountEpoch;storeCountBusy=true;storeCheckedAt=Date.now();
   const current=()=>epoch===storeCountEpoch&&showroomAllowed()&&actor===adminUser();
   try{
    await checkStoreRole(actor);if(!current())return;
    const [res,property]=await Promise.allSettled([db.rpc('pelak_storefront_review_count'),db.rpc('pelak_property_market_ready_v1')]);
    if(!current())return;
    propertyReady=property.status==='fulfilled'&&!property.value?.error&&property.value?.data===true;
    const counts=res.status==='fulfilled'&&!res.value?.error&&Array.isArray(res.value?.data)?res.value.data:[];
    storeCounts=Object.fromEntries(storeKeys.map(key=>{const rows=counts.filter(r=>r.category===key);return [key,rows.length===1?normalCount(rows[0].pending_count):null];}));
    if(active==='approvedBusinesses'){const results=await Promise.all(storeKeys.map(async key=>{try{const r=await db.from('pelak_storefront_drafts').select('id',{head:true,count:'exact'}).eq('category',key).eq('status','approved');return [key,r.error?null:normalCount(r.count)];}catch{return [key,null];}}));if(!current())return;approvedStoreCounts=Object.fromEntries(results);}
   }catch{if(current()){storeCounts=Object.fromEntries(storeKeys.map(key=>[key,null]));propertyReady=false;if(active==='approvedBusinesses')approvedStoreCounts=null;}}
   finally{if(current()){storeCountBusy=false;paintShowroomBadge();if(storeCountAgain){storeCountAgain=false;void loadStoreCounts(true);}}}
  }
  function isBusinessPane(id=active){return id==='showrooms'||id==='approvedBusinesses'||id==='followup'&&businessRecords.open;}
  function selectBusinessCategory(key,requestedState=null){
   if(key!=='showroom'&&!Object.hasOwn(storefrontLabels,key))return;
   if(!showroomAllowed()||!isBusinessPane())return;
   clearStorePage();businessCategory=key;showroomArea.hidden=key!=='showroom';storefrontArea.hidden=key==='showroom';paintBusinessTabs();
   if(key==='showroom'&&active==='followup')return;
   if(key==='showroom'){showroomTitle.textContent=active==='approvedBusinesses'?'🏬 نمایشگاه‌های تأییدشده':'🏬 درخواست‌های نمایشگاه';if(typeof showroomState?.count==='number')renderShowrooms();maybeLoadShowrooms();return;}
   storePage=0;storeState=active==='approvedBusinesses'?'approved':active==='followup'?'records':'pending';storeHeading.textContent=(active==='approvedBusinesses'?'تأییدشده‌ها: ':'مدیریت ')+storefrontLabels[key];void loadStorePage();
  }
  async function loadStorePage(){
   if(!showroomAllowed()||!isBusinessPane()||businessCategory==='showroom')return;
   const epoch=++storePageEpoch,actor=adminUser(),key=businessCategory,status=storeState;
   if(!['pending','approved','records'].includes(status))return;
   storeBusy=true;storeRefresh.disabled=true;prevStore.disabled=nextStore.disabled=true;clearStorePhotos();storeRows.replaceChildren();storeNotice.textContent='در حال دریافت درخواست‌ها…';
   try{
    await checkStoreRole(actor);if(!storeCurrent(epoch,actor))return;
    if(key==='property'){try{const ready=await db.rpc('pelak_property_market_ready_v1');if(!storeCurrent(epoch,actor))return;propertyReady=!ready.error&&ready.data===true;}catch{if(!storeCurrent(epoch,actor))return;propertyReady=false;}}
    // Fetch the private avatar pointer only when the feature is present. A transient failure
    // must not be interpreted as a known no-photo row or bypass the review gate.
    let avatarReady=false;const [cap,moderation,revision]=await Promise.all([db.rpc('pelak_storefront_avatar_ready_v1'),Promise.resolve(db.rpc('pelak_storefront_moderation_ready_v1')).catch(()=>null),Promise.resolve(db.rpc('pelak_storefront_revision_ready_v1')).catch(()=>null)]);if(!storeCurrent(epoch,actor))return;
    const moderationReady=moderation?.data===true&&!moderation.error;
    if(cap?.error){if(cap.error.code!=='PGRST202'&&cap.error.code!=='42883')throw Error('وضعیت بررسی تصویر مشخص نیست.');}
    else if(cap?.data===true)avatarReady=true;else if(cap?.data!==false)throw Error('وضعیت بررسی تصویر مشخص نیست.');
    // Pending & returned share one stable page; draft/archive are records only.
    const allowed=status==='pending'?['pending','returned']:status==='approved'?['approved']:moderationReady?['draft','archived']:['draft'];
    let query=db.from('pelak_storefront_drafts').select('id,category,trade_key,name,city,neighborhood,description,status,share_verified_phone,created_at'+(avatarReady?',avatar_path':'')).eq('category',key);
    query=allowed.length===1?query.eq('status',allowed[0]):query.in('status',allowed);
    const {data,error}=await query.order('created_at',{ascending:true}).order('id',{ascending:true}).range(storePage*30,storePage*30+30);
    if(!storeCurrent(epoch,actor))return;
    if(error||!Array.isArray(data)||data.some(r=>r.category!==key||!allowed.includes(r.status)||(avatarReady&&!Object.hasOwn(r,'avatar_path'))))throw Error('پاسخ فهرست معتبر نیست.');
    if(!data.length&&storePage>0){storePage--;return void loadStorePage();}
    const rows=data.slice(0,30);let revisionIds=new Set();
    if(revision?.data===true&&!revision.error&&status!=='approved'&&rows.length){try{const published=await db.from('pelak_public_category_storefronts').select('id').in('id',rows.map(r=>r.id));if(!storeCurrent(epoch,actor))return;if(!published.error&&Array.isArray(published.data))revisionIds=new Set(published.data.map(r=>r.id));}catch{if(!storeCurrent(epoch,actor))return;}}

    storeNotice.textContent=rows.length?'صفحه '+(storePage+1).toLocaleString('fa-IR')+' · '+rows.length.toLocaleString('fa-IR')+' درخواست':'درخواست با این وضعیت پیدا نشد.';
    storeRows.replaceChildren(...rows.map(row=>{
     const card=storeEl('article',undefined,'pelak-admin-showroom-card');
     card.append(storeEl('strong',row.name),storeEl('p',[row.city,row.neighborhood,storefrontTrades[row.trade_key]?.[0]].filter(Boolean).join(' · ')),storeEl('p',row.description),storeEl('p',storeStates[row.status],'hint'));
     if(revisionIds.has(row.id))card.append(storeEl('p','ویرایش شده • نسخهٔ قبلی فعال است','hint'));
     const actions=storeEl('div',undefined,'pelak-admin-showroom-manage-actions');
     const action=(caption,rpc,args,photoGate=null)=>{
      const b=storeEl('button',caption,'btn outline mini');b.type='button';
      b.onclick=async()=>{
       if(storeBusy||!storeCurrent(epoch,actor)||(photoGate&&!photoGate()))return;
       if(!confirm(caption+' «'+row.name+'»؟'))return;
       storeBusy=true;storeRefresh.disabled=true;prevStore.disabled=nextStore.disabled=true;
       syncStoreButtons();
       storeNotice.textContent='در حال ذخیره وضعیت…';
       try{
        await checkStoreRole(actor);if(!storeCurrent(epoch,actor))return;
        if(photoGate){if(!photoGate())throw Error('ابتدا عکس را بررسی کن.');if(row.avatar_path){const reviewed=await db.rpc('pelak_storefront_avatar_review_v1',{p_id:row.id,p_path:row.avatar_path});if(reviewed.error||reviewed.data!==true)throw Error('بررسی تصویر ثبت نشد.');await checkStoreRole(actor);if(!storeCurrent(epoch,actor)||!photoGate())return;}}
        const result=await db.rpc(rpc,args);
        if(result.error)throw result.error;
        if(showroomAllowed()&&adminUser()===actor){storeCheckedAt=0;approvedStoreCounts=null;void loadStoreCounts(true);}
        if(storeCurrent(epoch,actor))await loadStorePage();
       }catch{if(storeCurrent(epoch,actor)){storeNotice.textContent='تغییر وضعیت تأیید نشد؛ اطلاعات یا دسترسی را بررسی کن.';storeBusy=false;syncStoreButtons();storeRefresh.disabled=false;prevStore.disabled=storePage===0;nextStore.disabled=data.length<=30;}}
      };
      if(photoGate){storePhotoGates.set(b,photoGate);b.disabled=storeBusy||!photoGate();}return b;
     };
     if(row.status==='pending'){
      const manual=key==='business'&&(!Object.hasOwn(storefrontTrades,row.trade_key)||storefrontTrades[row.trade_key][1]);
      // Property publication depends on the existing server capability. No new
      // eligibility is conferred by this console, and stay remains review-only.
      const realEstateReview=moderationReady&&avatarReady&&key==='business'&&row.trade_key==='realestate';
       if(key!=='stay'&&(!manual||realEstateReview)&&(key!=='property'||propertyReady)){
       let photoReady=!row.avatar_path;const gate=()=>photoReady;
       const approve=realEstateReview
         ?action('✅ تأیید پس از بررسی و نمایش عمومی','pelak_storefront_approve_realestate_v1',{p_id:row.id,p_reviewed:true},gate)
         :action('✅ تأیید و نمایش عمومی','pelak_storefront_publish',{p_id:row.id,p_publish:true},gate);actions.append(approve);
        if(realEstateReview)card.append(storeEl('p','تأیید فقط پس از بررسی دستی اطلاعات و تصویر؛ به معنی احراز رسمی مجوز نیست.','hint'));
       if(row.avatar_path){
        const msg=storeEl('p','در حال دریافت عکس پروفایل…','hint'),img=storeEl('img');img.alt='عکس پروفایل در انتظار بررسی';img.width=120;img.hidden=true;card.append(img,msg);
        const current=()=>storeCurrent(epoch,actor)&&storeRows.contains(card);
        void (async()=>{
         try{
          const helper=window.PelakCategories?.avatarReview;if(!helper?.validAvatar(row.avatar_path,row.id))throw Error('مسیر عکس نامعتبر است.');
          const signed=await db.storage.from('pelak-storefront-avatars').createSignedUrl(row.avatar_path,120);
          if(!current())return;if(signed.error||!signed.data?.signedUrl)throw Error('عکس در دسترس نیست.');
          const jpeg=await helper.inspectAvatarJpeg(signed.data.signedUrl);if(!current())return;
          const url=URL.createObjectURL(jpeg);storePhotoUrls.add(url);
          const revoke=()=>{URL.revokeObjectURL(url);storePhotoUrls.delete(url);};
          img.onload=()=>{revoke();if(!current())return;if(!img.naturalWidth||!img.naturalHeight||Math.max(img.naturalWidth,img.naturalHeight)>720){msg.textContent='ابعاد عکس نامعتبر است؛ تأیید غیرفعال است.';return;}img.hidden=false;msg.textContent='عکس را قبل از تأیید بررسی کن.';photoReady=true;syncStoreButtons();};
          img.onerror=()=>{revoke();if(current())msg.textContent='فایل عکس قابل نمایش نیست؛ تأیید غیرفعال است.';};img.src=url;
         }catch{if(current())msg.textContent='عکس JPEG معتبر نیست یا دریافت نشد؛ تأیید غیرفعال است.';}
        })();
       }
      }
      else card.append(storeEl('p',manual?'این رسته نیاز به بررسی جداگانه دارد.':'انتشار عمومی این دسته هنوز تأیید نشده است.','hint'));
      actions.append(action('برگرداندن برای اصلاح','pelak_storefront_review',{p_id:row.id,p_return:true}));
       if(moderationReady)actions.append(action('حذف از صف (بایگانی)','pelak_storefront_archive_v1',{p_id:row.id,p_restore:false}));
     }
     if(row.status==='approved')actions.append(action('توقف نمایش عمومی','pelak_storefront_publish',{p_id:row.id,p_publish:false}));
      if(row.status==='archived'&&moderationReady)actions.append(action('بازگردانی برای اصلاح','pelak_storefront_archive_v1',{p_id:row.id,p_restore:true}));
     if(row.status==='returned')card.append(storeEl('p','در انتظار اصلاح و ارسال مجدد مالک؛ نیاز به تأیید مدیر ندارد.','hint'));
     if(actions.children.length)card.append(actions);return card;
    }));
    prevStore.disabled=storePage===0;nextStore.disabled=data.length<=30;
   }catch{if(storeCurrent(epoch,actor)){storeRows.replaceChildren();storeNotice.textContent='فهرست درخواست‌ها دریافت نشد؛ دوباره تلاش کن.';}}
   finally{if(storeCurrent(epoch,actor)){storeBusy=false;syncStoreButtons();storeRefresh.disabled=false;}}
  }
  storeRefresh.onclick=()=>{void loadStoreCounts(true);void loadStorePage();};
  prevStore.onclick=()=>{if(storePage>0&&!storeBusy){storePage--;void loadStorePage();}};
  nextStore.onclick=()=>{if(!storeBusy&&!nextStore.disabled){storePage++;void loadStorePage();}};
  function paintShowroomBadge(){
   const lang=document.documentElement.lang||'fa';
   const [label,unavailable,atLeast]=reviewNames[lang]||reviewNames.fa;
   const counts=[showroomState?.count,...storeKeys.map(key=>storeCounts?.[key])];
   const count=counts.reduce((sum,n)=>sum+(typeof n==='number'&&Number.isSafeInteger(n)?n:0),0);
   const capped=!!showroomState?.capped||counts.some(n=>typeof n!=='number'||!Number.isSafeInteger(n));
   const value=showroomState||storeCounts?(capped?(count?atLeast+' '+count.toLocaleString(lang)+' '+label:unavailable):count.toLocaleString(lang)+' '+label):'';
   if(showroomBadge.textContent!==value)showroomBadge.textContent=value;
   showroomBadge.hidden=!value||!showroomAllowed();
   showroomBadge.dataset.state=count===0&&!capped?'clear':'attention';
   const approvedCounts=[showroomState?.approvedCount,...storeKeys.map(key=>approvedStoreCounts?.[key])];
   const approvedKnown=approvedCounts.every(n=>typeof n==='number'&&Number.isSafeInteger(n));
   const approvedValue=approvedKnown?((showroomState?.capped?atLeast+' ':'')+approvedCounts.reduce((sum,n)=>sum+n,0).toLocaleString(lang)):'—';
   if(approvedBusinessBadge.textContent!==approvedValue)approvedBusinessBadge.textContent=approvedValue;
   approvedBusinessBadge.hidden=!showroomAllowed()||active!=='approvedBusinesses';
   paintBusinessTabs();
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
    (active==='approvedBusinesses'?p.status==='approved':['pending','rejected'].includes(p.status))
    && (!term||[p.business_name,p.city,p.owner_email,p.slug].some(v=>String(v||'').toLocaleLowerCase().includes(term)))
   );
   showroomNotice.textContent='نمایش '+matches.length.toLocaleString('fa-IR')+' مورد از '+showroomRows.filter(r=>active==='approvedBusinesses'?r.status==='approved':['pending','rejected'].includes(r.status)).length.toLocaleString('fa-IR')+' نمایشگاه در این وضعیت';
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
     if(busy||!showroomAllowed()||(r.status==='rejected'&&nextStatus==='approved'))return;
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
     if(r.status!==status&&!(r.status==='rejected'&&status==='approved')){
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
    showroomState={count:data.filter(r=>r.status==='pending').length,approvedCount:data.filter(r=>r.status==='approved').length,capped:data.length>=500};
    paintShowroomBadge();
    if(isBusinessPane()&&businessCategory==='showroom')renderShowrooms();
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
  // The combined request history is read-only, scoped to the existing super_admin,
  // and fetched only when its tab is opened. Never infer a category withdrawal
  // from a returned moderation state, and never require new admin approval to hide an ad.
  const removalBody=document.createElement('div'),removalNotice=document.createElement('p'),removalGrid=document.createElement('div'),removalPaging=document.createElement('nav');
  removalBody.className='pelak-removal-history';removalNotice.setAttribute('role','status');removalNotice.setAttribute('aria-live','polite');removalNotice.className='hint';
  removalGrid.className='pelak-removal-grid';removalPaging.className='row';removalPaging.setAttribute('aria-label','صفحه‌بندی درخواست‌های حذف');
  const removalHint=document.createElement('p');removalHint.className='hint';removalHint.textContent='درخواست‌های حذف آگهی‌ها، فروشگاه‌ها و نمایشگاه‌ها؛ موارد منتشرشده پس از درخواست از نمایش عمومی خارج می‌شوند. سوابق غیرخودرو و فروشگاه‌ها از زمان فعال‌سازی ثبت می‌شوند.';
  const removalRefresh=document.createElement('button');removalRefresh.type='button';removalRefresh.className='btn outline mini';removalRefresh.textContent='به‌روزرسانی';removalRefresh.onclick=()=>void loadRemovals(true);
  removalBody.append(removalHint,removalRefresh,removalNotice,removalGrid,removalPaging);panes.removals.append(removalBody);
  const removalStyle=document.createElement('style');removalStyle.textContent='.pelak-removal-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:8px}.pelak-removal-grid article{border:1px solid #d6e0eb;background:#fff;border-radius:12px;padding:12px;min-width:0;overflow-wrap:anywhere}.pelak-removal-grid article p{margin:5px 0;color:#526174;font-size:.88rem}.pelak-removal-history button{min-height:44px}.pelak-removal-grid strong{display:block;color:#10233f}';document.head.append(removalStyle);
  const removalLabels={services:'خدمات / کالا',car_wanted:'درخواست خرید خودرو',motor:'موتورسیکلت',parts:'لوازم یدکی',property:'املاک',stay:'اقامت',newspaper:'روزنامه',jobs:'فرصت‌های شغلی',lost_items:'گمشده و پیداشده',lost_documents:'مدارک مفقودی',roommates:'هم‌خانه',other:'سایر'};
  const removalStatus={hidden:'از نمایش عمومی خارج',published:'دوباره منتشر شده',approved:'دوباره تأییدشده',returned:'از نمایش خارج / قابل ویرایش',archived:'بایگانی‌شده',draft:'پیش‌نویس',pending:'در انتظار بررسی مجدد',sold:'فروخته‌شده / تکمیل‌شده'};
  let removalEpoch=0,removalBefore=null,removalBusy=false;
  function clearRemovals(){++removalEpoch;removalBefore=null;removalBusy=false;removalRefresh.disabled=false;removalGrid.replaceChildren();removalPaging.replaceChildren();removalNotice.textContent='';}
  function removalAllowed(){return active==='removals'&&showroomAllowed()&&!tabs.removals.hidden;}
  function removalElement(tag,txt){const el=document.createElement(tag);el.textContent=txt;return el;}
  async function loadRemovals(reset=false){
   if(!removalAllowed()||removalBusy)return;
   if(reset)clearRemovals();
   const actor=adminUser(),epoch=++removalEpoch,current=()=>removalAllowed()&&actor===adminUser()&&epoch===removalEpoch;
   removalBusy=true;removalRefresh.disabled=true;removalNotice.textContent='در حال دریافت درخواست‌ها…';
   try{
    const role=await db.rpc('pelak_my_admin_role');if(!current())return;
    if(role.error||role.data!=='super_admin'){clearRemovals();removalNotice.textContent='دسترسی مدیریت تأیید نشد.';return;}
    const r=await db.rpc('pelak_admin_removal_requests_v1',{p_before:removalBefore,p_limit:31});if(!current())return;
    if(r.error||!Array.isArray(r.data))throw Error('removal list unavailable');
    const page=r.data.slice(0,30);
    if(page.some(x=>!Number.isSafeInteger(x?.event_id)||x.event_id<=0||!['vehicle','category','storefront','showroom'].includes(x.source_kind)||typeof x.requested_at!=='string'||!Number.isFinite(Date.parse(x.requested_at))))throw Error('invalid removal response');
    if(!removalBefore)removalGrid.replaceChildren();
    for(const row of page){
     const card=document.createElement('article');card.dataset.removalEvent=String(row.event_id);
     const title=removalElement('strong',row.title||'مورد دیگر موجود نیست');title.dir='auto';
     const kind=row.source_kind==='vehicle'?'آگهی خودرو':row.source_kind==='showroom'?'نمایشگاه خودرو':row.source_kind==='storefront'?'فروشگاه مجازی · '+(row.category==='business'?'کسب‌وکار':removalLabels[row.category]||'سایر'):'آگهی · '+(removalLabels[row.category]||'سایر');
     const at=new Date(row.requested_at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'short',timeStyle:'short'});
     card.append(title,removalElement('p','دسته: '+kind),removalElement('p','زمان درخواست: '+at),removalElement('p','نتیجه درخواست: ثبت و انجام شد'),removalElement('p','وضعیت فعلی: '+(row.current_status?removalStatus[row.current_status]||'نامشخص':'دیگر موجود نیست')));
     removalGrid.append(card);
    }
    removalPaging.replaceChildren();
    if(r.data.length>30&&page.length){removalBefore=page.at(-1).event_id;const next=removalElement('button','درخواست‌های بیشتر');next.type='button';next.className='btn outline mini';next.onclick=()=>void loadRemovals(false);removalPaging.append(next);}
    removalNotice.textContent=removalGrid.children.length?'':'هنوز درخواست حذفی ثبت نشده است.';
   }catch{if(current())removalNotice.textContent='فهرست درخواست‌ها دریافت نشد؛ اتصال و دسترسی را بررسی و دوباره تلاش کن.';}
   finally{if(current()){removalBusy=false;removalRefresh.disabled=false;}}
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
    const caption=id==='showrooms'?showroomTabLabel:id==='approvedBusinesses'?approvedBusinessLabel:id==='listings'?listingTabLabel:tabs[id];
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
  function show(id=null,category='showroom',requestedState=null){
   if(id&&(!panes[id]||tabs[id].hidden))return;
   if(active===id){if(isBusinessPane()&&requestedState){selectBusinessCategory(category,requestedState);}return;}
   if(active==='listings'){pilotOpen=false;disposePilot();}
   if(active==='removals')clearRemovals();
   if(isBusinessPane())clearStorePage();
   if(active==='followup')businessRecords.open=false;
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
   if(id==='removals')void loadRemovals(true);
   if(id==='showrooms'||id==='approvedBusinesses'){
    panes[id].append(businessNav,showroomArea,storefrontArea);
    showroomSearch.value='';
    showroomHint.textContent=id==='approvedBusinesses'?'فقط نمایشگاه‌های تأییدشده؛ امکان مدیریت و تغییر وضعیت محفوظ است.':'درخواست‌های در انتظار بررسی و موارد ردشده؛ شمارنده فقط درخواست‌های نیازمند بررسی را نشان می‌دهد.';
    selectBusinessCategory(category,requestedState);void loadStoreCounts(id==='approvedBusinesses');
    maybeLoadShowrooms();
   }
   paintShowroomBadge();
   window.dispatchEvent(new CustomEvent('pelak:admin-section',{detail:{section:id==='followup'?'listing-followup':id}}));
   paintListingCounts();
  }
  businessRecords.addEventListener('toggle',()=>{
   if(active!=='followup'||!showroomAllowed())return;
   if(!businessRecords.open){clearStorePage();return;}
   businessRecords.append(businessNav,showroomArea,storefrontArea);
   selectBusinessCategory('business');
  });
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
   if(root.classList.contains('hidden')||root.hidden){closeActive();clearShowroomState();clearStorefrontState();clearListingCounts();}
   else {maybeLoadShowrooms();void loadStoreCounts();void loadListingCounts();}
  }).observe(root,{attributes:true,attributeFilter:['class','hidden']});
  window.addEventListener('focus',maybeLoadShowrooms);
  window.addEventListener('focus',()=>void loadStoreCounts());
  window.addEventListener('online',()=>void loadStoreCounts(true));
  window.addEventListener('focus',()=>void loadListingCounts());
  window.addEventListener('online',()=>void loadListingCounts(true));
  window.addEventListener('pelak:category-admin-ready',()=>void loadListingCounts(true));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){paintListingCounts();void loadListingCounts();}});
  setInterval(()=>{if(countVisible())void loadListingCounts();if(showroomAllowed())void loadStoreCounts();},45000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){maybeLoadShowrooms();void loadStoreCounts();}});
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
   tabs.access.hidden=hidden;tabs.removals.hidden=hidden;
   tabs.showrooms.hidden=hidden;tabs.approvedBusinesses.hidden=hidden;
   if(hidden&&!draftArea.hidden)syncDraftArea();
   tabs.accounts.hidden=hidden||!panes.accounts.dataset.accountActivityMounted;
   tabs.followup.hidden=hidden;
   for(const [id,panelId,toggleId] of [['stats','pelakAnalyticsPanel','pelakAnalyticsToggle'],['reports','pelakOwnerReportsPanel','pelakOwnerReportsToggle']]){
    const panel=document.getElementById(panelId),toggle=document.getElementById(toggleId);
    const ready=!!(panel?.dataset.adminPaneReady&&toggle);
    tabs[id].hidden=hidden||(id==='stats'?!ready:!ready);
    if(ready&&panel.parentElement!==panes[id]){
     panel.dataset.adminIntegrated='1';toggle.dataset.adminIntegrated='1';toggle.dataset.adminLegacyToggle='1';
     panes[id].append(panel,toggle);
    }
   }
   if(!showroomAllowed()){if(showroomActor||showroomState||showroomRows.length)clearShowroomState();if(storeCountActor||storeCounts)clearStorefrontState();}
   else {maybeLoadShowrooms();void loadStoreCounts();}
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
  window.addEventListener('pelak:admin-role',e=>{clearRemovals();if(active==='removals'&&e.detail?.role!=='super_admin')closeActive();else if(active==='removals'&&e.detail?.role==='super_admin')queueMicrotask(()=>void loadRemovals(true));clearListingCounts();clearStorefrontState();if(e.detail?.role)setTimeout(()=>void loadListingCounts(),0);setTimeout(relocate,0);});
  window.addEventListener('pelak:language-changed',translate);
  relocate();
  void loadListingCounts();
  return true;
 }
 window.pelakMountAdminSections=init;
})();
