import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PELAK_PLAYWRIGHT_PATH||'playwright');
const candidate=await readFile(process.env.PELAK_SW_PATH||'pelak-sw.js','utf8');
const baseline=process.env.PELAK_BASELINE_SW?await readFile(process.env.PELAK_BASELINE_SW,'utf8'):null;
const bytes=128*1024;
async function fixture(browser,worker,label,strict){
 const traffic=[];
 let scriptRev=1, homeRev=1;
 const server=createServer(async (req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  const hit={path,url:req.url,ifNoneMatch:req.headers['if-none-match']||null,cacheControl:req.headers['cache-control']||null,status:0,bytes:0};
  traffic.push(hit);
  if(path==='/pelak-sw.js'){
   res.setHeader('content-type','application/javascript');res.setHeader('cache-control','no-store');res.end(worker);return;
  }
  if(path==='/qa-setup'){
   res.setHeader('content-type','text/html');res.end('<!doctype html><title>Fixture</title>');return;
  }
  if(path==='/'){
   res.setHeader('content-type','text/html; charset=utf-8');res.setHeader('cache-control','no-cache, must-revalidate');
   const head='<html><head><title>Fixture '+homeRev+'</title><script>window.qaFirst=performance.now();window.homeRev='+homeRev+';</script></head><body><!--'+' '.repeat(8192)+'-->';
   hit.status=200;
   res.write(head);
   await delay(700);
   res.write('<script src="/pelak-approved-ui.js?v=34"></script>');
   await delay(350);
   res.end('<p id="done">done</p></body></html>');return;
  }
  if(path==='/pelak-approved-ui.js'){
   const tag='"asset-'+scriptRev+'"';
   res.setHeader('cache-control','no-cache, must-revalidate');res.setHeader('etag',tag);res.setHeader('content-type','application/javascript');
   if(req.headers['if-none-match']===tag){hit.status=304;res.writeHead(304);res.end();return;}
   const body='window.qaScript='+scriptRev+';/*'+'x'.repeat(bytes)+'*/';
   hit.status=200;hit.bytes=Buffer.byteLength(body);res.end(body);return;
  }
  if(path==='/vendor/supabase.js'){
   hit.status=200;hit.bytes=20;res.setHeader('content-type','application/javascript');res.setHeader('cache-control','no-cache, must-revalidate');res.end('window.qaPinned=1;');return;
  }
  if(path==='/pelak-location.css'||path==='/pelak-font.css'){
   hit.status=200;res.setHeader('content-type','text/css');res.setHeader('cache-control',path==='/pelak-location.css'?'private, no-store':'no-store');res.end('body{color:inherit}');return;
  }
  if(path==='/api/public-feed'||path==='/auth/v1/user'||path==='/storage/v1/object/sign/x'||path==='/private.jpg'){
   hit.status=200;res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');res.end('{}');return;
  }
  res.writeHead(404);res.end('not-found');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const context=await browser.newContext(), page=await context.newPage();
 try{
  await page.goto(origin+'/qa-setup');
  if(strict)await page.evaluate(async()=>{await (await caches.open('pelak-public-shell-v19')).put('/',new Response('<html>old shell</html>',{headers:{'content-type':'text/html'}}));await (await caches.open('unrelated-fixture')).put('/unrelated',new Response('keep'));});
  await page.evaluate(async()=>{
    await navigator.serviceWorker.register('/pelak-sw.js',{scope:'/',updateViaCache:'none'}); await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  if(strict){const names=await page.evaluate(()=>caches.keys());assert.ok(!names.includes('pelak-public-shell-v19'),'obsolete public shell evicted on activation');assert.ok(names.includes('unrelated-fixture'),'unrelated cache preserved');await page.evaluate(()=>caches.delete('unrelated-fixture'));}
  const once=async()=>{
   await page.goto(origin+'/',{waitUntil:'load'});
   await page.waitForFunction(()=>document.querySelector('#done')&&typeof window.qaScript==='number');
   return page.evaluate(()=>({first:Math.round(window.qaFirst),dom:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),home:window.homeRev,script:window.qaScript}));
  };
  const readAsset=()=>traffic.filter(x=>x.path==='/pelak-approved-ui.js'&&x.url.endsWith('?v=34'));
  const first=await once();
  await page.waitForFunction(async()=>!!(await caches.match('/pelak-approved-ui.js?v=34'))&&!!(await caches.match('/')));
  const second=await once();
  homeRev=2;scriptRev=2;
  const updated=await once();
  assert.equal(first.home,1);assert.equal(second.script,1);assert.equal(updated.home,2,'home must not flash old cached content online');assert.equal(updated.script,2,'same asset URL must get newly published content');
  const results={label,first,second,updated,scriptGets:readAsset().map(({status,bytes,ifNoneMatch})=>({status,bytes,ifNoneMatch})),assetBytes:readAsset().reduce((s,x)=>s+x.bytes,0)};
  if(strict){
   assert.deepEqual(readAsset().map(x=>x.status),[200,304,200],'warm static scripts must revalidate with ETag');
   // A parser marker in an early chunk should run before the last 700ms+350ms chunks.
   assert.ok(first.first<650,`streaming navigation was blocked: ${first.first}ms`);
   // The cache-first vendor library is exact-version only.
   await page.evaluate(async()=>{
    await (await fetch('/vendor/supabase.js?v=2.120.0')).text();
   });
   await page.waitForFunction(async()=>!!(await caches.match('/vendor/supabase.js?v=2.120.0')));
   await page.evaluate(async()=>{
    await (await fetch('/vendor/supabase.js?v=2.120.0')).text();
    await (await fetch('/vendor/supabase.js?v=2.120.0&retry=1')).text();
    const urls=['/api/public-feed','/auth/v1/user','/storage/v1/object/sign/x','/private.jpg','/pelak-location.css?v=1','/pelak-font.css?v=2','/pelak-approved-ui.js?token=private'];
    for(const url of urls)await (await fetch(url)).text();
    await (await fetch('/pelak-approved-ui.js?v=auth',{headers:{authorization:'Bearer fixture'}})).text();
    await (await fetch('/pelak-approved-ui.js?v=range',{headers:{range:'bytes=0-8'}})).text();
   });
   await delay(100);
   const pinned=traffic.filter(x=>x.url==='/vendor/supabase.js?v=2.120.0');
   assert.equal(pinned.length,1,'immutable exact pinned library should avoid repeated requests');
   assert.equal(traffic.filter(x=>x.url==='/vendor/supabase.js?v=2.120.0&retry=1').length,1);
   const cachedPaths=await page.evaluate(async()=>{
    const result=[];
    for(const name of await caches.keys())for(const item of await (await caches.open(name)).keys())result.push(new URL(item.url).pathname+new URL(item.url).search);
    return result.sort();
   });
   assert.deepEqual(cachedPaths,['/','/pelak-approved-ui.js?v=34','/vendor/supabase.js?v=2.120.0']);
   await page.waitForFunction(async()=> (await (await caches.match('/')).text()).includes('window.homeRev=2'));
   await context.setOffline(true);
   const offline=await once();
   assert.equal(offline.home,2);assert.equal(offline.script,2,'offline fallback must use latest successful asset');
   results.offline=offline;
  }
  console.log(JSON.stringify(results));
  return results;
 }finally{await context.close();await new Promise(resolve=>server.close(resolve));}
}
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH}:{})});
try{
 const before=baseline?await fixture(browser,baseline,'before',false):null;
 const after=await fixture(browser,candidate,'after',true);
 if(before){
  assert.ok(after.first.first+300<before.first.first,'network stream must reach parser significantly earlier');
  assert.ok(after.assetBytes<before.assetBytes,'warm revalidation must transfer fewer bytes');
  console.log(JSON.stringify({parserGainMs:before.first.first-after.first.first,scriptBytesBefore:before.assetBytes,scriptBytesAfter:after.assetBytes}));
 }
}finally{await browser.close();}
