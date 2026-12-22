import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const source=await readFile('index.html','utf8');
const styles=[...source.matchAll(/<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/g)].map(m=>m[0]).join('\n');
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/fixture'){
  res.setHeader('content-type','text/html; charset=utf-8');
  res.end(`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles}<link rel="stylesheet" href="/pelak-location.css"><body><header class="nav pelak-premium-header"></header><main id="home"><section id="cars"></section><section id="pelakMineSection"></section></main><form id="listingForm" style="display:none"><select id="country"><option selected>ایران</option><option>امارات</option></select><label for="city">شهر</label><input id="city"></form><script src="/pelak-location.js"></script><script src="/pelak-category-live.js"></script><script type="module">

 import {mountCategorySeller} from '/staging/category-listings/pelak-category-drafts.mjs';
 const db={storage:{from:()=>({})},auth:{getUser:async()=>({data:{user:{id:'fixture-owner'}}})},from:table=>query(table),rpc:async(name,params)=>{if(name==='pelak_storefront_review'){window.sent++;window.row.status='pending';}return {data:name==='pelak_property_market_ready_v1'?true:[],error:null}}};
 window.row=null;window.writes=[];window.sent=0;window.reads=[];window.queryOps=[];
 function query(table){window.reads.push(table);let payload,mode='read';let q=new Proxy({then:r=>r({data:table==='pelak_storefront_drafts'?window.row:[],error:null}),maybeSingle:async()=>({data:mode==='read'?window.row:persist(),error:null}),single:async()=>({data:persist(),error:null})},{get(t,k){if(k in t)return t[k];return (...args)=>{window.queryOps.push([table,k,...args]);if(k==='insert'||k==='update'){mode=k;payload=args[0];}return q;}}});function persist(){window.writes.push(payload);window.row={...window.row,...payload,id:'fixture-id',status:'draft'};return window.row;}return q;}
 window.pelakNavigate=()=>{};window.cleanup=await window.PelakCategories.activateHome(db);window.runListing=()=>{window.cleanup();const root=document.querySelector('#home');root.replaceChildren();mountCategorySeller(root,db,{category:'property',mediaEnabled:false});};window.ready=true;
 </script></body></html>`);return;
 }
 try{const p=path.join(process.cwd(),u.pathname);res.setHeader('content-type',u.pathname.endsWith('.mjs')||u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':'application/octet-stream');res.end(await readFile(p));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
try{for(const width of [320,390,1365]){
 const p=await b.newPage({viewport:{width,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:'+server.address().port+'/fixture');await p.waitForFunction(()=>window.ready);
 await p.locator('#pelakRealCategoryTabs button[data-category=property]').click();
 await p.getByRole('button',{name:'مشاوران املاک',exact:true}).click();
 await p.getByRole('button',{name:'ثبت دفتر مشاور املاک',exact:true}).click();
 const form=p.getByRole('form',{name:'فرم ثبت دفتر یا فروشگاه'});await form.waitFor({state:'visible'});
 const prov=form.getByLabel('استان *',{exact:true}),city=form.getByLabel('شهر *',{exact:true}),name=form.getByLabel('نام دفتر مشاور املاک *',{exact:true});
 assert.equal(await prov.locator('option').count(),32);assert(await city.isDisabled());assert.equal(await city.locator('option').count(),1);
 await name.fill('دفتر آزمایشی');await form.getByRole('button',{name:'ارسال برای بررسی'}).click();assert.equal(await p.evaluate(()=>window.writes.length),0);
 await prov.selectOption('گیلان');assert.equal(await city.isDisabled(),false);assert(await city.locator('option').filter({hasText:'رشت'}).count());assert.equal(await city.locator('option[value="تهران"]').count(),0);
 await city.selectOption('رشت');await prov.selectOption('تهران');assert.equal(await city.inputValue(),'');assert.equal(await city.locator('option[value="رشت"]').count(),0);await prov.selectOption('گیلان');await city.selectOption('فومن');
 const labels=await form.locator('.pelak-ad-editor__field').evaluateAll(nodes=>nodes.map(e=>({label:e.getBoundingClientRect().width,field:e.querySelector('input,select,textarea').getBoundingClientRect().width,display:getComputedStyle(e).display})));
 assert(labels.every(v=>v.display==='grid'&&Math.abs(v.label-v.field)<3),JSON.stringify(labels));assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 if(width===390)await form.screenshot({path:'/tmp/pelak-store-form-after.png'});
 if(width===390){await form.getByRole('button',{name:'ذخیرهٔ پیش‌نویس'}).click();await p.waitForFunction(()=>window.writes.length===1);assert.equal(await p.evaluate(()=>window.writes[0].city),'فومن');}
 await form.getByRole('button',{name:'ارسال برای بررسی',exact:true}).click();await p.waitForFunction(()=>window.sent===1);assert.equal(await p.evaluate(()=>window.writes.length),width===390?2:1);assert.equal(await p.evaluate(()=>window.writes.at(-1).city),'فومن');assert.equal(errors.length,0,errors.join(';'));


 // Supported categories have exactly two equal-sized actions, listing and store.
 for(const [category,ads,stores] of [['motor','آگهی‌های موتورسیکلت','فروشگاه‌های موتور'],['parts','آگهی‌های لوازم یدکی','فروشگاه‌های لوازم یدکی'],['services','آگهی‌های خدمات','ارائه‌دهندگان خدمات'],['business','آگهی‌های کسب‌وکار','کسب‌وکارها']]){
  await p.locator('#pelakRealCategoryTabs button[data-category='+category+']').click();
  const pair=p.locator('#pelakRealCategoryHost .pelak-category-switch');
  assert.equal(await pair.getByRole('button').count(),2);
  const a=pair.getByRole('button',{name:ads,exact:true}),b=pair.getByRole('button',{name:stores,exact:true});
  assert(Math.abs((await a.boundingBox()).width-(await b.boundingBox()).width)<=1);
  await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');
  await p.getByRole('button',{name:category==='services'||category==='business'?'ثبت کسب‌وکار':'ثبت فروشگاه',exact:true}).waitFor();
  await a.click();assert.equal(await a.getAttribute('aria-pressed'),'true');assert.equal(await b.getAttribute('aria-pressed'),'false');
  await p.getByRole('button',{name:'＋ ثبت آگهی'}).waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 }

 // One public lost-and-found group retains both old data types, while document registration never accepts photos.
 await p.locator('#pelakRealCategoryTabs button[data-category=newspaper]').click();
 const paper=p.locator('#pelakRealCategoryHost .pelak-paper-subtabs');
 assert.equal(await paper.getByRole('button').count(),4);
 assert.equal(await paper.getByRole('button',{name:'مدارک مفقودی',exact:true}).count(),0);
 await paper.getByRole('button',{name:'گمشده و پیداشده',exact:true}).click();
 await p.waitForFunction(()=>window.queryOps.some(op=>op[0]==='pelak_category_public_listings'&&op[1]==='in'&&op[2]==='category'&&op[3].join(',')==='lost_items,lost_documents'));
 await p.getByRole('button',{name:'ثبت گمشده یا پیداشده',exact:true}).click();
 const kind=p.getByLabel('نوع مورد گمشده یا پیداشده',{exact:true});await kind.waitFor();
 assert.equal(await kind.inputValue(),'');assert.equal(await p.getByRole('form',{name:'فرم ثبت آگهی'}).count(),0);
 await kind.selectOption('lost_documents');const docForm=p.getByRole('form',{name:'فرم ثبت آگهی'});await docForm.waitFor();assert.equal(await docForm.locator('input[type=file]').count(),0);
 await kind.selectOption('lost_items');const itemForm=p.getByRole('form',{name:'فرم ثبت آگهی'});assert.equal(await itemForm.locator('input[type=file]').count(),1);
 // New listing uses its selected category and has no owner-management navigation or inventory.
 await p.locator('#pelakRealCategoryTabs button[data-category=parts]').click();
 await p.getByRole('button',{name:'＋ ثبت آگهی'}).click();
 const reg=p.locator('dialog.pelak-real-category-dialog--register');await reg.getByRole('form',{name:'فرم ثبت آگهی'}).waitFor();
 assert.equal(await reg.getByText('آگهی‌های من',{exact:true}).count(),0);
 assert.equal(await reg.getByText('فروشگاه من',{exact:true}).count(),0);
 assert.equal(await reg.getByLabel('انتخاب دسته',{exact:true}).count(),0);
 assert.equal(await reg.locator('.pelak-ad-editor__list').count(),0);
 assert.equal(await reg.getByRole('heading',{name:'ثبت آگهی لوازم یدکی'}).count(),1);
 assert.equal(await reg.getByRole('button',{name:'مرحلهٔ بعد'}).isVisible(),true);
 if(width<=390){const box=await reg.boundingBox();assert(box.width>=width*.9 && box.width<=width);}
 await reg.getByRole('button',{name:'بستن',exact:true}).click();
 // Management remains accessible under Pelak Man, including both tabs.
 await p.locator('#pelakMineSection').getByRole('button',{name:'مدیریت آگهی و فروشگاه'}).click();
 const management=p.locator('dialog.pelak-real-category-dialog');await management.getByRole('button',{name:'آگهی‌های من',exact:true}).waitFor();
 assert(await management.getByRole('button',{name:'فروشگاه من',exact:true}).isVisible());
 assert(await management.getByLabel('انتخاب دسته',{exact:true}).isVisible());
 await management.getByRole('button',{name:'بستن',exact:true}).click();

 // The original car data contract is preserved; domestic controls never accept a typed city.
 await p.evaluate(()=>{const form=document.querySelector('#listingForm');form.style.display='';window.PelakLocation.syncLegacy('city');});
 const cp=p.locator('#cityProvince'),cc=p.locator('#citySelection');await cp.selectOption('گیلان');await cc.selectOption('رشت');assert.equal(await p.locator('#city').inputValue(),'رشت');assert.equal(await p.evaluate(()=>window.PelakLocation.legacyInvalid('city')),null);await cp.selectOption('تهران');assert.equal(await p.locator('#city').inputValue(),'');assert.equal(await p.evaluate(()=>window.PelakLocation.legacyInvalid('city').id),'citySelection');await p.locator('#country').selectOption('امارات');assert(await p.locator('#city').isVisible());assert.equal(await cp.isVisible(),false);await p.locator('#city').fill('دبی');assert.equal(await p.evaluate(()=>window.PelakLocation.legacyInvalid('city')),null);
 // Category listing wizard has the same required dependency (not the optional browsing filter).
 await p.evaluate(()=>window.runListing());const cForm=p.getByRole('form',{name:'فرم ثبت آگهی'});await cForm.waitFor();const lp=cForm.getByLabel('استان محل آگهی *',{exact:true}),lc=cForm.getByLabel('شهر محل آگهی *',{exact:true});assert.equal(await lp.locator('option').count(),32);assert(await lc.isDisabled());await lp.selectOption('گیلان');await lc.selectOption('رشت');await lp.selectOption('تهران');assert.equal(await lc.inputValue(),'');assert.equal(await lc.locator('option[value="رشت"]').count(),0);
 console.log('PASS '+width+'px storefront, listing wizard, country switching, required province/city and mocked submission');await p.close();
}}finally{await b.close();server.close();}
