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
  const db={storage:{from:bucket=>({upload:async(path)=>{if(bucket==='pelak-category-photos')window.propertyUploads++;return {data:{path},error:null};},createSignedUrl:async()=>({data:{signedUrl:''},error:null}),remove:async()=>({data:[],error:null})})},auth:{getUser:async()=>({data:{user:{id:'fixture-owner',phone:'+989999999999',phone_confirmed_at:'2026-01-01'}}})},from:table=>query(table),rpc:(name,params)=>{if(name==='pelak_search_public_v1')return query('car-rpc');if(name==='pelak_storefront_submit_with_avatar_v1'){if(!window.row?.avatar_path)return {data:null,error:{message:'PELAK_PROFILE_PHOTO_REQUIRED'}};return new Promise(resolve=>setTimeout(()=>{window.sent++;window.row.status='pending';resolve({data:[],error:null});},350));}if(name==='pelak_category_draft_submit'){if(window.propertyFailure)return {data:null,error:{message:window.propertyFailure==='phone'?'PELAK_VERIFIED_IR_PHONE_REQUIRED':'PELAK_PROPERTY_FIELDS_REQUIRED',code:'22023'}};if(params.p_id!==window.propertyRow?.id)return {data:null,error:{message:'Draft is unavailable'}};window.propertySent++;window.propertyRow.status='pending';}return {data:['pelak_property_market_ready_v1','pelak_storefront_avatar_ready_v1'].includes(name)?true:[],error:null}}};
 window.pointCapable=new URLSearchParams(location.search).get('point')==='1';window.row=null;window.writes=[];window.sent=0;window.reads=[];window.queryOps=[];window.fixtureRows=[];
 window.propertyRow=null;window.propertyWrites=[];window.propertyUploads=0;window.propertySent=0;window.propertyFailure=false;
 function query(table){window.reads.push(table);let payload,mode='read',categories=null,recordId=null;const isProperty=table==='pelak_category_listing_drafts';const row=()=>isProperty?window.propertyRow:window.row;let q=new Proxy({then:r=>r({data:table==='pelak_storefront_drafts'?window.row:table==='pelak_category_public_listings'?window.fixtureRows.filter(row=>!categories||categories.includes(row.category)):[],error:null,status:window.pointCapable?200:undefined}),maybeSingle:async()=>({data:table==='pelak_category_public_listings'?window.fixtureRows.find(row=>row.id===recordId)??null:mode==='read'?row():persist(),error:null}),single:async()=>({data:persist(),error:null})},{get(t,k){if(k in t)return t[k];return (...args)=>{window.queryOps.push([table,k,...args]);if(k==='eq'&&args[0]==='id')recordId=args[1];if((k==='in'||k==='eq')&&args[0]==='category')categories=k==='in'?args[1]:[args[1]];if(k==='insert'||k==='update'){mode=k;payload=args[0];}return q;}}});function persist(){if(isProperty){window.propertyWrites.push(payload);window.propertyRow={photo_paths:[],...window.propertyRow,...payload,id:'12345678-9abc-4def-8abc-123456789abc',status:'draft'};return window.propertyRow;}window.writes.push(payload);window.row={...window.row,...payload,id:'11111111-2222-4333-8444-555555555555',status:'draft'};return window.row;}return q;}
 window.pelakNavigate=()=>{};window.cleanup=await window.PelakCategories.activateHome(db);window.runListing=()=>{window.cleanup();const root=document.querySelector('#home');root.replaceChildren();mountCategorySeller(root,db,{category:'property',mediaEnabled:false});};window.runStandalone=async()=>{history.replaceState(null,'','?section=lost_documents&ad=00000000-0000-4000-8000-000000000002');const root=document.querySelector('#home');root.replaceChildren();await window.PelakCategories.activateStandalone(root,db,'/newspaper/');};window.ready=true;
 </script></body></html>`);return;
 }
 try{const p=path.join(process.cwd(),u.pathname);res.setHeader('content-type',u.pathname.endsWith('.mjs')||u.pathname.endsWith('.js')?'text/javascript':u.pathname.endsWith('.css')?'text/css':'application/octet-stream');res.end(await readFile(p));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
try{for(const width of [320,390,1365]){
 const p=await b.newPage({viewport:{width,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('https://tile.openstreetmap.org/**', route=>route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')}));
 await p.goto('http://127.0.0.1:'+server.address().port+'/fixture'+(width===390?'?point=1':''));await p.waitForFunction(()=>window.ready);
 await p.locator('#pelakRealCategoryTabs button[data-category=property]').click();
 await p.getByRole('button',{name:'مشاوران املاک',exact:true}).click();
 await p.getByRole('button',{name:'ثبت دفتر مشاور املاک',exact:true}).click();
 const form=p.getByRole('form',{name:'فرم ثبت دفتر یا فروشگاه'});await form.waitFor({state:'visible'});
 const prov=form.getByLabel('استان *',{exact:true}),city=form.getByLabel('شهر *',{exact:true}),name=form.getByLabel('نام دفتر مشاور املاک *',{exact:true});
 assert.equal(await prov.locator('option').count(),32);assert(await city.isDisabled());assert.equal(await city.locator('option').count(),1);
 await name.fill('دفتر آزمایشی');await form.getByRole('button',{name:'ارسال برای بررسی'}).click();assert.equal(await p.evaluate(()=>window.writes.length),0);
 await prov.selectOption('گیلان');assert.equal(await city.isDisabled(),false);assert(await city.locator('option').filter({hasText:'رشت'}).count());assert.equal(await city.locator('option[value="تهران"]').count(),0);
 await city.selectOption('رشت');await prov.selectOption('تهران');assert.equal(await city.inputValue(),'');assert.equal(await city.locator('option[value="رشت"]').count(),0);await prov.selectOption('گیلان');await city.selectOption('فومن');
 const labels=await form.locator('.pelak-ad-editor__field').evaluateAll(nodes=>nodes.map(e=>({label:e.getBoundingClientRect().width,field:(e.querySelector('.pelak-sselect-field')||e.querySelector('input,select,textarea')).getBoundingClientRect().width,display:getComputedStyle(e).display})));
 assert(labels.every(v=>v.display==='grid'&&Math.abs(v.label-v.field)<3),JSON.stringify(labels));assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 if(width===390){
  await form.getByRole('button',{name:'انتخاب موقعیت روی نقشه'}).click();await form.locator('.pelak-geo-map').waitFor();
  await form.locator('.leaflet-tile-loaded').first().waitFor({timeout:15000});const box=await form.locator('.pelak-street-map').boundingBox();await form.locator('.pelak-street-map').click({position:{x:box.width*.55,y:box.height*.55}});assert.equal(await p.evaluate(()=>window.writes.length),0);await form.getByRole('button',{name:'ثبت و نمایش موقعیت',exact:true}).click();
  assert.equal(await city.inputValue(),'فومن');
  await form.screenshot({path:'/tmp/pelak-store-form-after.png'});
 }
 if(width===390){await form.getByRole('button',{name:'ذخیرهٔ پیش‌نویس'}).click();await p.waitForFunction(()=>window.writes.length===1);assert.equal(await p.evaluate(()=>window.writes[0].city),'فومن');assert.equal(await p.evaluate(()=>typeof window.writes[0].public_latitude),'number');assert.equal(await p.evaluate(()=>typeof window.writes[0].public_longitude),'number');assert.equal(await p.evaluate(()=>window.writes[0].share_verified_phone),false);}
 await form.getByRole('button',{name:'ارسال برای بررسی',exact:true}).click();await p.getByText(/عکس یا لوگوی پروفایل برای ارسال الزامی است/).waitFor();assert.equal(await p.evaluate(()=>window.sent),0);await form.getByLabel('عکس پروفایل فروشگاه').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR00AAAAASUVORK5CYII=','base64')});await form.locator('.pelak-avatar-crop canvas').waitFor({state:'visible'});
 await form.getByRole('button',{name:'ارسال برای بررسی',exact:true}).click();await form.locator('.pelak-storefront-progress').waitFor({state:'visible'});assert.equal(await form.getAttribute('aria-busy'),'true');await p.waitForFunction(()=>window.sent===1);assert.equal(await p.evaluate(()=>window.writes.filter(x=>!Object.hasOwn(x,'avatar_path')).length),width===390?2:1);assert.equal(await p.evaluate(()=>window.writes.filter(x=>!Object.hasOwn(x,'avatar_path')).at(-1).city),'فومن');assert.equal(await p.evaluate(()=>window.writes.filter(x=>!Object.hasOwn(x,'avatar_path')).at(-1).share_verified_phone),true);assert.match(await p.evaluate(()=>window.row.avatar_path),/\.jpg$/);assert.equal(errors.length,0,errors.join(';'));


 // A non-admin authenticated owner must see every validation failure, and a failed send must be retryable.
 await p.locator('#pelakRealCategoryTabs button[data-category=property]').click();
 await p.getByRole('button',{name:'آگهی‌های املاک',exact:true}).click();
 await p.getByRole('button',{name:'＋ ثبت آگهی'}).click();
 const propertyReg=p.locator('dialog.pelak-real-category-dialog--register');const propertyForm=propertyReg.getByRole('form',{name:'فرم ثبت آگهی'});await propertyForm.waitFor();
 const propertyStatus=propertyReg.locator('.pelak-ad-editor__message'),next=propertyForm.getByRole('button',{name:'مرحلهٔ بعد',exact:true}),previewBtn=propertyForm.getByRole('button',{name:'پیش‌نمایش و ارسال',exact:true});
 const assertFeedback=async fragment=>{await propertyStatus.filter({hasText:fragment}).waitFor({state:'visible'});const box=await propertyStatus.boundingBox();assert(box&&box.y+box.height>0&&box.y<900);};
 // Unsupported input must show an explicit format error rather than losing the photo silently; actual HEIC is covered separately.
 await propertyForm.locator('input[type=file]').setInputFiles({name:'fixture.txt',mimeType:'text/plain',buffer:Buffer.from('fixture')});
 await assertFeedback('فقط عکس JPEG');
 await next.click();await propertyForm.getByLabel('عنوان آگهی',{exact:true}).fill('آپارتمان آزمایشی رشت');
 await next.click();await assertFeedback('استان محل آگهی');
 await propertyForm.getByLabel('استان محل آگهی *',{exact:true}).selectOption('گیلان');await next.click();await assertFeedback('شهر محل آگهی');
 await propertyForm.getByLabel('شهر محل آگهی *',{exact:true}).selectOption('رشت');if(width===390){await propertyForm.getByRole('button',{name:'انتخاب موقعیت روی نقشه'}).click();await propertyForm.locator('.leaflet-tile-loaded').first().waitFor({timeout:15000});const box=await propertyForm.locator('.pelak-street-map').boundingBox();await propertyForm.locator('.pelak-street-map').click({position:{x:box.width*.55,y:box.height*.55}});assert.equal(await p.evaluate(()=>window.propertyWrites.length),0);await propertyForm.getByRole('button',{name:'ثبت و نمایش موقعیت'}).click();}await next.click();await previewBtn.click();await assertFeedback('نوع معامله');
 assert.equal(await propertyForm.getByLabel('نوع معامله',{exact:true}).locator('..').locator('.pelak-required-star').count(),1);assert.equal(await propertyForm.getByLabel('محله',{exact:true}).locator('..').locator('.pelak-required-star').count(),0);assert.equal(await propertyForm.getByLabel('نوع معامله',{exact:true}).locator('..').locator('.pelak-required-star').evaluate(n=>getComputedStyle(n).color),'rgb(198, 40, 40)');await propertyForm.getByLabel('نوع معامله',{exact:true}).selectOption('فروش');await propertyForm.getByLabel('نوع ملک',{exact:true}).selectOption('آپارتمان');
 assert.equal(await propertyForm.getByRole('checkbox').count(),0);await previewBtn.click();await assertFeedback('دست‌کم یک عکس');
 const dataUrl=await p.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;canvas.getContext('2d').fillRect(0,0,32,32);return canvas.toDataURL('image/png');});
 await propertyForm.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(dataUrl.split(',')[1],'base64')});
 await next.click();await next.click();await previewBtn.click();
 const propertyPreview=propertyReg.getByRole('region',{name:'پیش‌نمایش آگهی'}),submitBtn=propertyPreview.getByRole('button',{name:'ارسال برای بررسی',exact:true});await submitBtn.waitFor();assert(await propertyPreview.getByText('برای ارسال آگهی، شمارهٔ همراه ایران باید تأیید شده باشد. با ارسال آگهی برای بررسی، شمارهٔ تأییدشدهٔ حسابت پس از انتشار برای همه نمایش داده می‌شود.',{exact:true}).isVisible());assert.equal(await propertyForm.isVisible(),false);assert.equal(await propertyPreview.locator('.pelak-ad-editor__primary:visible').count(),1);
 await p.evaluate(()=>{window.propertyFailure=true;});await submitBtn.click();await assertFeedback('نوع معامله و ملک را تکمیل کن.');
 assert.equal(await propertyStatus.evaluate(node=>!!node.closest('.pelak-ad-editor__preview')),true);
 assert.equal(await p.evaluate(()=>window.propertyRow.status),'draft');assert.equal(await p.evaluate(()=>window.propertyUploads),1);assert.equal(await p.evaluate(()=>window.propertySent),0);
 await p.evaluate(()=>{window.propertyFailure='phone';});await submitBtn.click();await assertFeedback('ارسال این دسته نیاز به شمارهٔ همراه ایرانِ تأییدشده دارد.');assert.equal(await p.evaluate(()=>window.propertyRow.status),'draft');assert.equal(await p.evaluate(()=>window.propertyUploads),1);
 await p.evaluate(()=>{window.propertyFailure=false;});await submitBtn.click();await assertFeedback('آگهی برای بررسی ارسال شد.');const done=propertyReg.getByRole('region',{name:'نتیجهٔ ثبت آگهی'});assert(await done.isVisible());assert.equal(await propertyForm.isVisible(),false);assert.equal(await propertyPreview.isVisible(),false);assert.equal(await done.locator('.pelak-ad-editor__primary:visible').count(),1);
 assert.equal(await p.evaluate(()=>window.propertyRow.share_verified_phone),true);assert.equal(await p.evaluate(()=>window.propertyRow.status),'pending');assert.equal(await p.evaluate(()=>window.propertyUploads),1);assert.equal(await p.evaluate(()=>window.propertySent),1);
 assert.equal(await p.evaluate(()=>window.propertyWrites.filter(x=>x.category==='property').length),1);
 assert.equal(await p.evaluate(()=>window.propertyRow.city),'رشت');if(width===390){assert.equal(await p.evaluate(()=>typeof window.propertyRow.public_latitude),'number');assert.equal(await p.evaluate(()=>typeof window.propertyRow.public_longitude),'number');}if(width===390)await propertyReg.screenshot({path:'/tmp/pelak-property-submit-success.png'});assert.equal(errors.length,0,errors.join(';'));
 await propertyReg.getByRole('button',{name:'بستن',exact:true}).click();

 // The motor tab retains its two actions; service, goods, business and parts
 // share one top-level tab without removing storefront or registration flows.
 await p.locator('#pelakRealCategoryTabs button[data-category=auto]').click();await p.locator('[data-pelak-vehicle-type]').selectOption('motor');
 const motorPair=p.locator('#pelakRealCategoryHost .pelak-category-switch');
 assert.equal(await motorPair.getByRole('button').count(),2);
 const motorAds=motorPair.getByRole('button',{name:'آگهی‌های موتورسیکلت',exact:true}),motorStores=motorPair.getByRole('button',{name:'فروشگاه‌های موتور',exact:true});
 assert(Math.abs((await motorAds.boundingBox()).width-(await motorStores.boundingBox()).width)<=1);
 await motorStores.click();await p.getByRole('button',{name:'ثبت فروشگاه',exact:true}).waitFor();await motorAds.click();await p.getByRole('button',{name:'＋ ثبت آگهی'}).waitFor();
 await p.locator('#pelakRealCategoryTabs button[data-category=services]').click();
 const market=p.locator('#pelakRealCategoryHost .pelak-market-subgroups');
 assert.equal(await market.getByRole('button').count(),4);assert.equal(await market.locator('[data-market-subgroup=all]').getAttribute('aria-pressed'),'true');
 for(const group of ['services','goods','parts']){
  const tab=market.locator('[data-market-subgroup='+group+']');await tab.click();
  assert.equal(await tab.getAttribute('aria-pressed'),'true');
  if(group==='parts'){
   const partPair=p.locator('#pelakRealCategoryHost .pelak-category-switch:not(.pelak-market-subgroups)');
   const ads=partPair.getByRole('button',{name:'آگهی‌های لوازم یدکی',exact:true}),stores=partPair.getByRole('button',{name:'فروشگاه‌های لوازم یدکی',exact:true});
   await stores.click();await p.getByRole('button',{name:'ثبت فروشگاه',exact:true}).waitFor();await ads.click();
   assert.equal(await ads.getAttribute('aria-pressed'),'true');
   await p.getByRole('button',{name:'＋ ثبت آگهی'}).waitFor();
  }else await p.getByRole('button',{name:'＋ ثبت آگهی'}).waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 }


 // All has one feed; newspaper subcategories still navigate independently.
 await p.evaluate(()=>{window.fixtureRows=['lost_items','lost_documents','jobs','roommates'].map((category,i)=>({category,id:'00000000-0000-4000-8000-00000000000'+(i+1),title:'آگهی نمونه '+category,city:'رشت',details:'{}',intent:'offer',amount_toman:null,photo_paths:[],published_at:'2026-12-22T00:00:00Z',expires_at:'2099-01-01'}))});
 await p.locator('#pelakRealCategoryTabs button[data-category=all]').click();
 await p.waitForFunction(()=>document.querySelectorAll('.pelak-unified-ad-feed [data-pelak-all-id]').length===4);
 assert.equal(await p.locator('.pelak-unified-ad-feed').count(),1);
 assert.equal(await p.locator('.pelak-unified-ad-feed [data-pelak-all-id]').count(),4);
 for(const section of ['lost_items','jobs','roommates']){
  await p.locator('#pelakRealCategoryTabs button[data-category=newspaper]').click();
  await p.locator('#pelakRealCategoryHost .pelak-paper-subtabs button[data-newspaper-category='+section+']').click();
  const tab=p.locator('#pelakRealCategoryHost .pelak-paper-subtabs button[data-newspaper-category='+section+']');
  await tab.waitFor();assert.equal(await tab.getAttribute('aria-pressed'),'true','All → '+section);
  await p.evaluate(()=>{window.queryOps=[];window.PelakLocation.set({province:'گیلان',city:'رشت'});});
  await p.waitForFunction(([key])=>window.queryOps.some(op=>op[0]==='pelak_category_public_listings'&&(key==='lost_items'?op[1]==='in'&&op[2]==='category'&&op[3].join(',')==='lost_items,lost_documents':op[1]==='eq'&&op[2]==='category'&&op[3]===key)),[section]);
  assert.equal(await tab.getAttribute('aria-pressed'),'true','Location → '+section);
  assert(await p.evaluate(()=>window.queryOps.some(op=>op[0]==='pelak_category_public_listings'&&['eq','in'].includes(op[1])&&op[2]==='city')));
  await p.evaluate(()=>window.PelakLocation.set({}));
 }
 await p.evaluate(()=>{window.fixtureRows=[];});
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
 await p.locator('#pelakRealCategoryTabs button[data-category=services]').click();
 await p.locator('#pelakRealCategoryHost [data-market-subgroup=parts]').click();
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

 // Legacy document detail links still enter the combined public tab on the standalone page.
 await p.evaluate(async()=>{window.fixtureRows=[{category:'lost_documents',id:'00000000-0000-4000-8000-000000000002',title:'مدرک آزمایشی قدیمی',city:'رشت',details:'{}',intent:'offer',amount_toman:null,photo_paths:[],published_at:'2026-12-22T00:00:00Z'}];await window.runStandalone();});
 const stand=p.locator('#home .pelak-paper-subtabs');
 await stand.getByRole('button',{name:'گمشده و پیداشده',exact:true}).waitFor();
 assert.equal(await stand.getByRole('button',{name:'گمشده و پیداشده',exact:true}).getAttribute('aria-pressed'),'true');
 await p.locator('#pelak-category-detail-title').waitFor();assert.equal(await p.locator('#pelak-category-detail-title').innerText(),'مدرک آزمایشی قدیمی');
 await p.getByRole('dialog').getByRole('button',{name:'بستن'}).click();
 await stand.getByRole('button',{name:'فرصت‌های شغلی',exact:true}).click();
 await p.evaluate(()=>window.PelakLocation.set({province:'گیلان',city:'رشت'}));
 assert.equal(await stand.getByRole('button',{name:'فرصت‌های شغلی',exact:true}).getAttribute('aria-pressed'),'true');
 console.log('PASS '+width+'px storefront, listing wizard, country switching, required province/city and mocked submission');await p.close();
}}finally{await b.close();server.close();}
