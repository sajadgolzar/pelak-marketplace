import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium';const browserType=PW[engine];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAMCAIAAADkharWAAAAF0lEQVR4nGNUSHNjIAUwkaR6VMMI0gAA8L0A5AYtFqgAAAAASUVORK5CYII=','base64');
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/'){
  res.setHeader('content-type','text/html;charset=utf-8');return res.end(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><link rel=stylesheet href=/pelak-location.css><button id=open>باز کردن</button><main></main><script type=module>
 import {mountGeographyMap} from '/pelak-geography-map.mjs?v=7';
 window.changes=[];window.locationFilter={province:'گیلان',city:'رشت',neighborhood:''};
 document.querySelector('#open').onclick=async()=>{window.mapController=await mountGeographyMap(document.querySelector('main'),{read:()=>window.locationFilter,registration:new URLSearchParams(location.search).has('registration'),onChoose:v=>{window.locationFilter=v;window.changes.push(v)}});};
 </script>`);
 }
 try{assert.match(u.pathname,/^\/pelak-[-a-z0-9.]+$/);const p=path.join(process.cwd(),u.pathname);res.setHeader('content-type',p.endsWith('.mjs')?'application/javascript':p.endsWith('.css')?'text/css':'application/json');return res.end(await readFile(p));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await browserType.launch(engine==='chromium'?{executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']}:{headless:true});

try {
 for(const [width,registration] of [[320,false],[390,false],[1280,false],[390,true]]){
  const context=await browser.newContext({hasTouch:width<500,isMobile:engine!=='firefox'&&width<500,viewport:{width,height:820},geolocation:{latitude:37.281234,longitude:49.581234,accuracy:15},permissions:['geolocation']});
  const page=await context.newPage();let requests=0;
  await page.route('https://tile.openstreetmap.org/**',r=>{requests++;return r.fulfill({status:200,contentType:'image/png',headers:{'Cache-Control':'public,max-age=604800'},body:png});});
  await page.goto('http://127.0.0.1:'+server.address().port+(registration?'/?registration':''));assert.equal(requests,0);
  await page.locator('#open').click();await page.locator('.leaflet-tile-loaded').first().waitFor();
  const map=page.locator('.pelak-street-map'),b=await map.boundingBox();assert(b&&requests>0);
  assert(await page.getByText('© OpenStreetMap contributors',{exact:true}).isVisible());
  assert.equal(await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).count(),0);
  await page.getByRole('button',{name:'موقعیت من',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.leaflet-tile-loaded')].some(i=>/\/(18)\//.test(i.src)));
  assert(await page.locator('.pelak-street-center-pin').isVisible());const confirm=page.getByRole('button',{name:'تأیید موقعیت',exact:true});if(registration)assert.equal(await confirm.count(),0);else await confirm.waitFor();assert.equal(await page.evaluate(()=>window.changes.length),0);
  const x=b.x+b.width*.5,y=b.y+b.height*.5;
  if(width<500&&engine==='chromium'){
   const cdp=await context.newCDPSession(page);const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   await send('touchStart',[{x,y,id:1}]);await send('touchMove',[{x:x+35,y:y+25,id:1}]);await send('touchEnd',[]);
   await send('touchStart',[{x:x-25,y,id:1},{x:x+25,y,id:2}]);await send('touchMove',[{x:x-70,y,id:1},{x:x+70,y,id:2}]);await send('touchEnd',[]);
  }else{
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+55,y+20,{steps:5});await page.mouse.up();
   await page.locator('.leaflet-control-zoom-in').click();
  }
  await page.waitForFunction(()=>[...document.querySelectorAll('.leaflet-tile-loaded')].some(i=>/\/19\//.test(i.src)));
  assert.equal(await page.evaluate(()=>window.changes.length),0);
  if(registration){assert.equal(await confirm.count(),0);assert.equal(await page.evaluate(()=>window.locationFilter.searchPoint),undefined);assert(await page.getByText('نقشه خیابانی فقط برای مشاهده است؛ فعلاً تنها استان و شهر یا محله ثبت می‌شوند.',{exact:true}).isVisible());}else{await confirm.click();const scope=await page.evaluate(()=>window.locationFilter);assert.equal(scope.radiusKm,5);assert(scope.searchPoint.latitude>36&&scope.searchPoint.longitude>48);assert.equal(await page.evaluate(()=>window.changes.length),1);}
  await page.locator('details > summary').click();await page.locator('svg.pelak-geo-map').waitFor();
  assert.equal(await page.evaluate(()=>Object.hasOwn(window.locationFilter,'latitude')),false);
  assert.equal(await page.evaluate(()=>Object.hasOwn(window.locationFilter,'longitude')),false);
  await context.close();console.log(width+'px '+(registration?'legacy registration preview':'home confirmed exact search')+', GPS, pan/pinch or zoom, no publication PASS');
 }
 const page=await browser.newPage({viewport:{width:390,height:820}});await page.route('https://tile.openstreetmap.org/**',r=>r.abort());
 await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#open').click();
 await page.getByText('نقشه خیابانی دریافت نشد؛ انتخاب شهر و محله همچنان فعال است.',{exact:true}).waitFor({timeout:15000});
 await page.locator('svg.pelak-geo-map').waitFor();assert.equal(await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).count(),0);
 assert.equal(await page.evaluate(()=>window.changes.length),0);console.log('Blocked street tiles retain approximate city/area fallback, no pin publication PASS');
 // Delayed tiles must never flash schematic geometry. Explicit fallback
 // remains usable during loading; it stays open if the user requested it.
 const slow=await browser.newPage({viewport:{width:390,height:820}});let loadTiles=false,requests=0;
 await slow.route('https://tile.openstreetmap.org/**',async r=>{requests++;while(!loadTiles)await new Promise(r=>setTimeout(r,25));return r.fulfill({status:200,contentType:'image/png',body:png}).catch(()=>{});});
 await slow.goto('http://127.0.0.1:'+server.address().port);
 await slow.locator('#open').click();await slow.waitForFunction(()=>window.mapController&&document.querySelector('.pelak-street-map'));
 assert.equal(await slow.locator('details').evaluate(d=>d.open),false);
 assert.equal(await slow.locator('svg.pelak-geo-map').count(),0);
 await slow.getByText('در حال دریافت نقشه خیابانی…',{exact:true}).waitFor();await slow.waitForTimeout(600);
 assert.equal(await slow.locator('svg.pelak-geo-map').count(),0);
 await slow.locator('details > summary').click();await slow.locator('svg.pelak-geo-map').waitFor();
 loadTiles=true;await slow.locator('.leaflet-tile-loaded').first().waitFor();
 assert(await slow.locator('svg.pelak-geo-map').isVisible());
 await slow.locator('details > summary').click();assert.equal(await slow.locator('details').evaluate(d=>d.open),false);
 const before=requests;await slow.evaluate(()=>{window.locationFilter={province:'گیلان',city:'فومن',neighborhood:''};window.mapController.refresh();});
 await slow.waitForFunction(()=>document.querySelector('.leaflet-tile-loaded'));
 assert.equal(await slow.locator('details').evaluate(d=>d.open),false);assert.equal(await slow.locator('svg.pelak-geo-map').isVisible(),false);
 await slow.waitForTimeout(200);assert(requests>before);await slow.close();
 console.log('Delayed tiles: zero schematic flash; explicit expansion persists; city refresh preserves closed fallback PASS');
 let failTiles=true;const retryPage=await browser.newPage({viewport:{width:320,height:820}});
 await retryPage.route('https://tile.openstreetmap.org/**',r=>failTiles?r.abort():r.fulfill({status:200,contentType:'image/png',body:png}));
 await retryPage.goto('http://127.0.0.1:'+server.address().port);await retryPage.locator('#open').click();
 await retryPage.locator('svg.pelak-geo-map').waitFor({timeout:15000});
 failTiles=false;await retryPage.getByRole('button',{name:'تلاش دوباره برای نقشه خیابانی'}).click();
 assert.equal(await retryPage.locator('details').evaluate(d=>d.open),false);
 await retryPage.locator('.leaflet-tile-loaded').first().waitFor();assert.equal(await retryPage.locator('svg.pelak-geo-map').isVisible(),false);
 await retryPage.close();console.log('Failed tiles auto-open approximate fallback; retry closes auto fallback and restores street PASS');
}finally{await browser.close();await new Promise(r=>server.close(r));}
