import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64');
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/'){
  res.setHeader('content-type','text/html;charset=utf-8');return res.end(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><link rel=stylesheet href=/pelak-location.css><button id=open>باز کردن</button><main></main><script type=module>
 import {mountGeographyMap} from '/pelak-geography-map.mjs?v=5';
 window.changes=[];window.locationFilter={province:'گیلان',city:'رشت',neighborhood:''};
 document.querySelector('#open').onclick=()=>mountGeographyMap(document.querySelector('main'),{read:()=>window.locationFilter,registration:new URLSearchParams(location.search).has('registration'),onChoose:v=>{window.locationFilter=v;window.changes.push(v)}});
 </script>`);
 }
 try{assert.match(u.pathname,/^\/pelak-[-a-z0-9.]+$/);const p=path.join(process.cwd(),u.pathname);res.setHeader('content-type',p.endsWith('.mjs')?'application/javascript':p.endsWith('.css')?'text/css':'application/json');return res.end(await readFile(p));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});

try {
 for(const width of [320,390,1280]){
  const context=await browser.newContext({hasTouch:width<500,isMobile:width<500,viewport:{width,height:820},geolocation:{latitude:37.281234,longitude:49.581234,accuracy:15},permissions:['geolocation']});
  const page=await context.newPage();let requests=0;
  await page.route('https://tile.openstreetmap.org/**',r=>{requests++;return r.fulfill({status:200,contentType:'image/png',headers:{'Cache-Control':'public,max-age=604800'},body:png});});
  await page.goto('http://127.0.0.1:'+server.address().port+(width===390?'/?registration':''));assert.equal(requests,0);
  await page.locator('#open').click();await page.locator('.leaflet-tile-loaded').first().waitFor();
  const map=page.locator('.pelak-street-map'),b=await map.boundingBox();assert(b&&requests>0);
  assert(await page.getByText('© OpenStreetMap contributors',{exact:true}).isVisible());
  assert.equal(await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).count(),0);
  await page.getByRole('button',{name:'موقعیت من',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.leaflet-tile-loaded')].some(i=>/\/(18)\//.test(i.src)));
  await page.getByText('این نقطه ذخیره یا منتشر نمی‌شود.',{exact:false}).waitFor();assert.equal(await page.evaluate(()=>window.changes.length),0);
  const x=b.x+b.width*.5,y=b.y+b.height*.5;
  if(width<500){
   const cdp=await context.newCDPSession(page);const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   await send('touchStart',[{x,y,id:1}]);await send('touchMove',[{x:x+35,y:y+25,id:1}]);await send('touchEnd',[]);
   await send('touchStart',[{x:x-25,y,id:1},{x:x+25,y,id:2}]);await send('touchMove',[{x:x-70,y,id:1},{x:x+70,y,id:2}]);await send('touchEnd',[]);
  }else{
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+55,y+20,{steps:5});await page.mouse.up();
   await page.locator('.leaflet-control-zoom-in').click();
  }
  await page.waitForFunction(()=>[...document.querySelectorAll('.leaflet-tile-loaded')].some(i=>/\/19\//.test(i.src)));
  assert.equal(await page.evaluate(()=>window.changes.length),0);
  await page.locator('details > summary').click();await page.locator('svg.pelak-geo-map').waitFor();
  assert.equal(await page.evaluate(()=>Object.hasOwn(window.locationFilter,'latitude')),false);
  assert.equal(await page.evaluate(()=>Object.hasOwn(window.locationFilter,'longitude')),false);
  await context.close();console.log(width+'px map preview, GPS, pan/pinch or zoom, approximate filters, no point persisted PASS');
 }
 const page=await browser.newPage({viewport:{width:390,height:820}});await page.route('https://tile.openstreetmap.org/**',r=>r.abort());
 await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#open').click();
 await page.getByText('نقشه خیابانی دریافت نشد؛ انتخاب شهر و محله همچنان فعال است.',{exact:true}).waitFor({timeout:15000});
 assert(await page.locator('svg.pelak-geo-map').isVisible());assert.equal(await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).count(),0);
 assert.equal(await page.evaluate(()=>window.changes.length),0);console.log('Blocked street tiles retain approximate city/area fallback, no pin publication PASS');
}finally{await browser.close();await new Promise(r=>server.close(r));}
