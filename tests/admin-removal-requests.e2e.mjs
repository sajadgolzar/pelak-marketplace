import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium,firefox,webkit}=createRequire(import.meta.url)('playwright');
const source=readFileSync('pelak-admin-sections.js','utf8'),css=readFileSync('index.html','utf8').match(/<style id="pelak-admin-sections-v1">([\s\S]*?)<\/style>/)[1];
const engine=process.env.PELAK_ENGINE||'chromium',browser=await ({chromium,firefox,webkit})[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH,args:['--no-sandbox']}:{} )});
try{
 for(const width of [320,390,1365]){
  const page=await browser.newPage({viewport:{width,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<html lang="fa" dir="rtl"><head><style>'+css+'</style></head><body><section id="adminPanel"><div class="wrap"><div class="panel"><div><span id="adminTotal"></span></div><div id="adminReviewPagination"><input type="hidden" id="adminStatusFilter" value="pending"></div><div id="adminListings"></div><div id="adminOwnerTools"></div><button id="adminRefresh">به‌روزرسانی</button></div></div></section></body></html>');
  await page.evaluate(()=>{
   window.user={id:'fixture-admin'};window.PelakCategories={adminQueue:{queueLabels:{}}};
   window.fixture={role:'super_admin',calls:[],delay:null,fail:false,rows:Array.from({length:34},(_,i)=>({event_id:34-i,source_kind:['vehicle','category','storefront','showroom'][i%4],category:i%4===1?'property':i%4===2?'business':null,title:i===0?'خودرو حذف‌شده آزمایشی':i===1?'ملک حذف‌شده آزمایشی':i===2?'فروشگاه حذف‌شده آزمایشی':i===3?'نمایشگاه حذف‌شده آزمایشی':i===4?'<img src=x onerror=alert(1)>':'درخواست '+i,requested_at:'2026-12-26T14:00:00Z',current_status:i%2?'returned':'archived'}))};
   window.db={rpc:async(name,args)=>{const f=fixture;f.calls.push({name,args});
    if(name==='pelak_my_admin_role')return {data:f.role};
    if(name==='pelak_admin_removal_requests_v1'){if(f.delay)await f.delay;if(f.role!=='super_admin'||f.fail)return {error:{message:'unavailable'}};return {data:f.rows.filter(r=>args.p_before===null||r.event_id<args.p_before).slice(0,args.p_limit)};}
    if(name==='pelak_admin_showrooms_list')return {data:[]};
    if(name==='pelak_admin_review_page_v1')return {data:{matching:0}};
    if(name==='pelak_category_review_counts'||name==='pelak_storefront_review_count')return {data:[]};
    if(name==='pelak_property_market_ready_v1')return {data:false};
    return {error:{message:'unused'}};
   }};
  });
  await page.addScriptTag({content:source});await page.evaluate(()=>window.pelakMountAdminSections());
  const tab=page.locator('#pelakAdminButton-removals'),panel=page.locator('#pelakAdminTab-removals');
  assert.match(await tab.innerText(),/درخواست‌های حذف/);
  assert.equal(await page.evaluate(()=>fixture.calls.filter(c=>c.name==='pelak_admin_removal_requests_v1').length),0);
  await tab.click();await panel.getByText('خودرو حذف‌شده آزمایشی',{exact:true}).waitFor();await panel.getByText('ملک حذف‌شده آزمایشی',{exact:true}).waitFor();await panel.getByText('فروشگاه حذف‌شده آزمایشی',{exact:true}).waitFor();await panel.getByText('نمایشگاه حذف‌شده آزمایشی',{exact:true}).waitFor();
  assert.equal(await panel.locator('article').count(),30);assert.equal(await panel.locator('img').count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await panel.getByRole('button',{name:'درخواست‌های بیشتر',exact:true}).click();
  await panel.getByText('درخواست 33',{exact:true}).waitFor();assert.equal(await panel.locator('article').count(),34);
  assert.equal(await panel.getByRole('button',{name:'درخواست‌های بیشتر',exact:true}).count(),0);
  await page.evaluate(()=>fixture.fail=true);await panel.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();await panel.getByText(/فهرست درخواست‌ها دریافت نشد/).waitFor();assert.equal(await panel.locator('article').count(),0);assert.equal(await panel.getByText('هنوز درخواست حذفی ثبت نشده است.',{exact:true}).count(),0);
  await page.evaluate(()=>{fixture.fail=false;fixture.delay=new Promise(r=>window.releaseRemoval=r)});
  await panel.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();await page.waitForFunction(()=>fixture.calls.filter(c=>c.name==='pelak_admin_removal_requests_v1').length===4);
  await page.evaluate(()=>{fixture.role='member';window.user=null;document.getElementById('adminOwnerTools').classList.add('hidden');window.dispatchEvent(new CustomEvent('pelak:admin-role',{detail:{role:null}}));window.releaseRemoval();});
  await panel.waitFor({state:'hidden'});assert.equal(await panel.locator('article').count(),0);assert.equal(await tab.isVisible(),false);
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS unified deletion request tab, three widths, lazy read, pagination, role change, network failure and no HTML injection');
}finally{await browser.close();}
