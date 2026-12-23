import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const source=readFileSync('pelak-admin-sections.js','utf8');
const css=readFileSync('index.html','utf8').match(/<style id="pelak-admin-sections-v1">([\s\S]*?)<\/style>/)[1];
const browser=await chromium.launch({headless:true,...(process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const errors=[];
try{
 for(const width of [320,390,1365]){
  const page=await browser.newPage({viewport:{width,height:800}});
  page.on('pageerror',err=>errors.push(err.message));
  await page.setContent('<html lang="fa" dir="rtl"><head><style>'+css+'</style></head><body><section id="adminPanel"><div class="wrap"><div class="panel"><div><span id="adminTotal"></span></div><div id="adminReviewPagination"><input type="hidden" id="adminStatusFilter" value="pending"><label>دستهٔ آگهی <select aria-label="فیلتر دستهٔ آگهی‌های مدیریت"><option value="all">همهٔ دسته‌ها</option><option value="car">خودرو</option><option value="property">املاک</option><option value="motor">موتورسیکلت</option></select></label></div><div id="adminListings"></div><div id="adminOwnerTools"></div><button id="adminRefresh">به‌روزرسانی</button></div></div></section></body></html>');
  await page.evaluate(()=>{
   window.user={id:'owner-fixture'};
   window.testCounts={car:2,property:3,motor:0,showrooms:1,role:'super_admin',bad:false,calls:[],hold:null};
   window.PelakCategories={adminQueue:{queueLabels:{property:'املاک',motor:'موتورسیکلت'}}};
   window.db={rpc:async(name,args)=>{
    const x=window.testCounts;x.calls.push({name,args});
    if(name==='pelak_my_admin_role')return {data:x.role};
    if(name==='pelak_admin_showrooms_list')return {data:Array.from({length:x.showrooms},(_,i)=>({user_id:String(i),status:'pending'}))};
    if(name==='pelak_admin_review_page_v1'){
     if(x.hold)await x.hold;
     return {data:{matching:x.car}};
    }
    if(name==='pelak_category_review_counts')return x.bad?{error:{message:'unavailable'}}:{data:[{category:'property',pending_count:x.property},{category:'motor',pending_count:x.motor}]};
    throw Error('unexpected RPC '+name);
   }};
   // Existing filter is responsible for filtering list rows. Record the input
   // just as the real index change handler does.
   document.querySelector('select').addEventListener('change',e=>window.selectedCategory=e.target.value);
  });
  await page.addScriptTag({content:source});
  await page.evaluate(()=>window.pelakMountAdminSections());
  const top=page.locator('#pelakAdminButton-listings .pelak-admin-pending-count');
  const pending=page.locator('[data-status=pending] .pelak-admin-pending-count');
  const textIs=async(locator,value)=>await page.waitForFunction(({sel,value})=>document.querySelector(sel)?.textContent===value,{sel:locator,value});
  await textIs('#pelakAdminButton-listings .pelak-admin-pending-count','۵');
  assert.match(await page.locator('#pelakAdminButton-showrooms').innerText(),/۱/);
  await page.locator('#pelakAdminButton-listings').click();
  await textIs('[data-status=pending] .pelak-admin-pending-count','۵');
  assert.equal(await page.locator('[data-category=car] .pelak-admin-pending-count').innerText(),'۲');
  assert.equal(await page.locator('[data-category=property] .pelak-admin-pending-count').innerText(),'۳');
  assert.equal(await page.locator('[data-category=motor] .pelak-admin-pending-count').innerText(),'۰');
  await page.locator('[data-category=property]').click();
  assert.equal(await page.evaluate(()=>window.selectedCategory),'property');
  assert.equal(await page.locator('[data-category=property]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-status=draft]').click();
  assert.equal(await page.locator('#pelakAdminPendingCategoryTabs').isVisible(),false);
  assert.equal(await page.locator('#adminReviewPagination select').isVisible(),true);
  await page.locator('[data-status=pending]').click();
  assert.equal(await page.locator('#pelakAdminPendingCategoryTabs').isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  // New submission and moderation change the badges without a page reload.
  await page.evaluate(()=>{testCounts.car=3;testCounts.property=1;window.pelakRefreshAdminPendingCounts();});
  await textIs('#pelakAdminButton-listings .pelak-admin-pending-count','۴');
  assert.equal(await page.locator('[data-category=property] .pelak-admin-pending-count').innerText(),'۱');
  await page.evaluate(()=>{testCounts.bad=true;window.pelakRefreshAdminPendingCounts();});
  await textIs('#pelakAdminButton-listings .pelak-admin-pending-count','—');
  assert.equal(await page.locator('[data-category=property] .pelak-admin-pending-count').innerText(),'—');
  // Never paint a delayed administrator result after logout.
  await page.evaluate(()=>{testCounts.bad=false;testCounts.hold=new Promise(r=>window.releaseCount=r);window.pelakRefreshAdminPendingCounts();});
  await page.waitForTimeout(100);
  await page.evaluate(()=>{window.user=null;window.dispatchEvent(new CustomEvent('pelak:admin-role',{detail:{role:null}}));window.releaseCount();});
  await page.waitForTimeout(100);
  assert.equal(await top.isVisible(),false);
  assert.equal(await pending.isVisible(),false);
  assert.equal(await page.locator('#pelakAdminPendingCategoryTabs').isVisible(),false);
  assert.ok((await page.evaluate(()=>testCounts.calls)).filter(x=>x.name==='pelak_admin_review_page_v1').every(x=>x.args.p_status==='pending'&&x.args.p_limit===1));
  assert.equal(errors.length,0,errors.join('\n'));
  await page.close();
  console.log('PASS pending counts '+width+'px');
 }
} finally {await browser.close();}
