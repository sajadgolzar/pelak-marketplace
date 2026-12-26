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
 import {mountPublicPointPicker} from '/pelak-public-point.mjs';
 window.points=[];if(new URLSearchParams(location.search).has('picker')){mountPublicPointPicker(document.querySelector('main'),{read:()=>({province:'گیلان',city:'رشت'}),onChange:p=>window.points.push(p)});}else document.querySelector('#open').onclick=()=>mountGeographyMap(document.querySelector('main'),{read:()=>({province:'گیلان',city:'رشت'}),registration:true,pointOnly:!new URLSearchParams(location.search).has('display'),displayPoint:new URLSearchParams(location.search).has('display'),initialPoint:(new URLSearchParams(location.search).has('display')||new URLSearchParams(location.search).has('saved'))?{latitude:37.28,longitude:49.58}:null,pointSelection:p=>window.points.push(p),onChoose:()=>{}});
 </script>`);
 }
 try{assert.match(u.pathname,/^\/pelak-[-a-z0-9.]+$/);const p=path.join(process.cwd(),u.pathname);res.setHeader('content-type',p.endsWith('.mjs')?'application/javascript':p.endsWith('.css')?'text/css':'application/json');return res.end(await readFile(p));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await browserType.launch(engine==='chromium'?{executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']}:{headless:true});
try {
 for(const width of [320,390,1280]){
  const context=await browser.newContext({hasTouch:width<500,isMobile:engine!=='firefox'&&width<500,viewport:{width,height:820}});
  const page=await context.newPage();let requests=0;
  await page.route('https://tile.openstreetmap.org/**',r=>{requests++;return r.fulfill({status:200,contentType:'image/png',headers:{'Cache-Control':'public,max-age=604800'},body:png});});
  await page.goto('http://127.0.0.1:'+server.address().port);assert.equal(requests,0);
  await page.locator('#open').click();await page.locator('.leaflet-tile-loaded').first().waitFor();
  const map=page.locator('.pelak-street-map'),b=await map.boundingBox();assert(b&&requests>0);
  assert(await page.getByText('© OpenStreetMap contributors',{exact:true}).isVisible());const pin=map.locator('.pelak-street-center-pin');assert(await pin.isVisible());assert(await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).isDisabled());const pinBefore=await pin.boundingBox();
  const tileURL=await page.locator('.leaflet-tile-loaded').first().getAttribute('src');assert.match(tileURL,/\/14\//);
  const x=b.x+b.width*.5,y=b.y+b.height*.5;
  let cdp;
  if(width<500&&engine==='chromium'){
   cdp=await context.newCDPSession(page);
   const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   await send('touchStart',[{x,y,id:1}]);await send('touchMove',[{x:x+35,y:y+25,id:1}]);await send('touchEnd',[]);
   await send('touchStart',[{x:x-25,y,id:1},{x:x+25,y,id:2}]);await send('touchMove',[{x:x-70,y,id:1},{x:x+70,y,id:2}]);await send('touchEnd',[]);
  }else{
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+55,y+20,{steps:5});await page.mouse.up();
   await page.locator('.leaflet-control-zoom-in').click();
  }
  await page.waitForFunction(()=>[...document.querySelectorAll('.leaflet-tile-loaded')].some(i=>/\/(15|16|17)\//.test(i.src)));
  assert.equal(await page.evaluate(()=>window.points.length),0);const pinAfter=await pin.boundingBox();assert(Math.abs(pinBefore.x-pinAfter.x)<2&&Math.abs(pinBefore.y-pinAfter.y)<2,'pin stays fixed during pan/pinch');
  await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).click();const afterPan=await page.evaluate(()=>window.points);assert.equal(afterPan.length,1);
  const box=await map.boundingBox();
  await map[width<500?'tap':'click']({position:{x:box.width*.55,y:box.height*.62}});
  assert.equal(await page.evaluate(()=>window.points.length),1);
  await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).click();const points=await page.evaluate(()=>window.points);
  assert.equal(points.length,2);assert.notDeepEqual(points[1],points[0]);assert(points[1].latitude>36&&points[1].latitude<39);assert(points[1].longitude>48&&points[1].longitude<51);
  await context.close();console.log(width+'px street map pan/pinch or zoom, opt-in and chosen point PASS');
 }
 const detail=await browser.newPage({viewport:{width:390,height:820}});await detail.route('https://tile.openstreetmap.org/**',r=>r.fulfill({status:200,contentType:'image/png',body:png}));await detail.goto('http://127.0.0.1:'+server.address().port+'/?display');await detail.locator('#open').click();await detail.locator('.leaflet-tile-loaded').first().waitFor();await detail.locator('.leaflet-marker-pane .pelak-street-published-pin').waitFor();assert.equal(await detail.getByRole('button',{name:'ثبت و نمایش موقعیت'}).count(),0);assert.equal(await detail.getByRole('button',{name:'موقعیت من',exact:true}).count(),0);assert.equal(await detail.evaluate(()=>window.points.length),0);console.log('Public point display is read-only, no GPS or publication controls PASS');await detail.close();
 const page=await browser.newPage({viewport:{width:390,height:820}});await page.route('https://tile.openstreetmap.org/**',r=>r.abort());
 await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#open').click();await page.locator('svg.pelak-geo-map').waitFor({timeout:15000});
 assert(await page.getByText('نقشه خیابانی دریافت نشد؛ برای انتخاب دقیق بعداً دوباره تلاش کن. ثبت با استان و شهر همچنان ممکن است.').isVisible());
 const schematic=page.locator('svg.pelak-geo-map'), sb=await schematic.boundingBox();
 await schematic.click({position:{x:sb.width*.65,y:sb.height*.65}});
 assert.equal(await page.locator('[data-map-point]').count(),0);
 assert.equal(await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).count(),0);
 assert.equal(await page.getByRole('button',{name:'موقعیت من',exact:true}).count(),0);
 assert.equal(await page.evaluate(()=>window.points.length),0);
 await page.close();
 for(const mode of ['saved','display']){
  const prior=await browser.newPage({viewport:{width:390,height:820}});
  await prior.route('https://tile.openstreetmap.org/**',r=>r.abort());
  await prior.goto('http://127.0.0.1:'+server.address().port+'/?'+mode);await prior.locator('#open').click();
  const map=prior.locator('svg.pelak-geo-map');await map.waitFor();const before=await map.locator('[data-map-point]').getAttribute('cx');
  await map.click({position:{x:40,y:40}});
  assert.equal(await map.locator('[data-map-point]').count(),1);
  assert.equal(await map.locator('[data-map-point]').getAttribute('cx'),before);
  assert.equal(await prior.getByRole('button',{name:'ثبت و نمایش موقعیت'}).count(),0);
  assert.equal(await prior.evaluate(()=>window.points.length),0);await prior.close();
 }
 console.log('Blocked tiles: no new pin or save, saved pin and public read-only view preserved PASS');
 const partial=await browser.newPage({viewport:{width:390,height:820}});
 await partial.route('https://tile.openstreetmap.org/**',r=>/\/14\//.test(r.request().url())?r.fulfill({status:200,contentType:'image/png',body:png}):r.abort());
 await partial.goto('http://127.0.0.1:'+server.address().port);await partial.locator('#open').click();
 await partial.locator('.leaflet-tile-loaded').first().waitFor();
 await partial.locator('.leaflet-control-zoom-in').click();
 await partial.getByRole('button',{name:'نقشه ساده'}).waitFor();
 const partialMap=partial.locator('.pelak-street-map'), pb=await partialMap.boundingBox();
 await partialMap.click({position:{x:pb.width*.6,y:pb.height*.6}});
 assert(await partial.getByText('این بخش نقشه دریافت نشد؛ کمی صبر کن یا جای دیگری را انتخاب کن.').isVisible());
 assert(await partial.getByRole('button',{name:'ثبت و نمایش موقعیت'}).isDisabled());
 assert.equal(await partial.evaluate(()=>window.points.length),0);
 await partial.getByRole('button',{name:'نقشه ساده'}).click();await partial.locator('svg.pelak-geo-map').waitFor();
 assert.equal(await partial.locator('[data-map-point]').count(),0);
 assert.equal(await partial.getByRole('button',{name:'ثبت و نمایش موقعیت'}).count(),0);
 await partial.close();console.log('Failed tiles after zoom refuse blank-map selection and fallback publication PASS');

 // GPS through the actual public point picker, with a browser-granted simulated position.
 for(const width of [320,390,1280]){
  const context=await browser.newContext({hasTouch:width<500,isMobile:engine!=='firefox'&&width<500,viewport:{width,height:820},geolocation:{latitude:37.281234,longitude:49.581234,accuracy:15},permissions:['geolocation']});
  const page=await context.newPage();await page.route('https://tile.openstreetmap.org/**',r=>r.fulfill({status:200,contentType:'image/png',body:png}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/?picker');
  await page.getByRole('button',{name:'انتخاب موقعیت روی نقشه'}).click();await page.locator('.leaflet-tile-loaded').first().waitFor();
  const dialog=page.locator('dialog.pelak-point-dialog'),map=page.locator('.pelak-street-map');
  assert(await dialog.isVisible());assert.equal(await page.evaluate(()=>window.points.length),0);
  if(width<500){const box=await dialog.boundingBox();assert(box.width>=width-2&&box.height>=818);}
  await page.getByRole('button',{name:'موقعیت من',exact:true}).click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.leaflet-tile-loaded')].some(i=>/\/18\//.test(i.src)));
  await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).waitFor();
  assert.equal(await page.evaluate(()=>window.points.length),0);
  await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).click();
  assert.deepEqual(await page.evaluate(()=>window.points),[{public_latitude:37.28123,public_longitude:49.58123}]);
  assert.equal(await dialog.isVisible(),false);
  await page.getByRole('button',{name:'انتخاب موقعیت روی نقشه'}).click();await page.locator('.leaflet-tile-loaded').first().waitFor();
  await page.getByRole('button',{name:'موقعیت من',exact:true}).click();await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).waitFor();
  const box=await map.boundingBox();await map.click({position:{x:box.width*.63,y:box.height*.62}});
  assert.equal(await page.evaluate(()=>window.points.length),1);
  await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).click();const pts=await page.evaluate(()=>window.points);assert.equal(pts.length,2);assert.notDeepEqual(pts[1],pts[0]);
  await page.getByRole('button',{name:'انتخاب موقعیت روی نقشه'}).click();await page.locator('.leaflet-tile-loaded').first().waitFor();
  await page.getByRole('button',{name:'موقعیت من',exact:true}).click();await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).waitFor();
  await page.getByRole('button',{name:'بستن نقشه'}).click();assert.equal(await page.evaluate(()=>window.points.length),2);
  await context.close();console.log(width+'px GPS explicit consent, mobile full-screen, confirm, manual adjustment and cancel PASS');
 }
 for(const variant of ['denied','timeout','unsupported','outside','low','tilefail']){
  const page=await browser.newPage({viewport:{width:390,height:820}});
  await page.addInitScript(variant=>{
   if(variant==='unsupported'){Object.defineProperty(navigator,'geolocation',{value:undefined});return;}
   Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition:(ok,fail)=>{
    if(variant==='denied'||variant==='timeout'){fail({code:variant==='denied'?1:3});return;}
    ok({coords:{latitude:variant==='outside'?0:37.28,longitude:49.58,accuracy:variant==='low'?950:12}});
   }}});
  },variant);
  await page.route('https://tile.openstreetmap.org/**',r=>variant==='tilefail'&&!/\/14\//.test(r.request().url())?r.abort():r.fulfill({status:200,contentType:'image/png',body:png}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/?picker');await page.getByRole('button',{name:'انتخاب موقعیت روی نقشه'}).click();await page.locator('.leaflet-tile-loaded').first().waitFor();
  await page.getByRole('button',{name:'موقعیت من',exact:true}).click();
  const msg={denied:'اجازه موقعیت داده نشد',timeout:'دریافت GPS زمان زیادی برد',unsupported:'GPS در این مرورگر در دسترس نیست',outside:'موقعیت معتبر در محدوده نقشه ایران دریافت نشد',low:'روی نقشه موقعیت دقیق را دستی انتخاب کن',tilefail:'نقشه خیابانی این موقعیت دریافت نشد'}[variant];
  await page.getByText(msg,{exact:false}).waitFor({timeout:15000});
  assert(await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).isDisabled());
  assert.equal(await page.evaluate(()=>window.points.length),0);
  await page.getByRole('button',{name:'بستن نقشه'}).click();await page.close();
  console.log(variant+' GPS no auto-pin/save PASS');
 }
 const delayed=await browser.newPage({viewport:{width:390,height:820}});
 await delayed.route('https://tile.openstreetmap.org/**',async r=>{await new Promise(r=>setTimeout(r,1100));return r.fulfill({status:200,contentType:'image/png',body:png}).catch(()=>{});});
 await delayed.goto('http://127.0.0.1:'+server.address().port+'/?picker');
 await delayed.getByRole('button',{name:'انتخاب موقعیت روی نقشه'}).click();await delayed.getByText('در حال دریافت نقشه خیابانی…',{exact:true}).waitFor();
 assert.equal(await delayed.locator('svg.pelak-geo-map').count(),0);
 assert(await delayed.getByRole('button',{name:'ثبت و نمایش موقعیت'}).isDisabled());
 await delayed.locator('.leaflet-tile-loaded').first().waitFor();
 assert.equal(await delayed.locator('svg.pelak-geo-map').count(),0);assert.deepEqual(await delayed.evaluate(()=>window.points),[]);
 await delayed.getByRole('button',{name:'بستن نقشه'}).click();await delayed.close();console.log('Exact-form delayed street tiles: loading message, no schematic flash or automatic save PASS');
}finally{await browser.close();server.close();}
