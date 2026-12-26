import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const source=readFileSync('pelak-admin-sections.js','utf8');
const helper=readFileSync('staging/category-listings/pelak-storefront-avatar.mjs','utf8').replace(/export /g,'')+'\nwindow.PelakCategories.avatarReview={validAvatar,inspectAvatarJpeg};';
const JPEG=Buffer.from(readFileSync('tests/pr260-browser.e2e.mjs','utf8').match(/const JPEG=Buffer.from\('([^']+)'/)[1],'base64');
const css=readFileSync('index.html','utf8').match(/<style id="pelak-admin-sections-v1">([\s\S]*?)<\/style>/)[1];
const browser=await chromium.launch({headless:true,...(process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try {
 for(const width of [320,390,1365]){
  const page=await browser.newPage({viewport:{width,height:900}});
  await page.route('https://fixture.invalid/**',r=>r.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:'image/jpeg',body:r.request().url().endsWith('/good')?JPEG:Buffer.from('not a JPEG')}));
  const errors=[];page.on('pageerror',err=>errors.push(err.message));page.on('dialog',d=>d.accept());
  await page.setContent('<html lang="fa" dir="rtl"><head><style>'+css+'</style></head><body><section id="adminPanel"><div class="wrap"><div class="panel"><div><span id="adminTotal"></span></div><div id="adminReviewPagination"><input type="hidden" id="adminStatusFilter" value="pending"></div><div id="adminListings"></div><div id="adminOwnerTools"></div><button id="adminRefresh">به‌روزرسانی</button></div></div></section></body></html>');
  await page.evaluate(()=>{
   window.user={id:'owner-fixture'};
   window.fixture={role:'super_admin',property:true,bad:false,avatar:true,moderation:true,ackFail:true,calls:[],rows:[
    {id:'11111111-2222-4333-8444-555555555555',avatar_path:'11111111-2222-4333-8444-555555555555/22222222-3333-4444-8555-666666666666.jpg',category:'business',trade_key:'craftshop',name:'فروشگاه هنر آزمایشی',status:'pending',city:'کرج',description:'تابلو'},
    {id:'11111111-2222-4333-8444-555555555556',avatar_path:'11111111-2222-4333-8444-555555555556/22222222-3333-4444-8555-666666666666.jpg',category:'business',trade_key:'craftshop',name:'عکس نامعتبر آزمایشی',status:'pending',city:'رشت'},
    {id:'manual',category:'business',trade_key:'clinic',name:'رسته نیازمند بررسی',status:'pending',city:'رشت'},
    {id:'11111111-2222-4333-8444-555555555557',avatar_path:'11111111-2222-4333-8444-555555555557/22222222-3333-4444-8555-666666666666.jpg',category:'business',trade_key:'realestate',name:'مشاور املاک آزمایشی',status:'pending',city:'رشت'},
    {id:'office',category:'property',trade_key:null,name:'دفتر آزمایشی',status:'pending',city:'رشت'},
    {id:'stay',category:'stay',trade_key:null,name:'اقامتگاه آزمایشی',status:'pending'},
    {id:'draft',category:'business',trade_key:'craftshop',name:'پیش‌نویس آزمایشی',status:'draft'},
    {id:'approved-fixture',category:'business',trade_key:'craftshop',name:'تأیید قبلی آزمایشی',status:'approved'}
   ]};
   window.fixture.showrooms=[{user_id:'car1',business_name:'نمایشگاه خودرو آزمایشی',status:'pending',city:'کرج'},{user_id:'car2',business_name:'نمایشگاه تأییدشده آزمایشی',status:'approved',city:'رشت'},{user_id:'car3',business_name:'نمایشگاه ردشده آزمایشی',status:'rejected',city:'رشت'}];
   window.fixture.rows.forEach(r=>{if(!Object.hasOwn(r,'avatar_path'))r.avatar_path=null;});
   window.PelakCategories={adminQueue:{queueLabels:{}}};
   window.db={rpc:async(name,args)=>{
    const x=window.fixture;x.calls.push({name,args});
    if(name==='pelak_my_admin_role')return {data:x.role};
    if(name==='pelak_admin_showrooms_list')return {data:x.showrooms};
    if(name==='pelak_admin_showroom_manage'){const row=x.showrooms.find(r=>r.user_id===args.p_user_id);assertFixture(x.role==='super_admin'&&row&&args.p_action==='set_status');row.status=args.p_new_status;return {data:{...row}};}
    if(name==='pelak_admin_review_page_v1')return {data:{matching:0}};
    if(name==='pelak_category_review_counts')return {data:[]};
    if(name==='pelak_property_market_ready_v1')return {data:x.property};
    if(name==='pelak_storefront_moderation_ready_v1')return x.moderation?{data:true}:{error:{code:'PGRST202'}};
    if(name==='pelak_storefront_approve_realestate_v1'){const row=x.rows.find(r=>r.id===args.p_id);assertFixture(x.role==='super_admin'&&row?.trade_key==='realestate'&&row.status==='pending'&&args.p_reviewed===true);row.status='approved';return {data:null};}
    if(name==='pelak_storefront_archive_v1'){const row=x.rows.find(r=>r.id===args.p_id);assertFixture(x.role==='super_admin'&&row?.status===(args.p_restore?'archived':'pending'));row.status=args.p_restore?'returned':'archived';return {data:null};}
    if(name==='pelak_storefront_revision_ready_v1')return {data:true};
    if(name==='pelak_storefront_avatar_ready_v1')return x.avatar?{data:true}:{error:{code:'PGRST202'}};
    if(name==='pelak_storefront_avatar_review_v1'){assertFixture(x.role==='super_admin');assertFixture(x.rows.some(r=>r.id===args.p_id&&r.avatar_path===args.p_path&&r.status==='pending'));return x.ackFail?{error:{message:'changed'}}:{data:true};}
    if(name==='pelak_storefront_review_count')return x.bad?{error:{message:'unavailable'}}:{data:['property','stay','motor','parts','business'].map(category=>({category,pending_count:x.rows.filter(r=>r.category===category&&r.status==='pending').length}))};
    if(name==='pelak_storefront_publish'||name==='pelak_storefront_review'){
      assertFixture(x.role==='super_admin');
      const row=x.rows.find(r=>r.id===args.p_id);assertFixture(!!row);
      if(name==='pelak_storefront_publish')row.status=args.p_publish?'approved':'returned';else row.status='returned';
      return {data:null};
    }
    throw Error('unexpected RPC '+name);
   },storage:{from:bucket=>({createSignedUrl:async(path,ttl)=>{assertFixture(bucket==='pelak-storefront-avatars'&&ttl===120);return {data:{signedUrl:'https://fixture.invalid/'+((path.startsWith('11111111-2222-4333-8444-555555555555/')||path.startsWith('11111111-2222-4333-8444-555555555557/'))?'good':'bad')}};}})},from:(table)=>{
    if(table==='pelak_public_category_storefronts')return {select:()=>({in:async()=>({data:[{id:'manual'}]})})};
    if(table!=='pelak_storefront_drafts')throw Error('wrong table');
    let head=false;const filters={};const matched=()=>window.fixture.rows.filter(r=>Object.entries(filters).every(([k,v])=>Array.isArray(v)?v.includes(r[k]):r[k]===v));
    const q={select:(_,options)=>(head=options?.head===true,q),eq:(k,v)=>(filters[k]=v,q),in:(k,v)=>(filters[k]=v,q),order:()=>q,
     then(resolve){assertFixture(head&&window.fixture.role==='super_admin');window.fixture.calls.push({name:'exact-count',filters:{...filters}});
       resolve(window.fixture.bad?{error:{message:'unavailable'}}:{count:matched().length});},
     range:async(a,b)=>{
     assertFixture(window.fixture.role==='super_admin');
     window.fixture.calls.push({name:'select',filters:{...filters}});
     return {data:matched().slice(a,b+1)};
    }};return q;
   }};
   function assertFixture(v){if(!v)throw Error('fixture assertion failed');}
  });
  await page.addScriptTag({content:helper});await page.addScriptTag({content:source});await page.evaluate(()=>window.pelakMountAdminSections());
  const main=page.locator('#pelakAdminButton-showrooms');
  const nav=page.locator('#pelakBusinessReviewTabs');
  const badge=main.locator('.pelak-admin-showroom-review-count');
  await page.waitForFunction(()=>document.querySelector('#pelakAdminButton-showrooms .pelak-admin-showroom-review-count')?.textContent==='۷ در انتظار تأیید');
  await main.click();
  assert.ok(await nav.getByRole('button',{name:'نمایشگاه خودرو · ۱',exact:true}).isVisible());
  assert.ok(await page.getByText('نمایشگاه خودرو آزمایشی',{exact:true}).isVisible());
  const approvedMain=page.locator('#pelakAdminButton-approvedBusinesses');
  assert.equal(await page.getByText('نمایشگاه تأییدشده آزمایشی',{exact:true}).count(),0);
  assert.equal(await page.getByText('نمایشگاه ردشده آزمایشی',{exact:true}).count(),1);
  await approvedMain.click();
  await page.getByText('نمایشگاه تأییدشده آزمایشی',{exact:true}).waitFor();
  assert.equal(await main.getAttribute('aria-expanded'),'false');
  assert.equal(await approvedMain.getAttribute('aria-expanded'),'true');
  assert.equal(await page.getByText('نمایشگاه خودرو آزمایشی',{exact:true}).count(),0);
  assert.equal(await page.getByText('نمایشگاه ردشده آزمایشی',{exact:true}).count(),0);
  assert.equal(await page.locator('#pelakAdminTab-approvedBusinesses #pelakBusinessReviewTabs').isVisible(),true);
  await nav.getByRole('button',{name:'کسب‌وکارها · ۱',exact:true}).click();
  await page.getByText('تأیید قبلی آزمایشی',{exact:true}).waitFor();
  assert.equal(await page.getByText('فروشگاه هنر آزمایشی',{exact:true}).count(),0);
  await main.click();
  await page.getByText('نمایشگاه خودرو آزمایشی',{exact:true}).waitFor();
  assert.equal(await approvedMain.getAttribute('aria-expanded'),'false');
  assert.equal(await page.getByText('نمایشگاه تأییدشده آزمایشی',{exact:true}).count(),0);

  await nav.getByRole('button',{name:'کسب‌وکارها · ۴',exact:true}).click();
  const panel=page.locator('#pelakAdminStorefrontReview');
  assert.equal(await panel.locator('.pelak-storefront-status-tabs,select').count(),0);
  await panel.getByText('ویرایش شده • نسخهٔ قبلی فعال است',{exact:true}).waitFor();
  assert.equal(await panel.getByText('تأیید قبلی آزمایشی',{exact:true}).count(),0);
  assert.equal(await panel.getByText('پیش‌نویس آزمایشی',{exact:true}).count(),0);
  const art=panel.locator('article').filter({hasText:'فروشگاه هنر آزمایشی'});
  const manual=panel.locator('article').filter({hasText:'رسته نیازمند بررسی'});
  await art.getByText('فروشگاه هنر آزمایشی',{exact:true}).waitFor();
  assert.equal(await manual.getByRole('button',{name:/تأیید و نمایش عمومی/}).count(),0);
  assert.equal(await page.locator('[data-pelak-showroom-area]').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const valid=art.getByRole('button',{name:/تأیید و نمایش عمومی/});
  const invalid=panel.locator('article').filter({hasText:'عکس نامعتبر آزمایشی'});await invalid.getByText(/عکس JPEG معتبر نیست/).waitFor();
  assert.equal(await invalid.getByRole('button',{name:/تأیید و نمایش عمومی/}).isEnabled(),false);
  await art.getByText('عکس را قبل از تأیید بررسی کن.').waitFor();assert.deepEqual(await art.getByAltText('عکس پروفایل در انتظار بررسی').evaluate(i=>[i.naturalWidth,i.naturalHeight]),[64,64]);
  await valid.click();await panel.getByText(/تغییر وضعیت تأیید نشد/).waitFor();assert.equal(await invalid.getByRole('button',{name:/تأیید و نمایش عمومی/}).isEnabled(),false);
  assert.equal(await page.evaluate(()=>fixture.calls.filter(c=>c.name==='pelak_storefront_publish').length),0);
  await page.evaluate(()=>fixture.ackFail=false);await valid.click();
  await page.waitForFunction(()=>fixture.rows.find(r=>r.id==='11111111-2222-4333-8444-555555555555').status==='approved');
  await nav.getByRole('button',{name:'کسب‌وکارها · ۳',exact:true}).waitFor();
  const real=panel.locator('article').filter({hasText:'مشاور املاک آزمایشی'});
  await real.getByText('عکس را قبل از تأیید بررسی کن.').waitFor();
  const explicit=real.getByRole('button',{name:/تأیید پس از بررسی و نمایش عمومی/});
  assert.ok(await explicit.isEnabled());await explicit.click();
  await page.waitForFunction(()=>fixture.rows.find(r=>r.trade_key==='realestate').status==='approved');
  await nav.getByRole('button',{name:'کسب‌وکارها · ۲',exact:true}).waitFor();
  await manual.getByRole('button',{name:/حذف از صف/}).click();
  await page.waitForFunction(()=>fixture.rows.find(r=>r.id==='manual').status==='archived');
  await nav.getByRole('button',{name:'کسب‌وکارها · ۱',exact:true}).waitFor();
  const followup=page.locator('#pelakAdminButton-followup');
  await followup.click();await page.locator('#pelakBusinessRecords>summary').click();
  await manual.getByRole('button',{name:'بازگردانی برای اصلاح',exact:true}).click();
  await page.waitForFunction(()=>fixture.rows.find(r=>r.id==='manual').status==='returned');
  await panel.getByText('پیش‌نویس آزمایشی',{exact:true}).waitFor();
  assert.equal(await panel.getByText('رسته نیازمند بررسی',{exact:true}).count(),0);
  await main.click();await nav.getByRole('button',{name:'کسب‌وکارها · ۱',exact:true}).click();
  await manual.getByText('برگشت برای اصلاح',{exact:true}).waitFor();
  assert.equal(await manual.locator('button').count(),0);
  assert.equal(await panel.getByText('تأیید قبلی آزمایشی',{exact:true}).count(),0);
  await approvedMain.click();await nav.getByRole('button',{name:'کسب‌وکارها · ۳',exact:true}).click();
  await panel.getByText('فروشگاه هنر آزمایشی',{exact:true}).waitFor();
  assert.equal(await manual.count(),0);
  assert.ok(await art.getByRole('button',{name:'توقف نمایش عمومی',exact:true}).isVisible());
  assert.ok(await real.getByRole('button',{name:'توقف نمایش عمومی',exact:true}).isVisible());
  await main.click();
  await nav.getByRole('button',{name:'مشاوران املاک · ۱',exact:true}).click();
  await panel.getByText('دفتر آزمایشی',{exact:true}).waitFor();
  assert.ok(await panel.getByRole('button',{name:/تأیید و نمایش عمومی/}).isVisible());
  // Server capability remains authoritative; disabling it blocks approval.
  await page.evaluate(()=>fixture.property=false);
  await panel.getByRole('button',{name:/به‌روزرسانی/}).click();
  await panel.getByText('انتشار عمومی این دسته هنوز تأیید نشده است.',{exact:true}).waitFor();
  assert.equal(await panel.getByRole('button',{name:/تأیید و نمایش عمومی/}).count(),0);
  await nav.getByRole('button',{name:'اقامتگاه‌ها · ۱',exact:true}).click();
  await panel.getByText('اقامتگاه آزمایشی',{exact:true}).waitFor();
  assert.equal(await panel.getByRole('button',{name:/تأیید و نمایش عمومی/}).count(),0);
  // Combined queue paginates without mixing approved/draft; returned rows cannot be approved.
  await nav.getByRole('button',{name:'کسب‌وکارها · ۱',exact:true}).click();
  await page.evaluate(()=>{for(let i=0;i<31;i++)fixture.rows.push({id:'extra-'+i,category:'business',trade_key:'craftshop',name:'اصلاح '+i,status:'returned',avatar_path:null});});
  await panel.getByRole('button',{name:/به‌روزرسانی/}).click();
  await panel.locator('article').nth(29).waitFor();
  assert.equal(await panel.locator('article').count(),30);
  await panel.getByRole('button',{name:'بعدی',exact:true}).click();
  await panel.getByText('اصلاح 30',{exact:true}).waitFor();
  assert.equal(await panel.locator('article').count(),3);assert.equal(await panel.locator('article button').count(),0);
  await page.evaluate(()=>{fixture.rows=fixture.rows.filter(r=>!r.id.startsWith('extra-'));});
  await nav.getByRole('button',{name:'اقامتگاه‌ها · ۱',exact:true}).click();
  await page.evaluate(()=>fixture.bad=true);
  await panel.getByRole('button',{name:/به‌روزرسانی/}).click();
  await nav.getByRole('button',{name:'کسب‌وکارها · —',exact:true}).waitFor();
  assert.match(await badge.innerText(),/حداقل ۱/);
  const calls=await page.evaluate(()=>fixture.calls);
  assert.equal(calls.filter(x=>x.name==='pelak_storefront_avatar_review_v1').length,3);
  assert.deepEqual(calls.filter(x=>x.name==='pelak_storefront_publish'),[{name:'pelak_storefront_publish',args:{p_id:'11111111-2222-4333-8444-555555555555',p_publish:true}}]);
  await page.evaluate(()=>fixture.bad=false);
  await nav.getByRole('button',{name:'نمایشگاه خودرو · ۱',exact:true}).click();
  const showroomPanel=page.locator('[data-pelak-showroom-area]');
  const pendingShowroom=showroomPanel.locator('article').filter({hasText:'نمایشگاه خودرو آزمایشی'});const rejectedShowroom=showroomPanel.locator('article').filter({hasText:'نمایشگاه ردشده آزمایشی'});
  assert.equal(await rejectedShowroom.getByRole('button',{name:'✅ تأیید نمایشگاه',exact:true}).count(),0);
  await pendingShowroom.locator('summary').click();
  await pendingShowroom.getByRole('button',{name:'✅ تأیید نمایشگاه',exact:true}).click();
  await page.waitForFunction(()=>fixture.showrooms.find(r=>r.user_id==='car1').status==='approved');
  await showroomPanel.getByText('نمایشگاه ردشده آزمایشی',{exact:true}).waitFor();
  assert.equal(await showroomPanel.locator('article').count(),1);
  await approvedMain.click();
  await showroomPanel.getByText('نمایشگاه خودرو آزمایشی',{exact:true}).waitFor();
  assert.equal(await showroomPanel.locator('article').count(),2);
  assert.equal(await showroomPanel.getByText('نمایشگاه ردشده آزمایشی',{exact:true}).count(),0);
  await main.click();
  assert.equal(await showroomPanel.locator('select').count(),0);
  await showroomPanel.getByText('نمایشگاه ردشده آزمایشی',{exact:true}).waitFor();
  assert.equal(await showroomPanel.locator('article').count(),1);
  await page.evaluate(()=>{fixture.role='admin';user=null;document.getElementById('adminOwnerTools').classList.add('hidden');window.dispatchEvent(new CustomEvent('pelak:admin-role',{detail:{role:null}}));});
  await main.waitFor({state:'hidden'});await approvedMain.waitFor({state:'hidden'});
  assert.equal(await panel.locator('article').count(),0);
  assert.equal(errors.length,0,errors.join('\n'));
  await page.close();
  console.log('PASS unified storefront approval '+width+'px');
 }
} finally {await browser.close();}
