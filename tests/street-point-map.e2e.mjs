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
 import {mountGeographyMap} from '/pelak-geography-map.mjs?v=4';
 window.points=[];document.querySelector('#open').onclick=()=>mountGeographyMap(document.querySelector('main'),{read:()=>({province:'گیلان',city:'رشت'}),registration:true,pointOnly:!new URLSearchParams(location.search).has('display'),displayPoint:new URLSearchParams(location.search).has('display'),initialPoint:new URLSearchParams(location.search).has('display')?{latitude:37.28,longitude:49.58}:null,pointSelection:p=>window.points.push(p),onChoose:()=>{}});
 </script>`);
 }
 try{assert.match(u.pathname,/^\/pelak-[-a-z0-9.]+$/);const p=path.join(process.cwd(),u.pathname);res.setHeader('content-type',p.endsWith('.mjs')?'application/javascript':p.endsWith('.css')?'text/css':'application/json');return res.end(await readFile(p));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
try {
 for(const width of [320,390,1280]){
  const context=await browser.newContext({hasTouch:width<500,isMobile:width<500,viewport:{width,height:820}});
  const page=await context.newPage();let requests=0;
  await page.route('https://tile.openstreetmap.org/**',r=>{requests++;return r.fulfill({status:200,contentType:'image/png',headers:{'Cache-Control':'public,max-age=604800'},body:png});});
  await page.goto('http://127.0.0.1:'+server.address().port);assert.equal(requests,0);
  await page.locator('#open').click();await page.locator('.leaflet-tile-loaded').first().waitFor();
  const map=page.locator('.pelak-street-map'),b=await map.boundingBox();assert(b&&requests>0);
  assert(await page.getByText('© OpenStreetMap contributors',{exact:true}).isVisible());
  const tileURL=await page.locator('.leaflet-tile-loaded').first().getAttribute('src');assert.match(tileURL,/\/14\//);
  const x=b.x+b.width*.5,y=b.y+b.height*.5;
  let cdp;
  if(width<500){
   cdp=await context.newCDPSession(page);
   const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   await send('touchStart',[{x,y,id:1}]);await send('touchMove',[{x:x+35,y:y+25,id:1}]);await send('touchEnd',[]);
   await send('touchStart',[{x:x-25,y,id:1},{x:x+25,y,id:2}]);await send('touchMove',[{x:x-70,y,id:1},{x:x+70,y,id:2}]);await send('touchEnd',[]);
  }else{
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+55,y+20,{steps:5});await page.mouse.up();
   await page.locator('.leaflet-control-zoom-in').click();
  }
  await page.waitForFunction(()=>[...document.querySelectorAll('.leaflet-tile-loaded')].some(i=>/\/(15|16|17)\//.test(i.src)));
  assert.equal(await page.evaluate(()=>window.points.length),0);
  const box=await map.boundingBox();
  await map[width<500?'tap':'click']({position:{x:box.width*.55,y:box.height*.62}});
  assert.equal(await page.evaluate(()=>window.points.length),0);
  await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).click();const points=await page.evaluate(()=>window.points);
  assert.equal(points.length,1);assert(points[0].latitude>36&&points[0].latitude<39);assert(points[0].longitude>48&&points[0].longitude<51);
  await context.close();console.log(width+'px street map pan/pinch or zoom, opt-in and chosen point PASS');
 }
 const detail=await browser.newPage({viewport:{width:390,height:820}});await detail.route('https://tile.openstreetmap.org/**',r=>r.fulfill({status:200,contentType:'image/png',body:png}));await detail.goto('http://127.0.0.1:'+server.address().port+'/?display');await detail.locator('#open').click();await detail.locator('.leaflet-tile-loaded').first().waitFor();await detail.locator('.leaflet-overlay-pane path').waitFor();assert.equal(await detail.getByRole('button',{name:'ثبت و نمایش موقعیت'}).count(),0);assert.equal(await detail.getByRole('button',{name:'موقعیت فعلی من'}).count(),0);assert.equal(await detail.evaluate(()=>window.points.length),0);console.log('Public point display is read-only, no GPS or publication controls PASS');await detail.close();
 const page=await browser.newPage({viewport:{width:390,height:820}});await page.route('https://tile.openstreetmap.org/**',r=>r.abort());
 await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#open').click();await page.locator('svg.pelak-geo-map').waitFor({timeout:15000});
 assert(await page.getByText('نقشه شماتیک است و خیابان و پلاک را نشان نمی‌دهد.').isVisible());assert.equal(await page.evaluate(()=>window.points.length),0);
 console.log('Network failure → clear local schematic fallback, no saved point PASS');await page.close();
}finally{await browser.close();server.close();}
