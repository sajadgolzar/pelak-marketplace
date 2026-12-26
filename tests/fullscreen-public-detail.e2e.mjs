import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {marketDetail} from '../pelak-market-public.mjs';
import {detail} from '../pelak-public-ads.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const id='91234567-0000-4000-8000-0123456789ab',other='81234567-0000-4000-8000-0123456789ab',third='71234567-0000-4000-8000-0123456789ab';
const now=Date.now(),published_at=new Date(now-3600000).toISOString(),expires_at=new Date(now+7200000).toISOString(),base={id,listing_status:'published',expires_at,published_at,title:'ملک آزمایشی',city:'رشت',category:'property',intent:'offer',details:'{"نوع ملک":"آپارتمان","نوع معامله":"فروش"}',amount_toman:2000000000,photo_paths:[id+'/'+other+'.jpg',id+'/'+third+'.jpg']};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1');const respond=async r=>{res.statusCode=r.status;res.setHeader('content-type','text/html;charset=utf-8');res.end(await r.text());};
 if(u.pathname==='/market/ad/'+id+'/')return respond(await marketDetail(new Request('https://pelakauto.ir'+u.pathname),'ad',id,async()=>Response.json([base]),now));
 if(u.pathname==='/ads/'+id+'/')return respond(await detail(new Request('https://pelakauto.ir'+u.pathname),id,async()=>Response.json([{...base,title:'خودرو آزمایشی',make:'BMW',model:'320',image_paths:['single.jpg'],currency:'IRR',price:100000000}]),now));
 if(u.pathname.endsWith('/cover')){res.setHeader('content-type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="1600" height="1200" fill="#397f51"/></svg>');}
 const f=path.resolve(process.cwd(),'.'+u.pathname);if(!f.startsWith(process.cwd()+'/'))throw Error();res.setHeader('content-type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'application/octet-stream');res.end(await readFile(f));
 }catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
try{for(const width of [390,1280]){
 const p=await browser.newPage({viewport:{width,height:820}});let first=0,second=0,release,gate=new Promise(r=>release=r),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.pathname.endsWith('/cover')){if(u.searchParams.get('photo')==='2'){second++;await gate;}else first++;return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="1600" height="1200" fill="'+(u.searchParams.get('photo')?'#937519':'#397f51')+'"/></svg>'});}return u.origin===origin?r.continue():r.abort();});
 await p.goto(origin+'/market/ad/'+id+'/',{waitUntil:'domcontentloaded'});const main=p.locator('figure[data-pelak-public-gallery]');await main.locator('img[data-pelak-frame="0"]').waitFor();await main.evaluate(el=>window.initialPhoto=el.querySelector('img'));
 const before=first,started=Date.now();await main.click();const viewer=p.locator('dialog.pelak-photo-viewer[open]');await viewer.waitFor();const openMs=Date.now()-started;assert.equal(await viewer.locator('img[data-pelak-frame="0"]').evaluate(im=>im===initialPhoto&&im.naturalWidth===1600),true);assert.equal(first,before);assert.equal(await viewer.locator('.pelak-gallery-next-wait:not([hidden])').count(),0);
 const box=await viewer.locator('[data-pelak-fullscreen]').boundingBox();await p.mouse.move(box.x+box.width*.2,box.y+box.height*.5);await p.mouse.down();await p.mouse.move(box.x+box.width*.8,box.y+box.height*.5,{steps:5});await p.mouse.up();
 await viewer.locator('.pelak-gallery-next-wait:not([hidden])').waitFor();assert.equal(await viewer.locator('img[data-pelak-frame="0"]').count(),1);assert.equal(await viewer.locator('.pelak-gallery-dot[aria-current=true]').evaluate(d=>d.previousElementSibling===null),true);const t=Date.now();await p.waitForTimeout(600);release();await viewer.locator('img[data-pelak-frame="1"]').waitFor();assert.equal(await viewer.locator('.pelak-gallery-next-wait:not([hidden])').count(),0);assert(second>=1);
 if(process.env.PELAK_PREVIEW_DIR){await mkdir(process.env.PELAK_PREVIEW_DIR,{recursive:true});await p.screenshot({path:process.env.PELAK_PREVIEW_DIR+'/fullscreen-property-'+width+'.png'});}
 await p.keyboard.press('Escape');await viewer.waitFor({state:'detached'});await p.waitForFunction(()=>!window.history.state?.pelakFullscreenPhoto);assert(await main.isVisible());assert.equal(await main.locator('img[data-pelak-frame="1"]').count(),1);console.log(JSON.stringify({width,route:'property public detail',openMs,delayedNextMs:Date.now()-t,spinnerOnlyWhenPending:true,duplicateInitialGET:0,restore:true}));
 await p.goto(origin+'/ads/'+id+'/',{waitUntil:'domcontentloaded'});await main.locator('img[data-pelak-frame="0"]').waitFor();const singleBox=await main.boundingBox();await p.mouse.move(singleBox.x+singleBox.width*.25,singleBox.y+singleBox.height*.5);await p.mouse.down();await p.mouse.move(singleBox.x+singleBox.width*.75,singleBox.y+singleBox.height*.5,{steps:5});await p.mouse.up();assert.equal(await viewer.count(),0);await main.click();await viewer.waitFor();assert.equal(await viewer.locator('.pelak-gallery-dot').count(),0);await viewer.getByRole('button',{name:'بستن نمایش تمام صفحه'}).click();await viewer.waitFor({state:'detached'});assert(await main.isVisible());assert.deepEqual(errors,[]);await p.close();console.log(width+'px single-car public share route fullscreen PASS');
}}finally{await browser.close();server.close();}
