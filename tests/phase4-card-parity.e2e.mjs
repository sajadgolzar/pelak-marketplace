import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {createServer} from 'node:http';import path from 'node:path';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',root=process.cwd(),lateMode=process.env.QA_EARLY_LATE==='1',slowCover=process.env.QA_SLOW_EARLY_COVER==='1',failedCover=process.env.QA_FAILED_EARLY_COVER==='1',earlyMode=lateMode||slowCover||failedCover||process.env.QA_EARLY_ALL==='1';
const id=n=>'11111111-2222-4333-8444-'+String(n).padStart(12,'0');
const cars=[1,2].map(n=>({id:id(n),user_id:id(100+n),listing_status:'published',expires_at:'2099-01-01T00:00:00Z',created_at:'2026-12-10T00:00:00Z',published_at:'2026-12-10T00:00:00Z',title:'خودرو آزمایشی '+n,make:'BMW',model:'320',trim:'',year:2022,price:200000000,currency:'IRR',city:'رشت',country:'ایران',vehicle_status:'ready',description:'توضیحات واقعی آزمایشی',mileage_km:12000,seller_phone:'+989999999999',seller_contact_consent:n===1,seller_whatsapp:n===1,image_paths:n===1?[id(n)+'/one.jpg',id(n)+'/two.jpg',id(n)+'/three.jpg']:[id(n)+'/one.jpg']}));
const art={id:id(9),category:'services',intent:'offer',title:'نقاشی آزمایشی',city:'رشت',details:JSON.stringify({'رستهٔ شغلی':'craftshop','شرح خدمات':'تابلوی نقاشی','محدودهٔ خدمت':'گیلان'}),amount_toman:20000,photo_paths:[id(9)+'/one.jpg',id(9)+'/two.jpg',id(9)+'/three.jpg'],contact_phone:'+989888888888',published_at:'2026-12-12T00:00:00Z',expires_at:'2099-01-01T00:00:00Z',storefront_id:null};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'),relative=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname,f=path.resolve(root,'.'+relative);
 if(!f.startsWith(root+'/'))throw Error();
 const ext=path.extname(f),type={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}[ext]||'application/octet-stream';
 res.setHeader('content-type',type);res.end(await readFile(f));
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const localOrigin='http://127.0.0.1:'+server.address().port,origin=earlyMode?'https://pelakauto.ir':localOrigin;
const browser=await PW[engine].launch({...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
try{
 const configs=engine==='chromium'?[[320,false],[390,false],[390,true],[1280,false]]:engine==='webkit'?[[390,false],[390,true],[1280,false]]:[[390,false],[1280,false]];
 for(const [width,pwa] of configs){
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',hasTouch:width<600});
  let firstCoverRequests=0;const p=await ctx.newPage(),errors=[],writes=[],cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(20000);const storagePending=new Set(),storageFailed=[];const isStorage=r=>new URL(r.url()).pathname.startsWith('/storage/v1/');p.on('request',r=>{if(isStorage(r))storagePending.add(r);});p.on('requestfinished',r=>storagePending.delete(r));p.on('requestfailed',r=>{storagePending.delete(r);if(isStorage(r))storageFailed.push({url:new URL(r.url()).pathname,error:r.failure()?.errorText});});const waitStorageQuiet=async()=>{const deadline=Date.now()+8000;let since=0;while(Date.now()<deadline){if(storagePending.size===0){since ||= Date.now();if(Date.now()-since>=300)break;}else since=0;await new Promise(r=>setTimeout(r,50));}assert.equal(storagePending.size,0,'storage requests must finish before actual document navigation');assert.deepEqual(storageFailed,[],'mocked signing and media cannot fail before document navigation');};let gateOriginal=null,releaseOriginal=null,homeVerified=false;const mediaRequests=[],initialRequests=[];
  await p.addInitScript(pwa=>{if(pwa)Object.defineProperty(navigator,'standalone',{value:true});
    window.qaDocumentToken=Math.random().toString(36);window.qaPersistedPageShow=false;window.addEventListener('pageshow',e=>{window.qaPersistedPageShow=e.persisted;});window.qaShared=[];Object.defineProperty(navigator,'share',{configurable:true,value:async payload=>window.qaShared.push(payload)});
    window.qaHomeFrames={samples:0,carOnly:0,wrongTab:0};
    const checkHome=()=>{const t=document.querySelector('#pelakInitialCategoryTabs,#pelakRealCategoryTabs'),cars=document.getElementById('cars');
      if(t&&cars){qaHomeFrames.samples++;if(cars.getBoundingClientRect().height>0)qaHomeFrames.carOnly++;const active=t.querySelector('[aria-current=page],[aria-pressed=true]');if(active?.textContent.trim()!=='همه')qaHomeFrames.wrongTab++;}
      if(!document.querySelector('.pelak-unified-ad-feed'))requestAnimationFrame(checkHome);
    };requestAnimationFrame(checkHome);
  },pwa);
  await p.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url()),n=u.pathname,b=req.postDataJSON?.();initialRequests.push(n);
   if(n==='/api/public-feed')return r.fulfill({json:{v:1,snapshot:'2026-12-23T00:00:00Z',rows:cars,hasMore:false}});
   if(earlyMode&&n==='/api/public-all-feed'){
    if(lateMode)await new Promise(r=>setTimeout(r,1600));
    const columns='id,user_id,title,make,model,trim,year,mileage_km,price,price_negotiable,currency,country,city,description,vehicle_status,listing_status,created_at,published_at,image_paths,expires_at,engine_cc,engine_power_hp,body_condition,technical_condition,comprehensive_insurance,third_party_insurance,seller_phone,seller_whatsapp,seller_contact_consent';return r.fulfill({json:{v:1,propertyReady:true,snapshot:new Date().toISOString(),columns,categoryKey:'car_wanted|jobs|lost_documents|lost_items|motor|newspaper|other|parts|property|roommates|services',car:[...cars].reverse(),catalog:[art]}});
   }
   if(earlyMode&&u.origin===origin){if(/\/cover$/.test(n)&&u.searchParams.get('card')==='1'){if((slowCover||failedCover)&&n==='/market/ad/'+art.id+'/cover'&&!u.searchParams.has('photo')){firstCoverRequests++;if(failedCover)return r.fulfill({status:503,body:''});await new Promise(r=>setTimeout(r,6900));}return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480"><rect width="480" height="480" fill="green"/></svg>'});}try{const local=await fetch(localOrigin+u.pathname+u.search);return r.fulfill({status:local.status,contentType:local.headers.get('content-type')||'application/octet-stream',body:Buffer.from(await local.arrayBuffer())});}catch{return r.abort();}}
   if(u.origin===origin)return r.continue();
   if(!u.hostname.endsWith('supabase.co'))return r.abort();
   if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
   if(n.startsWith('/storage/v1/object/sign/')&&req.method()==='POST'){
    const signed=n.replace('/storage/v1','').replace('/object/sign/',b?.transform?'/render/image/sign/':'/object/sign/')+'?token=qa';
    return r.fulfill({json:{signedURL:signed},headers:cors});
   }
   if(n.startsWith('/storage/v1/')&&req.method()==='GET'){mediaRequests.push(n);if(gateOriginal&&n.includes(gateOriginal.path)&&n.includes('/object/sign/'))await gateOriginal.wait;return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="'+(n.includes('two.jpg')?'#b48324':'#127567')+'"/></svg>',headers:cors});}
   if(lateMode&&!homeVerified&&(n.endsWith('/pelak_search_public_v1')||n.endsWith('/pelak_category_public_listings')||n.endsWith('/pelak_property_market_ready_v1'))){await new Promise(r=>setTimeout(r,3500));return r.abort().catch(()=>{});}
   let json=[];
   if(n==='/rest/v1/listings'||n.endsWith('/pelak_search_public_v1')){
    const filter=u.searchParams.get('id');json=filter?.startsWith('eq.')?cars.filter(x=>x.id===filter.slice(3)):filter?.startsWith('in.')?cars.filter(x=>filter.includes(x.id)):cars;
    if(req.headers()['accept']?.includes('vnd.pgrst.object')&&json.length===1)json=json[0];
   } else if(n.endsWith('/pelak_category_public_listings'))json=[art];
   else if(n.endsWith('/pelak_property_market_ready_v1')||n.endsWith('/pelak_category_safety_ready_v1'))json=true;
   else if(n.endsWith('/pelak_search_storefronts_v1')&&!homeVerified)return r.fulfill({status:503,json:{message:'unrelated storefront readiness unavailable'},headers:cors});
   else if(n.endsWith('/pelak_category_social_api_v1')){
    if(b?.p_action==='status')json={enabled:true};
    else if(b?.p_action==='stats'){assert.equal(b.p_data.listing_id,art.id);json={likes:2,dislikes:1,comments:1,my_vote:0,is_owner:false,bookmarked:false};}
    else if(b?.p_action==='comments'){assert.equal(b.p_data.listing_id,art.id);json=[{id:id(56),body:'نظر نمونه دسته خدمات',created_at:'2026-12-15T00:00:00Z',replies:0,likes:0,author_name:'کاربر آزمایشی',is_owner:false}];}
    else {writes.push(b?.p_action);json={ok:false};}
   }else if(n.endsWith('/pelak_social_api_v1')){
    if(b?.p_action==='status')json={enabled:true};
    else if(b?.p_action==='stats')json={likes:2,dislikes:1,comments:1,my_vote:0,is_owner:false};
    else if(b?.p_action==='comments')json=[{id:id(55),body:'نظر آزمایشی',created_at:'2026-12-15T00:00:00Z',replies:0,likes:0,author_name:'کاربر آزمایشی',is_owner:false}];
    else {writes.push(b?.p_action);json={ok:false};}
   }else if(!['GET','POST'].includes(req.method()))writes.push(n);
   return r.fulfill({json,headers:cors});
  });
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  const allTab=p.locator('#pelakRealCategoryTabs [data-category=all]');
  await allTab.waitFor({state:'visible'});
  assert.equal(await allTab.getAttribute('aria-pressed'),'true','plain homepage opens All');
  const initialFeed=p.locator('.pelak-unified-ad-feed');
  await initialFeed.locator('[data-pelak-all-id="catalog:'+art.id+'"]').waitFor({state:'visible'});
  await initialFeed.locator('[data-pelak-all-id="car:'+cars[0].id+'"]').waitFor({state:'visible'});
  assert.equal(await p.locator('#cars').isVisible(),false,'vehicle-only feed hidden on All');
  assert.equal(await p.locator('#pelakApprovedTools').isVisible(),true,'tools remain on home All');
  assert.equal(initialRequests.filter(x=>x==='/api/public-feed').length,0,'no duplicate hidden vehicle startup feed');assert.equal(initialRequests.filter(x=>x.endsWith('/pelak_search_public_v1')).length,lateMode?1:earlyMode?0:1,'exactly one initial source path');assert.equal(initialRequests.filter(x=>x.endsWith('/pelak_category_public_listings')).length,lateMode?1:earlyMode?0:1,'no duplicate category query');assert.equal(initialRequests.filter(x=>x.endsWith('/pelak_public_showroom_directory')).length,0,'hidden showroom strip does not compete at startup');
  if(earlyMode){assert.equal(initialRequests.filter(x=>x==='/api/public-all-feed').length,1);assert.equal(initialRequests.filter(x=>x.endsWith('/pelak_property_market_ready_v1')).length,lateMode?1:0,'property ready verified by exact endpoint');await p.waitForFunction(()=>document.querySelector('.pelak-unified-ad-feed .pelak-category-card-media img')?.naturalWidth>0);assert.ok(initialRequests.includes('/market/ad/'+art.id+'/cover'),'newest category thumbnail warmed before SDK');if(slowCover){const coverPath='/market/ad/'+art.id+'/cover',signPath='/storage/v1/object/sign/pelak-category-photos/'+art.photo_paths[0];assert.equal(firstCoverRequests,1,'must reuse the same in-flight cover');assert.equal(initialRequests.filter(x=>x===signPath).length,0,'must not abandon the authorized early thumbnail before its valid deadline');assert.match(await initialFeed.locator('[data-pelak-all-id="catalog:'+art.id+'"] img[data-pelak-frame="0"]').getAttribute('src'),/\/market\/ad\//);}if(failedCover){const signPath='/storage/v1/object/sign/pelak-category-photos/'+art.photo_paths[0];assert.equal(firstCoverRequests,1);assert.equal(initialRequests.filter(x=>x===signPath).length,1,'genuine preview failure uses direct fallback exactly once');}assert.equal(initialRequests.filter(x=>x.endsWith('/pelak_search_storefronts_v1')).length,0);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);console.log('PASS early All',engine,width,pwa,lateMode?'late edge wins despite slower SDK read':'single approved public feed and thumbnail, no gated RPC or writes');await ctx.close();continue;}
  assert.equal(initialRequests.filter(x=>x.endsWith('/pelak_search_storefronts_v1')).length,0,'unrelated storefront readiness must not gate All');homeVerified=true;
  const homeFrames=await p.evaluate(()=>qaHomeFrames);assert.ok(homeFrames.samples>0);
  assert.equal(homeFrames.carOnly,0,'no visible old vehicle feed before All');assert.equal(homeFrames.wrongTab,0,'no transient vehicle tab before All');


  // Short public browsing return: preserve actual DOM, decoded gallery and scroll.
  const resumeCard=initialFeed.locator('[data-pelak-all-id="car:'+cars[0].id+'"]'),resumeMedia=resumeCard.locator('.car-photo');
  await resumeCard.scrollIntoViewIfNeeded();await resumeMedia.locator('img[data-pelak-frame="0"]').waitFor({state:'visible'});
  await resumeMedia.press('ArrowLeft');await resumeMedia.locator('img[data-pelak-frame="1"]').waitFor({state:'visible'});
  const feedRequests=()=>initialRequests.filter(x=>x.endsWith('/pelak_search_public_v1')||x.endsWith('/pelak_category_public_listings')).length;
  const beforeResumeRequests=feedRequests(),beforePhotoRequests=mediaRequests.filter(x=>x.includes(cars[0].image_paths[1])).length;await resumeCard.evaluate(e=>{window.qaResumeNode=e;});
  await p.locator('#pelakMenuTrigger').click();const journalRoute=p.locator('#pelakMenuItems button[data-target=journal]');if(!await journalRoute.isVisible())await p.locator('#pelakMenuItems > .pelak-menu-group-title[data-pelak-menu-group=knowledge]').click();await journalRoute.waitFor({state:'visible'});const savedScroll=await p.evaluate(()=>window.scrollY);await journalRoute.click();
  await p.locator('#pelakRealCategoryHost').waitFor({state:'hidden'});await p.waitForTimeout(300);await p.evaluate(()=>window.pelakGoBack());
  await resumeMedia.locator('img[data-pelak-frame="1"]').waitFor({state:'visible'});
  await p.waitForFunction(y=>Math.abs(window.scrollY-y)<5,savedScroll);
  assert.equal(await p.evaluate(()=>qaResumeNode.isConnected),true,'same-document return keeps original public card');assert.equal(feedRequests(),beforeResumeRequests,'no duplicate public feed load on short return');assert.equal(mediaRequests.filter(x=>x.includes(cars[0].image_paths[1])).length,beforePhotoRequests,'no duplicate decoded current-photo download');
  // Simulated page lifecycle events use the same event handlers as mobile BFCache.
  await p.evaluate(()=>{dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));});
  assert.equal(await p.evaluate(()=>qaResumeNode.isConnected),true);assert.equal(feedRequests(),beforeResumeRequests);
  // A stale page return must remount from the public endpoint; never reuse an old card.
  await p.evaluate(()=>{dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));const now=Date.now,base=now();Date.now=()=>base+21000;try{dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));}finally{Date.now=now;}});
  await p.waitForFunction(()=>!qaResumeNode.isConnected);await initialFeed.locator('[data-pelak-all-id="car:'+cars[0].id+'"]').waitFor({state:'visible'});assert.ok(feedRequests()>beforeResumeRequests,'stale return refreshed from current public feed');
  // Expiry overrides a short BFCache return, and location invalidates a suspended browse.
  await resumeCard.evaluate(e=>{window.qaExpiredNode=e;e.dataset.pelakPublicExpiry=String(Date.now()-1);dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));});
  await p.waitForFunction(()=>!qaExpiredNode.isConnected);await resumeCard.waitFor({state:'visible'});
  await resumeCard.evaluate(e=>{window.qaGeoNode=e;window.pelakNavigate('about',{scroll:false});});await p.locator('#pelakRealCategoryHost').waitFor({state:'hidden'});await p.evaluate(()=>{window.dispatchEvent(new Event('pelak:location-change'));window.pelakGoBack();});
  await p.waitForFunction(()=>!qaGeoNode.isConnected);await resumeCard.waitFor({state:'visible'});
  if(width===390&&!pwa){
   // A real history navigation (not a fabricated navigation timing type).
   await resumeCard.scrollIntoViewIfNeeded();await waitStorageQuiet();
   const originalDocument=await p.evaluate(()=>qaDocumentToken);
   await p.goto(origin+'/about/',{waitUntil:'domcontentloaded'});
   const persisted=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('pelak_public_all_return_v1')||'null'));
   assert.ok(persisted,'guest pagehide stored only an eligible public anchor');assert.deepEqual(Object.keys(persisted).sort(),['key','kind','offset','t','v']);
   await p.goBack({waitUntil:'domcontentloaded'});
   const restored=p.locator('[data-pelak-all-id="'+persisted.key+'"]');await restored.waitFor({state:'visible'});
   const historyGeometry=({key,offset})=>{const el=[...document.querySelectorAll('[data-pelak-all-id]')].find(x=>x.dataset.pelakAllId===key),sc=document.scrollingElement;if(!el||!sc)return null;const top=el.getBoundingClientRect().top,max=Math.max(0,sc.scrollHeight-sc.clientHeight),target=Math.min(max,Math.max(0,scrollY+top-offset));return{top,max,target,y:scrollY,type:performance.getEntriesByType('navigation')[0]?.type,persisted:qaPersistedPageShow,token:qaDocumentToken};};
   try{await p.waitForFunction(({key,offset})=>{const el=[...document.querySelectorAll('[data-pelak-all-id]')].find(x=>x.dataset.pelakAllId===key),sc=document.scrollingElement;if(!el||!sc)return false;const target=Math.min(Math.max(0,sc.scrollHeight-sc.clientHeight),Math.max(0,scrollY+el.getBoundingClientRect().top-offset));return Math.abs(scrollY-target)<6;},persisted);await p.waitForTimeout(1200);const restoredGeometry=await p.evaluate(historyGeometry,persisted);assert.ok(Math.abs(restoredGeometry.y-restoredGeometry.target)<6,JSON.stringify(restoredGeometry));assert.ok(restoredGeometry.token===originalDocument?restoredGeometry.persisted:restoredGeometry.type==='back_forward',JSON.stringify(restoredGeometry));console.log('Real history return',engine,JSON.stringify(restoredGeometry));}catch(e){console.error('History restoration geometry',engine,JSON.stringify(await p.evaluate(historyGeometry,persisted)));throw e;}
   assert.equal(await p.evaluate(()=>sessionStorage.getItem('pelak_public_all_return_v1')),null,'history hint consumed once');
   // Normal new navigation must discard a hint, not impersonate a history return.
   await waitStorageQuiet();await p.goto(origin+'/about/',{waitUntil:'domcontentloaded'});await p.evaluate(h=>sessionStorage.setItem('pelak_public_all_return_v1',JSON.stringify({...h,t:Date.now()})),persisted);
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});await p.locator('#pelakRealCategoryTabs [data-category=all]').waitFor({state:'visible'});assert.equal(await p.evaluate(()=>sessionStorage.getItem('pelak_public_all_return_v1')),null);
  }


  await p.locator('#pelakRealCategoryTabs [data-category=auto]').click();await p.locator('#pelakCompactFilterToggle').click();await p.locator('[data-pelak-vehicle-type]').selectOption('auto');
  assert.equal(await p.locator('#pelakRealCategoryTabs [data-category=auto]').getAttribute('aria-pressed'),'true');

  const car=p.locator('#carsGrid .car-card').first(),second=p.locator('#carsGrid .car-card').nth(1);await car.waitFor({state:'visible'});
  await car.locator('.car-photo img').waitFor({state:'visible'});
  await car.scrollIntoViewIfNeeded();
  const geometry=async(card,selector)=>card.evaluate((el,sel)=>{const a=el.getBoundingClientRect(),m=el.querySelector(sel).getBoundingClientRect();return {width:a.width,radius:getComputedStyle(el).borderRadius,mediaWidth:m.width,mediaHeight:m.height,overflow:el.scrollWidth>el.clientWidth+1};},selector);
  const footerGeometry=async(card)=>{const x=await card.evaluate(e=>{const f=e.querySelector('.pelak-shared-card-footer'),r=f.getBoundingClientRect(),cta=f.querySelector('.pelak-card-open,.pelak-category-open'),controls=[...f.querySelectorAll('.pelak-shared-card-social button')].filter(n=>n.getClientRects().length),a=cta.getBoundingClientRect();return{fit:controls.every(n=>{const b=n.getBoundingClientRect();return b.width>=43.5&&b.height>=43.5&&b.left>=r.left-1&&b.right<=r.right+1&&b.top>=r.top-1&&b.bottom<=r.bottom+1})&&a.width>=44&&a.height>=44,controls:controls.length,oneRow:controls.every(n=>Math.abs(n.getBoundingClientRect().y-a.y)<5),fullWidth:Math.abs(a.width-r.width)<=2,socialWidths:controls.map(n=>n.getBoundingClientRect().width),cta:getComputedStyle(cta).backgroundColor,price:getComputedStyle(e.querySelector('.price,strong')).color};});assert.equal(x.fit,true,JSON.stringify(x));assert.equal(x.controls,5);assert.equal(x.cta,'rgb(228, 244, 235)');assert.equal(x.price,'rgb(11, 97, 116)');if(width===390)assert.equal(x.oneRow,true,'standard mobile card has one continuous action row '+JSON.stringify(x));if(width===320){assert.equal(x.fullWidth,true,'narrow CTA spans footer');assert.ok(Math.max(...x.socialWidths)-Math.min(...x.socialWidths)<=6,'narrow controls distributed evenly '+JSON.stringify(x));}return x;};
  const socialParity=async(card,dialog)=>{
   const cardRow=card.locator('.pelak-shared-card-social'),detailRow=dialog.locator('.pelak-detail-socialbar');
   await detailRow.locator('button[data-action=comments]').waitFor({state:'visible'});
   await detailRow.locator('button:is(.pelak-bookmark,.pelak-category-bookmark-shared)').waitFor({state:'visible'});
   const view=row=>row.evaluate(e=>Array.from(e.querySelectorAll('button')).filter(b=>b.getClientRects().length).map(b=>{const r=b.getBoundingClientRect(),s=getComputedStyle(b),svg=b.querySelector('svg'),key=b.classList.contains('pelak-bookmark')||b.classList.contains('pelak-category-bookmark-shared')?'bookmark':b.classList.contains('pelak-feed-share')||b.classList.contains('pelak-category-share')?'share':b.dataset.action;return {key,x:r.x,y:r.y,w:r.width,h:r.height,color:s.color,background:s.backgroundColor,icon:svg?getComputedStyle(svg).width:null,count:b.querySelector('.ps-action-count')?getComputedStyle(b.querySelector('.ps-action-count')).fontSize:null}}).sort((a,b)=>a.x-b.x));
   const a=await view(cardRow),b=await view(detailRow),keys=['like','dislike','comments','share','bookmark'];
   for(const controls of [a,b]){assert.deepEqual(controls.map(c=>c.key),keys);assert.ok(controls.every(c=>c.w>=43.5&&c.h>=43.5));assert.ok(controls.every(c=>Math.abs(c.y-controls[0].y)<4),JSON.stringify(controls));}
   assert.deepEqual(b.map(({key,color,background,icon,count})=>({key,color,background,icon,count})),a.map(({key,color,background,icon,count})=>({key,color,background,icon,count})));
   const layout=await detailRow.evaluate(e=>{const box=e.getBoundingClientRect(),buttons=[...e.querySelectorAll('button')].filter(b=>b.getClientRects().length),first=buttons.reduce((a,b)=>a.getBoundingClientRect().left<b.getBoundingClientRect().left?a:b);return {firstOffset:first.getBoundingClientRect().left-box.left,direction:getComputedStyle(e).direction,borders:buttons.map(b=>getComputedStyle(b).borderTopWidth)};});
   assert.equal(layout.direction,'ltr');assert.ok(Math.abs(layout.firstOffset)<=3,JSON.stringify(layout));assert.ok(layout.borders.every(x=>x==='0px'),JSON.stringify(layout));
   assert.equal(await dialog.locator('.pelak-detail-socialbar').count(),1);
  };
  const a=await geometry(car,'.car-photo');assert.equal(a.overflow,false);
  assert.ok(Math.abs(a.mediaWidth/(a.width-18)-.42)<.025,'approved right-side image ratio');assert.ok(Math.abs(a.mediaHeight-a.mediaWidth)<=2,'stable square contain media '+JSON.stringify(a));
  const ccount=car.locator('.pelak-photo-count');await ccount.waitFor({state:'visible'});assert.match(await ccount.textContent(),/۱ از ۳/);
  assert.equal(await car.locator('.pelak-gallery-controls button').count(),0);await car.locator('.car-photo').press('ArrowRight');await ccount.filter({hasText:'۳ از ۳'}).waitFor();await car.locator('.car-photo').press('ArrowLeft');await ccount.filter({hasText:'۱ از ۳'}).waitFor();await car.locator('.car-photo').press('ArrowLeft');
  await p.waitForFunction(()=>document.querySelector('#carsGrid .car-card .pelak-photo-count')?.textContent.includes('۲ از ۳'));
  await p.waitForFunction(()=>document.querySelector('#carsGrid .car-card .car-photo img')?.dataset.pelakLoadedPhoto?.endsWith('/two.jpg'));
  await car.locator('.car-photo').press('ArrowLeft');await ccount.filter({hasText:'۳ از ۳'}).waitFor();await car.locator('.car-photo').press('ArrowLeft');await ccount.filter({hasText:'۱ از ۳'}).waitFor();await car.locator('.car-photo').press('ArrowRight');await ccount.filter({hasText:'۳ از ۳'}).waitFor();await car.locator('.car-photo').press('ArrowRight');await ccount.filter({hasText:'۲ از ۳'}).waitFor();
  const carSwipe=async forward=>car.locator('.car-photo').evaluate((el,f)=>{const b=el.getBoundingClientRect(),base={bubbles:true,pointerType:'touch',pointerId:45,isPrimary:true,button:0,clientY:b.y+b.height*.45};el.dispatchEvent(new PointerEvent('pointerdown',{...base,clientX:b.x+b.width*(f?.15:.90)}));el.dispatchEvent(new PointerEvent('pointermove',{...base,clientX:b.x+b.width*.5}));el.dispatchEvent(new PointerEvent('pointerup',{...base,clientX:b.x+b.width*(f?.90:.15)}));},forward);
  await carSwipe(true);await ccount.filter({hasText:'۳ از ۳'}).waitFor();await carSwipe(false);await ccount.filter({hasText:'۲ از ۳'}).waitFor();
  // iOS may cancel the PointerEvent path while actual touch events continue.
  const touchSwipe=async(locator,forward)=>locator.evaluate((el,f)=>{const b=el.getBoundingClientRect(),y=b.y+b.height*.45,x=b.x+b.width*(f?.15:.90),end=b.x+b.width*(f?.90:.15),p={bubbles:true,pointerType:'touch',pointerId:56,isPrimary:true,button:0,clientY:y};const point=x=>({identifier:56,clientX:x,clientY:y});const event=(type,pts,changed)=>{const ev=new Event(type,{bubbles:true,cancelable:true});Object.defineProperties(ev,{touches:{value:pts},changedTouches:{value:changed}});el.dispatchEvent(ev);};el.dispatchEvent(new PointerEvent('pointerdown',{...p,clientX:x}));event('touchstart',[point(x)],[point(x)]);el.dispatchEvent(new PointerEvent('pointercancel',{...p,clientX:x}));event('touchmove',[point((x+end)/2)],[point((x+end)/2)]);event('touchend',[],[point(end)]);},forward);
  await touchSwipe(car.locator('.car-photo'),true);await ccount.filter({hasText:'۳ از ۳'}).waitFor();await touchSwipe(car.locator('.car-photo'),false);await ccount.filter({hasText:'۲ از ۳'}).waitFor();
  assert.equal(await second.locator('.pelak-photo-count').count(),0);assert.equal(await second.getByRole('button',{name:'عکس بعدی',exact:true}).count(),0);
  // Optional fullscreen acceptance uses the actual public detail and same decoded element.
  async function fullscreenCheck(detail,selector,kind,count){
   const media=detail.locator(selector);await media.scrollIntoViewIfNeeded();await media.locator('img[data-pelak-frame]').waitFor();
   const before=await media.evaluate(el=>{window.qaFullscreenMedia=el;window.qaFullscreenImage=el.querySelector('img[data-pelak-frame]');const parent=el.closest('.pelak-detail-dialog,dialog');return {index:Number(qaFullscreenImage.dataset.pelakFrame),path:qaFullscreenImage.dataset.pelakLoadedPhoto,scroll:parent?.scrollTop||0};});
   const originalBefore=mediaRequests.filter(x=>x.includes(before.path)&&x.includes('/object/sign/')).length,t=Date.now();await media.click();
   const viewer=p.locator('dialog.pelak-photo-viewer[open]');await viewer.waitFor();const openMs=Date.now()-t;
   const displayed=viewer.locator('[data-pelak-fullscreen="1"]');assert.equal(await displayed.evaluate(el=>el===window.qaFullscreenMedia&&el.querySelector('img[data-pelak-frame]')===window.qaFullscreenImage),true);
   assert.equal(await viewer.evaluate(el=>el.getBoundingClientRect().width>=innerWidth-1&&el.getBoundingClientRect().height>=innerHeight-1),true);
   assert.equal(await viewer.locator('.pelak-gallery-next-wait:not([hidden])').count(),0);
   assert.equal(mediaRequests.filter(x=>x.includes(before.path)&&x.includes('/object/sign/')).length,originalBefore,'opening must not request the visible original again');
   if(count>1){
    const swipeT=Date.now(),expected=(before.index+1)%count;
    const rect=await displayed.boundingBox();await p.mouse.move(rect.x+rect.width*.2,rect.y+rect.height*.5);await p.mouse.down();await p.mouse.move(rect.x+rect.width*.8,rect.y+rect.height*.5,{steps:5});await p.mouse.up();
    await displayed.locator('img[data-pelak-frame="'+expected+'"]').waitFor();console.log(JSON.stringify({fullscreen:kind,width,pwa,openMs,swipeMs:Date.now()-swipeT,duplicateOriginalGET:0}));
    // Rightwards swipe is next; keyboard reverse restores original, including looping.
    await displayed.press('ArrowRight');await displayed.locator('img[data-pelak-frame="'+before.index+'"]').waitFor();
    assert.equal(await viewer.locator('.pelak-gallery-dot[aria-current=true]').count(),1);
   }else assert.equal(await viewer.locator('.pelak-gallery-dot').count(),0);
   // Multi-pointer pinch and reset, no extra photo navigation.
   await displayed.evaluate(el=>{const b=el.getBoundingClientRect(),y=b.y+b.height/2,x=b.x+b.width/2;const ev=(type,id,X)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'touch',pointerId:id,button:0,clientX:X,clientY:y}));ev('pointerdown',1,x-25);ev('pointerdown',2,x+25);ev('pointermove',1,x-80);ev('pointermove',2,x+80);ev('pointerup',1,x-80);ev('pointerup',2,x+80);});
   assert.equal(await displayed.evaluate(el=>el.classList.contains('pelak-photo-zoomed')),true);await displayed.press('0');assert.equal(await displayed.evaluate(el=>el.classList.contains('pelak-photo-zoomed')),false);
   if(process.env.PELAK_PREVIEW_DIR)await p.screenshot({path:process.env.PELAK_PREVIEW_DIR+'/fullscreen-'+kind+'-'+width+(pwa?'-pwa':'')+'.png'});
   if(kind==='category')await p.evaluate(()=>window.history.back());else await viewer.getByRole('button',{name:'بستن نمایش تمام صفحه'}).click();
   await viewer.waitFor({state:'detached'});await p.waitForFunction(()=>!window.history.state?.pelakFullscreenPhoto);await detail.waitFor({state:'visible'});await media.waitFor({state:'visible'});
   assert.equal(await media.evaluate(el=>el===window.qaFullscreenMedia),true);assert.equal(await media.locator('img[data-pelak-frame="'+before.index+'"]').count(),1);
   assert.equal(await media.evaluate((el,scroll)=>Math.abs((el.closest('.pelak-detail-dialog,dialog')?.scrollTop||0)-scroll)<4,before.scroll),true);
  }
  // Real vehicle public card opens the existing detail. Phone disclosure honors consent.
  gateOriginal={path:cars[0].image_paths[0],wait:new Promise(r=>releaseOriginal=r)};const vehicleT=Date.now();const previousCoverGets=mediaRequests.filter(x=>x.includes(gateOriginal.path)&&x.includes('/render/')).length;await car.locator('.pelak-card-open').click();const detail=p.locator('.pelak-detail-backdrop:not([hidden])');await detail.waitFor();const vehicleTextMs=Date.now()-vehicleT;
  await detail.locator('.pelak-detail-instant-cover').waitFor({state:'visible',timeout:3000});const vehiclePreviewMs=Date.now()-vehicleT;assert.equal(await detail.locator('img[data-pelak-frame="0"]').count(),0);assert.equal(mediaRequests.filter(x=>x.includes(gateOriginal.path)&&x.includes('/render/')).length,previousCoverGets);await new Promise(r=>setTimeout(r,350));releaseOriginal();await detail.locator('img[data-pelak-frame="0"]').waitFor();const vehicleOriginalMs=Date.now()-vehicleT;assert.equal(await detail.locator('.pelak-detail-instant-cover').count(),0);gateOriginal=null;
  const thumb=detail.locator('.pelak-gallery-thumb').first();
  await thumb.locator('canvas:not([hidden])').waitFor();
  const thumbGeometry=await thumb.evaluate(b=>{const c=b.querySelector('canvas'),s=getComputedStyle(c),r=c.getBoundingClientRect(),a=b.getBoundingClientRect();return {contains:s.objectFit==='contain',full:r.top>=a.top&&r.left>=a.left&&r.bottom<=a.bottom+1&&r.right<=a.right+1&&r.height>=a.height-6,position:s.position,number:b.querySelector('.pelak-thumb-number')?.textContent};});
  assert.deepEqual(thumbGeometry,{contains:true,full:true,position:'absolute',number:'۱'});
  await detail.locator('.pelak-gallery-thumb').nth(1).click();await detail.locator('.pelak-gallery-thumb').nth(1).locator('canvas:not([hidden])').waitFor();
  if(!earlyMode&&engine==='chromium')await fullscreenCheck(detail,'.pelak-detail-photo','car',3);
  await detail.locator('.pelak-detail-contact-group summary').click();assert.equal(await detail.locator('a[href^="tel:"]').getAttribute('href'),'tel:+989999999999');assert.equal(await detail.locator('a[href^="sms:"]').first().getAttribute('href'),'sms:+989999999999');
  await detail.locator('.pelak-detail-close').click();await second.locator('.pelak-card-open').click();await detail.waitFor();assert.equal(await detail.locator('a[href^="tel:"]').count(),0);if(!earlyMode&&engine==='chromium')await fullscreenCheck(detail,'.pelak-detail-photo','single',1);await detail.locator('.pelak-detail-close').click();
  // Existing social stats/comments and native share are real controls, not placeholders.
  const social=car.locator('.ps-feed-bar');await social.waitFor({state:'visible'});await car.locator('.pelak-bookmark').waitFor();const vehicleFooter=await footerGeometry(car);
  await social.locator('[data-action=comments]').click();const comments=p.locator('dialog.ps-sheet');await comments.waitFor();
  await comments.getByText('نظر آزمایشی',{exact:true}).waitFor();await comments.locator('.ps-close').click();
  await car.locator('.pelak-feed-share').click();assert.match(await p.evaluate(()=>qaShared.at(-1)?.url),/https:\/\/pelakauto\.ir\//);
  await car.locator('.pelak-card-open').click();await detail.waitFor();await socialParity(car,detail);
  await detail.locator('.pelak-detail-socialbar [data-action=comments]').click();await comments.getByText('نظر آزمایشی',{exact:true}).waitFor();await comments.locator('.ps-close').click();
  await detail.locator('.pelak-detail-socialbar .pelak-feed-share').click();assert.match(await p.evaluate(()=>qaShared.at(-1)?.url),/https:\/\/pelakauto\.ir\//);
  await detail.locator('.pelak-detail-close').click();
  // Existing vehicle bookmark and user-visible favorites/comparison remain functional.
  const mark=car.locator('.pelak-bookmark');await mark.waitFor();await mark.click();assert.equal(await mark.getAttribute('aria-pressed'),'true');
  const dock=p.locator('#pelakPwaBottomNav [data-route=favorites]');
  if(await dock.isVisible())await dock.click();else{await p.locator('#pelakMenuTrigger').click();await p.locator('#pelakMenuItems').getByRole('button',{name:'علاقه‌مندی‌ها',exact:true}).click();}
  const favorite=p.locator('#pelakFavCards .pelak-fav-item').first();await favorite.waitFor({state:'visible'});assert.equal(await favorite.locator('input[data-fav-compare]').count(),1);const favoriteMedia=favorite.locator('.pelak-fav-thumb');await favoriteMedia.locator('img[data-pelak-frame="0"]').waitFor();assert.equal(await favoriteMedia.locator('.pelak-gallery-dot').count(),3);await favoriteMedia.press('ArrowLeft');await favoriteMedia.locator('img[data-pelak-frame="1"]').waitFor();assert.equal(await favoriteMedia.locator('.pelak-gallery-dot').count(),3);assert.equal(await favoriteMedia.locator('.pelak-gallery-dot').nth(1).getAttribute('aria-current'),'true');await favorite.locator('.pelak-fav-details').click();await detail.waitFor();assert.equal(await detail.locator('.pelak-detail-contact-group').count(),1);await detail.locator('.pelak-detail-close').click();
  await p.locator('#pelakRealCategoryTabs [data-category=all]').click();
  const mixed=p.locator('.pelak-unified-ad-feed');await mixed.locator('[data-pelak-all-id]').first().waitFor();
  const cat=mixed.locator('.pelak-category-card--listing').first(),vc=mixed.locator('.car-card').first();await cat.waitFor();await vc.waitFor();
  const b=await geometry(cat,'.pelak-category-card-media'),v=await geometry(vc,'.car-photo');
  assert.equal(b.overflow,false);assert.equal(v.overflow,false);assert.ok(Math.abs(b.width-v.width)<=2,'mixed card widths differ '+JSON.stringify({b,v}));
  assert.equal(Math.round(b.mediaWidth),Math.round(v.mediaWidth));assert.equal(Math.round(b.mediaHeight),Math.round(v.mediaHeight));
  assert.equal(await cat.locator('.pelak-category-share').count(),1);await cat.scrollIntoViewIfNeeded();const categoryBar=cat.locator('.ps-bar');await categoryBar.waitFor({state:'visible'});assert.equal(await cat.locator('.pelak-bookmark').count(),0,'no native vehicle bookmark on non-car IDs');await cat.locator('.pelak-category-bookmark-shared').waitFor({state:'visible'});const categoryFooter=await footerGeometry(cat);await categoryBar.locator('[data-action=comments]').click();await comments.getByText('نظر نمونه دسته خدمات',{exact:true}).waitFor();await comments.locator('.ps-close').click();
  await cat.locator('.pelak-category-share').click();assert.equal(await p.evaluate(()=>qaShared.at(-1)?.url),'https://pelakauto.ir/market/ad/'+art.id+'/#share');
  assert.equal(await cat.getByRole('button',{name:'عکس بعدی',exact:true}).count(),0);await cat.locator('.pelak-category-card-media').press('ArrowLeft');await cat.locator('.pelak-card-count').filter({hasText:'۲ از ۳'}).waitFor();
  const media=cat.locator('.pelak-category-card-media');
  // Desktop must receive real mouse drag in ALL engines; mobile profiles
  // exercise touch in both directions. Firefox's emulated touch profile in
  // the CI browser does not deliver page.mouse pointer events at all.
  if(width>=760||engine==='chromium'){
   await media.evaluate(el=>el.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
   await p.waitForFunction(()=>{const el=document.querySelector('.pelak-unified-ad-feed .pelak-category-card--listing .pelak-category-card-media');if(!el)return false;const b=el.getBoundingClientRect();return [.25,.85].every(x=>{const target=document.elementFromPoint(b.x+b.width*x,b.y+b.height*.45);return target&&el.contains(target)&&!target.closest('button,a,input,select,textarea,summary');});});
   await media.evaluate(el=>{window.qaGalleryPointers=[];for(const type of ['pointerdown','pointerup','pointercancel','dragstart'])el.addEventListener(type,e=>window.qaGalleryPointers.push([type,e.pointerType,e.clientX,e.clientY,e.target.tagName]),true);});
   const box=await media.boundingBox();await p.mouse.move(box.x+box.width*.85,box.y+box.height*.45);await p.mouse.down();await p.mouse.move(box.x+box.width*.25,box.y+box.height*.45,{steps:6});await p.mouse.up();
   try{await cat.locator('.pelak-card-count').filter({hasText:'۱ از ۳'}).waitFor();}catch(e){console.error('Gallery mouse gesture',engine,width,await p.evaluate(()=>qaGalleryPointers));throw e;}
  }
  if(width<760){
   const swipe=async forward=>media.evaluate((el,f)=>{const b=el.getBoundingClientRect(),base={bubbles:true,pointerType:'touch',pointerId:41,isPrimary:true,button:0,clientY:b.y+40};el.dispatchEvent(new PointerEvent('pointerdown',{...base,clientX:b.x+b.width*(f ? .15 : .90)}));el.dispatchEvent(new PointerEvent('pointermove',{...base,clientX:b.x+b.width*.5}));el.dispatchEvent(new PointerEvent('pointerup',{...base,clientX:b.x+b.width*(f ? .90 : .15)}));},forward);
   if(engine!=='chromium'){await swipe(false);await cat.locator('.pelak-card-count').filter({hasText:'۱ از ۳'}).waitFor();}
   await swipe(true);await cat.locator('.pelak-card-count').filter({hasText:'۲ از ۳'}).waitFor();
   await swipe(false);await cat.locator('.pelak-card-count').filter({hasText:'۱ از ۳'}).waitFor();
  }
  await media.press('ArrowRight');await cat.locator('.pelak-card-count').filter({hasText:'۳ از ۳'}).waitFor();await media.press('ArrowLeft');await cat.locator('.pelak-card-count').filter({hasText:'۱ از ۳'}).waitFor();await touchSwipe(media,true);await cat.locator('.pelak-card-count').filter({hasText:'۲ از ۳'}).waitFor();await touchSwipe(media,false);await cat.locator('.pelak-card-count').filter({hasText:'۱ از ۳'}).waitFor();
  if(process.env.PELAK_PREVIEW_DIR)await p.screenshot({path:process.env.PELAK_PREVIEW_DIR+'/post5-cards-'+engine+'-'+width+(pwa?'-pwa':'')+'.png'});
  await media.press('ArrowLeft');await cat.locator('.pelak-card-count').filter({hasText:'۲ از ۳'}).waitFor();gateOriginal={path:art.photo_paths[0],wait:new Promise(r=>releaseOriginal=r)};const artT=Date.now(),artPreviousGets=mediaRequests.filter(x=>x.includes(gateOriginal.path)&&x.includes('/render/')).length;
  await cat.getByRole('button',{name:/مشاهده آگهی کامل/}).click();const cd=p.locator('dialog.pelak-category-dialog');await cd.waitFor();const categoryTextMs=Date.now()-artT;await cd.locator('.pelak-category-instant-cover').waitFor({state:'visible',timeout:3000});const categoryPreviewMs=Date.now()-artT;assert.equal(await cd.locator('img[data-pelak-frame="0"]').count(),0);assert.equal(mediaRequests.filter(x=>x.includes(gateOriginal.path)&&x.includes('/render/')).length,artPreviousGets);await new Promise(r=>setTimeout(r,350));releaseOriginal();await cd.locator('img[data-pelak-frame="0"]').waitFor();const categoryOriginalMs=Date.now()-artT;assert.equal(await cd.locator('.pelak-category-instant-cover').count(),0);gateOriginal=null;await cd.locator('.pelak-category-contact summary').click();assert.equal(await cd.locator('a[href^="tel:"]').getAttribute('href'),'tel:'+art.contact_phone);assert.equal(await cd.locator('a[href^="sms:"]').getAttribute('href'),'sms:'+art.contact_phone);
  if(!earlyMode&&engine==='chromium')await fullscreenCheck(cd,'.pelak-category-card-media','category',3);
  await socialParity(cat,cd);await cd.locator('.pelak-detail-socialbar [data-action=comments]').click();await comments.getByText('نظر نمونه دسته خدمات',{exact:true}).waitFor();await comments.locator('.ps-close').click();
  await cd.locator('.pelak-detail-socialbar .pelak-category-share:not(.pelak-category-bookmark-shared)').click();assert.equal(await p.evaluate(()=>qaShared.at(-1)?.url),'https://pelakauto.ir/market/ad/'+art.id+'/#share');
  await cd.locator('.pelak-category-detail-close').click();
  await p.locator('#pelakRealCategoryTabs [data-category=services]').click();if(await p.locator('[data-market-subgroup=goods]').count()){if(!(await p.locator('[data-market-subgroup=goods]').isVisible())){await p.locator('#pelakCompactFilterToggle').click();const filter=p.locator('#pelakDedicatedFilterDialog');await filter.locator('.pelak-dedicated-group').filter({has:p.locator('[data-market-subgroup=goods]')}).locator('select').selectOption({label:'فروش کالا و محصولات'});await filter.getByRole('button',{name:'نمایش آگهی‌ها'}).click();}else await p.locator('[data-market-subgroup=goods]').click();}const single=p.locator('#pelakRealCategoryHost .pelak-category-card--listing').first();await single.waitFor();
  const s=await geometry(single,'.pelak-category-card-media');assert.equal(s.overflow,false);if(width<760){assert.equal(Math.round(s.mediaWidth),Math.round(b.mediaWidth));assert.equal(Math.round(s.mediaHeight),Math.round(b.mediaHeight));}
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  await p.locator('#pelakRealCategoryTabs [data-category=auto]').click();await p.locator('#pelakCompactFilterToggle').click();await p.locator('[data-pelak-vehicle-type]').selectOption('auto');await p.locator('#pelakDedicatedFilterDialog').waitFor({state:'detached'});const searchRequest=p.waitForRequest(r=>r.url().includes('/pelak_search_public_v1'),{timeout:10000});await p.locator('#pelakQuickQuery').fill('خودرو آزمایشی');await p.locator('#pelakQuickSubmit').click();await searchRequest;const searched=p.locator('#carsGrid .car-card').first();await searched.waitFor();await searched.locator('.car-photo img:not([hidden])').waitFor();assert.equal(await searched.locator('.pelak-shared-card-footer').count(),1);assert.equal(await searched.locator('.car-photo img:not([hidden])').evaluate(e=>getComputedStyle(e).objectFit),'cover');
  {await waitStorageQuiet();await p.goto(origin+'/all/',{waitUntil:'domcontentloaded'});const standalone=p.locator('.pelak-category-card--auto').first();await standalone.waitFor({state:'visible'});await standalone.scrollIntoViewIfNeeded();assert.equal(await standalone.locator('h3 a').getAttribute('href'),'https://pelakauto.ir/ads/'+cars[0].id+'/');const bar=standalone.locator('.ps-bar');await bar.waitFor({state:'visible'});assert.equal(await bar.getByRole('button',{name:'پسندیدن',exact:true}).isEnabled(),true);assert.equal(await bar.getByRole('button',{name:'دیدگاه‌ها',exact:true}).isEnabled(),true);const favorite=standalone.locator('.pelak-category-bookmark-shared');await favorite.waitFor({state:'visible'});const before=await favorite.getAttribute('aria-pressed');await favorite.click();await favorite.waitFor({state:'visible'});await p.waitForFunction(({id,before})=>{const el=document.querySelector('.pelak-category-card--auto .pelak-category-bookmark-shared');return el?.getAttribute('aria-pressed')!==before;},{id:cars[0].id,before});await favorite.click();await p.waitForFunction(before=>document.querySelector('.pelak-category-card--auto .pelak-category-bookmark-shared')?.getAttribute('aria-pressed')===before,before);if(process.env.PELAK_PREVIEW_DIR)await p.screenshot({path:process.env.PELAK_PREVIEW_DIR+'/standalone-cards-'+engine+'-'+width+'.png'});assert.equal(await p.locator('.tabs a[aria-label="وسایل نقلیه"]').getAttribute('href'),'/?pelakCategory=vehicles');assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);}
  console.log(JSON.stringify({engine,width,pwa,car:a,allCategory:b,allCar:v,category:s,gallery:true,consent:true,favorite:true,share:true,standaloneCarSocial:true,standaloneFavorite:true,footer:{vehicleFooter,categoryFooter},searchCard:true,detailTimings:{vehicleTextMs,vehiclePreviewMs,vehicleOriginalMs,categoryTextMs,categoryPreviewMs,categoryOriginalMs},errors:0}));
  await ctx.close();
 }
}finally{await browser.close();server.close();}
