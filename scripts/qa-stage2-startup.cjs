/* Stage 2 A/B in real browser engines against isolated, deterministic synthetic network.
   Never interacts with production or actual users. */
const {chromium,firefox,webkit,devices}=require(process.env.PELAK_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const zlib=require('node:zlib');
const root=process.cwd(),baseline=process.env.PELAK_BASELINE_HTML;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const repeat=Math.max(1,Math.min(3,Number(process.env.PELAK_SPEED_REPEAT)||1));const variants=baseline?Array.from({length:repeat},(_,i)=>i%2?['candidate','base']:['base','candidate']).flat():['candidate'];
const withImages=process.env.PELAK_SPEED_WITH_IMAGES==='1';
const jpg=withImages?fs.readFileSync(path.join(root,'tests/fixtures/pelak-synthetic-startup.jpg')):null;
const data=Array.from({length:10},(_,i)=>({id:'c1111111-2222-4333-8444-55555555555'+i,listing_status:'published',expires_at:null,created_at:'2026-12-10T00:00:00Z',image_paths:withImages?['fixture/'+i+'/one.jpg','fixture/'+i+'/two.jpg']:[],...(withImages?{published_at:'2026-12-10T00:00:00Z'}:{}),title:'آگهی نمونه '+i,make:'BMW',model:'320',year:2022,price:200000000,currency:'IRR',city:'رشت',country:'ایران'}));
const roleRpc='pelak_my_admin_role';
const profiles=[['chromium-mobile',chromium,devices['Pixel 7']],['chromium-desktop',chromium,{viewport:{width:1365,height:900}}],['firefox-mobile',firefox,{viewport:{width:390,height:844},hasTouch:true}],['webkit-mobile-pwa',webkit,devices['iPhone 13'],true],['webkit-mobile-browser',webkit,devices['iPhone 13']]];
async function run(){
 const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1'); const name=u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1)); const disk=path.join(root,name);
  if(!disk.startsWith(root+'/')||!fs.existsSync(disk)||!fs.statSync(disk).isFile()){res.writeHead(404);res.end();return}
  const ext=path.extname(name), type={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}[ext]||'application/octet-stream';
  const old=process.env.PELAK_BASELINE_DIR&&path.join(process.env.PELAK_BASELINE_DIR,name);const file=fs.readFileSync(variant==='base'?(name==='index.html'?baseline:old&&fs.existsSync(old)?old:disk):disk);
  const bytes=/^text\/|javascript|json/.test(type)?zlib.gzipSync(file):file;
  // Same deterministic weak-link delay for each resource; gzip matches public deployment.
  await wait(name==='index.html'?180:120);
  res.writeHead(200,{'content-type':type,'cache-control':'no-store',...((bytes!==file)?{'content-encoding':'gzip'}:{})});
  for(let i=0;i<bytes.length;i+=32000){res.write(bytes.subarray(i,i+32000));if(bytes.length>32000)await wait(60);}
  res.end();
 });
 let variant='base';const extraDelay=name=>variant==='candidate'?Math.max(0,Number(process.env[name])||0):0; await new Promise(r=>server.listen(0,'127.0.0.1',r));const host='http://127.0.0.1:'+server.address().port;
 const results=[];
 try{
 for(const [label,engine,options,standalone] of profiles){
  if(process.env.PELAK_ENGINE&&engine.name()!==process.env.PELAK_ENGINE)continue;
  const browser=await engine.launch({headless:true,...(engine.name()==='chromium'&&process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH,args:['--no-sandbox']}:{})});
  try{for(variant of variants){
   if(label==='webkit-mobile-browser'&&variant==='base')continue; // verify actual Safari browser footer on candidate
   const context=await browser.newContext({...options,serviceWorkers:'block'}),page=await context.newPage(), requests=[], errors=[],listingOffsets=[];
   page.on('pageerror',e=>errors.push(String(e.message)));
   await page.addInitScript(standalone=>{
    if(standalone)Object.defineProperty(navigator,'standalone',{value:true});
    window.qa={lcp:0,lcpKind:'none',lcpCandidates:[],cls:0,feed:0,firstCardFrame:0,firstImageFrame:0,legacyFrames:0,frames:0};
    let cardSeen=false,imageSeen=false;const visible=e=>{if(!e||!e.getClientRects().length)return false;const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&b.bottom>0&&b.top<innerHeight&&b.right>0&&b.left<innerWidth;};
    const sample=()=>{qa.frames++;const footer=document.querySelector("footer.foot > .wrap");const cards=[...document.querySelectorAll("#carsGrid .car-card")];if(cardSeen&&!qa.firstCardFrame)qa.firstCardFrame=performance.now();if(imageSeen&&!qa.firstImageFrame)qa.firstImageFrame=performance.now();if(!cardSeen)cardSeen=visible(cards[0]);if(!imageSeen){const im=cards[0]?.querySelector(".car-photo img");imageSeen=!!(im?.complete&&im.naturalWidth&&!im.hidden&&visible(im));}if((footer&&footer.getClientRects().length&&!footer.classList.contains("pv-footer-compact"))||cards.some(c=>c.getClientRects().length&&(!c.classList.contains("pelak-compact-public-card")||!c.querySelector(".pelak-card-bottom")||!c.querySelector(".pelak-feed-social"))))qa.legacyFrames++;requestAnimationFrame(sample);};requestAnimationFrame(sample);window.addEventListener('pelak:public-loaded',()=>window.qa.feed=performance.now());
    try{new PerformanceObserver(l=>l.getEntries().forEach(e=>{qa.lcp=e.startTime;const node=e.element;const kind=node?.matches('img[src*=pelak-wordmark-original]')?'logo':node?.closest('#carsGrid .car-photo')&&node?.tagName==='IMG'?'listing-image':node?.closest('#carsGrid .car-card')?'listing-text':'other';qa.lcpKind=kind;qa.lcpCandidates.push({kind,time:e.startTime,size:e.size});})).observe({type:'largest-contentful-paint',buffered:true})}catch{}
    try{new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput)qa.cls+=e.value})).observe({type:'layout-shift',buffered:true})}catch{}
   },!!standalone);
   const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
   await page.route('**/*',async r=>{
    const u=new URL(r.request().url()),p=u.pathname;
    try{
     if(p==='/api/public-feed'){requests.push('edge');await wait(850+extraDelay('PELAK_SPEED_DELAY_FEED'));return r.fulfill({json:{v:1,snapshot:'2026-12-23T00:00:00Z',rows:data.slice(0,9),hasMore:true}});}
     if(u.origin===host)return r.continue();
     if(!u.hostname.endsWith('supabase.co'))return r.abort();
     if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
     requests.push(p.split('/').pop());
     if(withImages&&p.includes('/object/sign/car-images/')&&r.request().method()==='POST'){await wait(250);return r.fulfill({json:{signedURL:'/render/image/sign/car-images/'+p.split('/car-images/')[1]+'?token=synthetic'},headers:cors});}
     if(withImages&&p.includes('/render/image/sign/car-images/')){await wait(500+extraDelay('PELAK_SPEED_DELAY_IMAGE'));return r.fulfill({body:jpg,contentType:'image/jpeg',headers:cors});}
     await wait(250+(p==='/rest/v1/listings'?extraDelay('PELAK_SPEED_DELAY_FEED'):0));
     let json=[];
     if(p==='/rest/v1/listings'){
      // PostgREST range() supplies query offset/limit. Returning every row for
      // each offset falsely keeps the compact desktop's visible pager active.
      const range=r.request().headers().range?.match(/^(\d+)-(\d+)$/);
      const offset=Number(u.searchParams.get('offset')??range?.[1]??0),limit=Number(u.searchParams.get('limit')??(range?Number(range[2])-offset+1:data.length));
      assert.ok(Number.isInteger(offset)&&offset>=0&&Number.isInteger(limit)&&limit>0);listingOffsets.push(offset);json=data.slice(offset,offset+limit);
     }
     else if(p.endsWith('/'+roleRpc))json=null;
     else if(p.endsWith('/pelak_property_market_ready_v1')||p.endsWith('/pelak_category_safety_ready_v1'))json=true;
     return r.fulfill({json,headers:cors});
    }catch(e){if(!/closed|disposed/i.test(String(e)))throw e;}
   });
   await page.goto(host+'/?pelakCategory=auto',{waitUntil:'domcontentloaded',timeout:45000});
   await page.waitForFunction(()=>window.qa?.feed>0&&document.querySelector('#carsGrid .car-card'),null,{timeout:25000});
   await page.waitForTimeout(3000);
   if(withImages)await page.waitForFunction(()=>window.qa.firstImageFrame>0,null,{timeout:10000});
   const stats=await page.evaluate(()=>({dcl:performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null,...qa,cards:document.querySelectorAll('#carsGrid .car-card').length,distinctCards:new Set([...document.querySelectorAll('#carsGrid .car-card')].map(c=>c.dataset.listingId)).size,header:!!document.querySelector('header.nav'),tabs:document.querySelectorAll('#pelakRealCategoryTabs button').length,overflow:document.documentElement.scrollWidth>innerWidth}));
   assert.ok(stats.cards>=9,'feed cards rendered');if(withImages){assert.ok(stats.firstCardFrame>0&&stats.firstImageFrame>0,'first card and decoded image reached visible frames');assert.ok(stats.cards<=data.length&&stats.distinctCards===stats.cards,'no repeated fixture listings');assert.ok(listingOffsets.filter(n=>n>0).length<=1,'the remaining page is loaded at most once '+JSON.stringify(listingOffsets));}assert.ok(stats.header);assert.ok(variant==='candidate'?stats.tabs===6:stats.tabs>=6,'category controls ready');assert.equal(stats.overflow,false,'no horizontal overflow');if(variant==='candidate')assert.deepEqual(errors,[],'no uncaught page errors');
   // Only the guest role probes should disappear; analytics remains mounted.
   const roleRequests=requests.filter(x=>x===roleRpc).length;
   if(variant==='candidate'&&process.env.PELAK_EXPECT_GUEST_ROLE_ZERO)assert.equal(roleRequests,0,'guest admin role calls');
   if(variant==='candidate'&&process.env.PELAK_EXPECT_UNFILTERED_STARTUP==='1')assert.equal(requests.filter(x=>x==='pelak_search_public_v1').length,0,'unfiltered homepage must not start a search RPC');
   if(variant==='candidate'){assert.ok(stats.frames>10,'sampled actual rendering frames');assert.equal(stats.legacyFrames,0,'old footer and card layout must never be rendered');}
   if(await page.locator('#pelakMenuTrigger').isVisible()){await page.locator('#pelakMenuTrigger').click();assert.equal(await page.locator('#pelakDrawer').getAttribute('aria-hidden'),'false');await page.keyboard.press('Escape');assert.equal(await page.locator('#pelakDrawer').getAttribute('aria-hidden'),'true');}const metrics={label,variant,...stats,roleRequests,requests:requests.length,listingOffsets,...(process.env.PELAK_EXPECT_UNFILTERED_STARTUP==='1'?{searchRequests:requests.filter(x=>x==='pelak_search_public_v1').length}:{}),errors};results.push(metrics);console.log(JSON.stringify(metrics));
   // Switching to Payments must not leave the old listing placeholder or the
   // escaped floating close button between the service panel and the footer.
   // Run after startup metrics, so this interaction cannot distort the A/B.
   if(variant==='candidate'){
    await page.locator('#pelakRealCategoryTabs [data-category=payments]').click();
    const services=page.locator('#pelakPaymentServices');await services.waitFor({state:'visible'});
    assert.equal(await services.getAttribute('open'),'');
    assert.equal(await services.locator(':scope > .pelak-close').count(),0);
    assert.deepEqual(await services.locator('a').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href'))),['https://ghabzino.com/trafficfines','https://ghabzino.com/bills','https://ghabzino.com/topup']);
    const layout=await page.evaluate(()=>{const f=document.querySelector('footer.foot').getBoundingClientRect(),d=document.querySelector('#pelakPaymentServices').getBoundingClientRect();return {left:f.left,width:f.width,viewport:innerWidth,gap:f.top-d.bottom,overflow:document.documentElement.scrollWidth>innerWidth};});
    if(standalone){
     // The existing installed web-app intentionally omits the website footer.
     // Preserve that behavior; validate full width in actual Safari browser mode.
     assert.equal(await page.locator('footer.foot').isVisible(),false,'installed PWA footer stays hidden');
    }else{
     assert.ok(Math.abs(layout.left)<=2&&Math.abs(layout.width-layout.viewport)<=2,'payment footer has full width '+JSON.stringify(layout));
     assert.ok(layout.gap>=0&&layout.gap<=90,'no obsolete listing gap '+JSON.stringify(layout));
    }
    assert.equal(layout.overflow,false);
    await services.locator('summary').click();assert.equal(await services.getAttribute('open'),null);
    await services.locator('summary').click();assert.equal(await services.getAttribute('open'),'');
    await page.locator('#pelakRealCategoryTabs [data-category=auto]').click();await page.locator('#pelakCompactFilterToggle').click();await page.locator('[data-pelak-vehicle-type]').selectOption('auto');
    await page.locator('#carsGrid .car-card').first().waitFor({state:'visible'});
    console.log('PAYMENT_FOOTER '+JSON.stringify({paymentFooter:label,...layout}));
   }
   await context.close();
  }}finally{await browser.close()}
 }
 }finally{server.close()}
 return results;
}
run().catch(e=>{console.error(e);process.exit(1)});
