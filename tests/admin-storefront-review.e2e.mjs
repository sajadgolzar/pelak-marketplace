import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const source=readFileSync('pelak-admin-sections.js','utf8');
const css=readFileSync('index.html','utf8').match(/<style id="pelak-admin-sections-v1">([\s\S]*?)<\/style>/)[1];
const browser=await chromium.launch({headless:true,...(process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
try {
 for(const width of [320,390,1365]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[];page.on('pageerror',err=>errors.push(err.message));page.on('dialog',d=>d.accept());
  await page.setContent('<html lang="fa" dir="rtl"><head><style>'+css+'</style></head><body><section id="adminPanel"><div class="wrap"><div class="panel"><div><span id="adminTotal"></span></div><div id="adminReviewPagination"><input type="hidden" id="adminStatusFilter" value="pending"></div><div id="adminListings"></div><div id="adminOwnerTools"></div><button id="adminRefresh">به‌روزرسانی</button></div></div></section></body></html>');
  await page.evaluate(()=>{
   window.user={id:'owner-fixture'};
   window.fixture={role:'super_admin',property:true,bad:false,calls:[],rows:[
    {id:'art',category:'business',trade_key:'craftshop',name:'فروشگاه هنر آزمایشی',status:'pending',city:'کرج',description:'تابلو'},
    {id:'manual',category:'business',trade_key:'clinic',name:'رسته نیازمند بررسی',status:'pending',city:'رشت'},
    {id:'office',category:'property',trade_key:null,name:'دفتر آزمایشی',status:'pending',city:'رشت'},
    {id:'stay',category:'stay',trade_key:null,name:'اقامتگاه آزمایشی',status:'pending'},
    {id:'draft',category:'business',trade_key:'craftshop',name:'پیش‌نویس آزمایشی',status:'draft'}
   ]};
   window.PelakCategories={adminQueue:{queueLabels:{}}};
   window.db={rpc:async(name,args)=>{
    const x=window.fixture;x.calls.push({name,args});
    if(name==='pelak_my_admin_role')return {data:x.role};
    if(name==='pelak_admin_showrooms_list')return {data:[{user_id:'car1',business_name:'نمایشگاه خودرو آزمایشی',status:'pending',city:'کرج'}]};
    if(name==='pelak_admin_review_page_v1')return {data:{matching:0}};
    if(name==='pelak_category_review_counts')return {data:[]};
    if(name==='pelak_property_market_ready_v1')return {data:x.property};
    if(name==='pelak_storefront_review_count')return x.bad?{error:{message:'unavailable'}}:{data:['property','stay','motor','parts','business'].map(category=>({category,pending_count:x.rows.filter(r=>r.category===category&&r.status==='pending').length}))};
    if(name==='pelak_storefront_publish'||name==='pelak_storefront_review'){
      assertFixture(x.role==='super_admin');
      const row=x.rows.find(r=>r.id===args.p_id);assertFixture(!!row);
      if(name==='pelak_storefront_publish')row.status=args.p_publish?'approved':'returned';else row.status='returned';
      return {data:null};
    }
    throw Error('unexpected RPC '+name);
   },from:(table)=>{
    if(table!=='pelak_storefront_drafts')throw Error('wrong table');
    const filters={};const q={select:()=>q,eq:(k,v)=>(filters[k]=v,q),order:()=>q,range:async(a,b)=>{
     assertFixture(window.fixture.role==='super_admin');
     window.fixture.calls.push({name:'select',filters:{...filters}});
     return {data:window.fixture.rows.filter(r=>Object.entries(filters).every(([k,v])=>r[k]===v)).slice(a,b+1)};
    }};return q;
   }};
   function assertFixture(v){if(!v)throw Error('fixture assertion failed');}
  });
  await page.addScriptTag({content:source});await page.evaluate(()=>window.pelakMountAdminSections());
  const main=page.locator('#pelakAdminButton-showrooms');
  const nav=page.locator('#pelakBusinessReviewTabs');
  const badge=main.locator('.pelak-admin-showroom-review-count');
  await page.waitForFunction(()=>document.querySelector('#pelakAdminButton-showrooms .pelak-admin-showroom-review-count')?.textContent==='۵ در انتظار تأیید');
  await main.click();
  assert.ok(await nav.getByRole('button',{name:'نمایشگاه خودرو · ۱',exact:true}).isVisible());
  assert.ok(await page.getByText('نمایشگاه خودرو آزمایشی',{exact:true}).isVisible());
  await nav.getByRole('button',{name:'کسب‌وکارها · ۲',exact:true}).click();
  const panel=page.locator('#pelakAdminStorefrontReview');
  const art=panel.locator('article').filter({hasText:'فروشگاه هنر آزمایشی'});
  const manual=panel.locator('article').filter({hasText:'رسته نیازمند بررسی'});
  await art.getByText('فروشگاه هنر آزمایشی',{exact:true}).waitFor();
  assert.equal(await manual.getByRole('button',{name:/تأیید و نمایش عمومی/}).count(),0);
  assert.equal(await page.locator('[data-pelak-showroom-area]').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await art.getByRole('button',{name:/تأیید و نمایش عمومی/}).click();
  await page.waitForFunction(()=>fixture.rows.find(r=>r.id==='art').status==='approved');
  await nav.getByRole('button',{name:'کسب‌وکارها · ۱',exact:true}).waitFor();
  await panel.getByLabel('وضعیت درخواست فروشگاه').selectOption('approved');
  await panel.getByText('فروشگاه هنر آزمایشی',{exact:true}).waitFor();
  assert.ok(await panel.getByRole('button',{name:'توقف نمایش عمومی',exact:true}).isVisible());
  await panel.getByLabel('وضعیت درخواست فروشگاه').selectOption('draft');
  await panel.getByText('پیش‌نویس آزمایشی',{exact:true}).waitFor();
  assert.equal(await panel.locator('article button').count(),0);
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
  await page.evaluate(()=>fixture.bad=true);
  await panel.getByRole('button',{name:/به‌روزرسانی/}).click();
  await nav.getByRole('button',{name:'کسب‌وکارها · —',exact:true}).waitFor();
  assert.match(await badge.innerText(),/حداقل ۱/);
  const calls=await page.evaluate(()=>fixture.calls);
  assert.deepEqual(calls.filter(x=>x.name==='pelak_storefront_publish'),[{name:'pelak_storefront_publish',args:{p_id:'art',p_publish:true}}]);
  await page.evaluate(()=>{fixture.role='admin';user=null;document.getElementById('adminOwnerTools').classList.add('hidden');window.dispatchEvent(new CustomEvent('pelak:admin-role',{detail:{role:null}}));});
  await main.waitFor({state:'hidden'});
  assert.equal(await panel.locator('article').count(),0);
  assert.equal(errors.length,0,errors.join('\n'));
  await page.close();
  console.log('PASS unified storefront approval '+width+'px');
 }
} finally {await browser.close();}
