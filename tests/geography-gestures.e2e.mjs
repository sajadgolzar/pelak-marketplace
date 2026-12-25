import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/'){res.setHeader('content-type','text/html');return res.end(`<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/pelak-location.css"><main></main><script type=module>
 import {mountGeographyMap} from '/pelak-geography-map.mjs';
 const v={province:'گیلان',city:'رشت'};window.changes=[];
 await mountGeographyMap(document.querySelector('main'),{read:()=>v,onChoose:x=>Object.assign(v,x),pointSelection:x=>window.changes.push(x)});
 </script>`);}
 try{assert.match(url.pathname,/^\/pelak-[-a-z.]+$/);res.setHeader('content-type',url.pathname.endsWith('.mjs')?'application/javascript':url.pathname.endsWith('.css')?'text/css':'application/json');res.end(await readFile('.'+url.pathname));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
 for(const width of [320,390,1365]){
  const context=await browser.newContext({hasTouch:width<500,isMobile:width<500,viewport:{width,height:800}});
  const page=await context.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
  const map=page.locator('.pelak-geo-map');await map.waitFor();const bounds=await map.boundingBox();
  const x=bounds.x+bounds.width*.46,y=bounds.y+bounds.height*.45;
  let outline=await map.locator('path').first().getAttribute('d');
  if(width<500){
   const c=await context.newCDPSession(page);
   const send=(type,touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints});
   await send('touchStart',[{x:x-20,y,id:1},{x:x+20,y,id:2}]);
   await send('touchMove',[{x:x-48,y,id:1},{x:x+48,y,id:2}]);
   await send('touchEnd',[]);
  }else{
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+72,y+20,{steps:5});await page.mouse.up();
  }
  await page.waitForFunction(d=>document.querySelector('.pelak-geo-map path').getAttribute('d')!==d,outline);
  assert.equal(await page.locator('[data-map-point]').count(),0);
  const pos={x:bounds.width*.75,y:bounds.height*.25};
  await map[width<500?'tap':'click']({position:pos});
  await page.locator('[data-map-point]').waitFor();
  assert.equal(await page.evaluate(()=>window.changes.length),0);
  await page.getByRole('button',{name:'ثبت و نمایش موقعیت'}).click();
  const marks=await page.evaluate(()=>window.changes);
  assert.equal(marks.length,1);assert.ok(marks[0].latitude>36&&marks[0].latitude<39,JSON.stringify(marks));assert.ok(marks[0].longitude>48&&marks[0].longitude<51,JSON.stringify(marks));
  if(process.env.PELAK_MAP_PREVIEW)await page.screenshot({path:process.env.PELAK_MAP_PREVIEW+'-'+width+'.png'});
  await context.close();console.log(width+' verified');
 }
}finally{await browser?.close();server.close();}
