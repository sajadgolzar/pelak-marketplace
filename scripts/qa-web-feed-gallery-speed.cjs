const {chromium,firefox,webkit,devices}= require(process.env.PELAK_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const now=()=>Date.now(), wait=ms=>new Promise(r=>setTimeout(r,ms));
const dir=process.cwd(), baseline=process.env.PELAK_BASELINE_HTML;const row={id:'11111111-2222-4333-8444-555555555555',listing_status:'published',title:'PELAK synthetic',make:'BMW',model:'320',image_paths:['fixture/one.jpg','fixture/two.jpg','fixture/three.jpg'],expires_at:null,created_at:'2026-12-10T00:00:00Z'};
const profiles=[
 ['Chromium mobile',chromium,devices['Pixel 7']],
 ['Firefox mobile viewport',firefox,{viewport:{width:360,height:800},hasTouch:true}],
 ['WebKit iPhone profile',webkit,devices['iPhone 13']],
 ['WebKit iPhone standalone mode',webkit,devices['iPhone 13'],true],
 ['Chromium Samsung UA (not Samsung Internet)',chromium,{...devices['Galaxy S9+'],userAgent:'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36'}],
];
const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="navy"/></svg>';
async function fixture(browser,options,label,after,standalone){
 const context=await browser.newContext({...options,serviceWorkers:'block'}), page=await context.newPage();
 const teststart=now();const sign=[],img=[];let entered;
 if(standalone)await context.addInitScript(()=>{Object.defineProperty(navigator,'standalone',{value:true});});
 await context.addInitScript(()=>{window.addEventListener('pelak:public-loaded',()=>window.__feedReady=performance.now());});
 const host='http://127.0.0.1:8766';
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url()),path=u.pathname;
  try{
   if(u.origin===host&&path==='/'){return r.fulfill({path:after?dir+'/index.html':baseline,contentType:'text/html; charset=utf-8'});}
   if(path==='/api/public-feed'){await wait(1400);return r.fulfill({json:{v:1,snapshot:'2026-12-12T12:00:00Z',rows:[row],hasMore:false}});}
   if(u.origin===host&&path.startsWith('/qa-photo/')){
    const name=path.split('/').pop(); img.push({name,at:now()-teststart}); await wait(name==='one.jpg'?620:220);return r.fulfill({body:svg,contentType:'image/svg+xml',headers:{'cache-control':'max-age=120'}});
   }
   if(u.origin===host)return r.continue();
   if(u.hostname.endsWith('supabase.co')){
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
    if(path==='/rest/v1/listings'){await wait(1150);return r.fulfill({json:[row],headers:cors});}
    if(path.includes('/object/sign/car-images/')){
     const name=path.split('/').at(-1); const transform=Boolean(r.request().postDataJSON()?.transform);
     sign.push({name,transform,at:now()-teststart});await wait(350);
     return r.fulfill({json:{signedURL:'/object/sign/car-images/fixture/'+name+(transform?'?qa=preview':'')},headers:cors, status:200});
    }
    if(path.includes('/object/sign/')||path.includes('/render/image/sign/')){const name=path.split('/').pop();img.push({name,original:path.includes('/object/'),at:now()-teststart});await wait(name==='one.jpg'?620:220);return r.fulfill({body:svg,contentType:'image/svg+xml',headers:{...cors,'cache-control':'max-age=120'}});}
    return r.fulfill({json:[],headers:cors});
   }
   return r.abort();
  }catch(e){if(!String(e).includes('closed'))throw e;}
 });
 // A same-origin synthetic "signed" URL prevents an off-device image request.
 await page.route('**/storage/v1/object/sign/car-images/fixture/*',async r=>{
  if(r.request().method()!=='GET')return r.fallback();
  const name=new URL(r.request().url()).pathname.split('/').at(-1);
  img.push({name,original:true,at:now()-teststart});await wait(name==='one.jpg'?620:220);
  try{await r.fulfill({body:svg,contentType:'image/svg+xml',headers:{...cors,'cache-control':'max-age=120'}});}catch{}
 });
 await page.goto(host+'/?pelakCategory=auto',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__feedReady&&document.querySelector('#carsGrid .car-card'),null,{timeout:15000});
 const feed=Math.round(await page.evaluate(()=>window.__feedReady));
 await page.locator('#carsGrid .car-card').first().scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>{const e=document.querySelector('#carsGrid .car-photo img');return e?.complete&&e.naturalWidth;});
 entered=now();
 await page.locator('#carsGrid .pelak-card-open').evaluate(button=>button.click());
 const instantCover=await page.locator('.pelak-detail-instant-cover').count();
 assert.equal(instantCover,after?1:0,'reuses the already painted cover while original downloads');
 const first='.pelak-detail-photo > img:not(.pelak-detail-instant-cover)';
 await page.waitForFunction(sel=>{const e=document.querySelector(sel);return e?.complete&&e.naturalWidth&&e.src.includes('one.jpg');},first);
 const hero=now()-entered;
 assert.equal(await page.locator('.pelak-detail-instant-cover').count(),0,'original replaces cover');
 if(await page.locator('.pelak-detail-photo button[aria-label="عکس بعدی"]').count())await page.locator('.pelak-detail-photo button[aria-label="عکس بعدی"]').click();else await page.locator('.pelak-detail-photo').press('ArrowLeft');
 const tapped=now();
 await page.waitForFunction(sel=>{const e=document.querySelector(sel);return e?.complete&&e.naturalWidth&&e.src.includes('two.jpg');},first);
 const next=now()-tapped;
 assert.equal(await page.locator('.pelak-public-photo-retry').isVisible(),false);
 const ns=sign.find(x=>x.name==='two.jpg'), origFirst=img.find(x=>x.name==='one.jpg');
 assert.ok(ns&&origFirst,JSON.stringify({sign,img}));
 if(after)assert.ok(ns.at < tapped-teststart,'the next URL is signed before the second photo is selected');
 console.log(JSON.stringify({label,after,feed,hero,next,instantCover,nextSignRelativeToFirstImage:ns.at-origFirst.at,sign, img}));
 await context.close();
}
(async()=>{for(const [label,engine,options,standalone] of profiles){
 if(process.env.PELAK_ENGINE && engine.name()!==process.env.PELAK_ENGINE)continue;
 let browser;try{
 browser=await engine.launch({headless:true,timeout:15000,...(process.env.PELAK_WEBKIT_WRAPPER&&engine.name()==='webkit'?{executablePath:process.env.PELAK_WEBKIT_WRAPPER}:{})});
 if(baseline)await fixture(browser,options,label,false,standalone);await fixture(browser,options,label,true,standalone);
 }catch(e){console.error(label,e.message);process.exitCode=1;}finally{await browser?.close();}
}})();
