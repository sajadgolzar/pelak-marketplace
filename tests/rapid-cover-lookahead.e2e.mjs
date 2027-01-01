import assert from 'node:assert/strict';import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',core=await readFile('pelak-public-card-core.js','utf8');
const fixture=`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}figure{position:relative;margin:0 10px 100px;height:160px;width:150px;background:#eee}figure img{width:100%;height:100%;object-fit:contain}</style><main></main><script>${core}</script><script>
window.galleries=[];window.signCalls=[];for(let i=0;i<16;i++){const media=document.createElement('figure');media.id='card'+i;media.dataset.category=i%2?'services':'auto';document.querySelector('main').append(media);const kind=media.dataset.category;const signer={scope:()=>i===6?null:0,relay:()=>i===6?'':'/relay/'+kind+'/'+i,invalidate(){},sign:async(p)=>{signCalls.push(i);return '/direct/'+kind+'/'+i;}};galleries.push(PelakPublicCard.mountGallery({media,paths:['cover','next'],signer,warm:false}));}
</script>`;
const server=createServer((req,res)=>{if(req.url==='/'){res.setHeader('content-type','text/html');return res.end(fixture);}res.writeHead(404);res.end();});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="green"/></svg>';
try{for(const cfg of [{type:'4g',saveData:false,label:'normal'},{type:'3g',saveData:false,label:'weak'},{type:'4g',saveData:true,label:'save-data'},{type:undefined,saveData:false,label:'unknown-fast'}]){
 const ctx=await browser.newContext({viewport:{width:390,height:600},hasTouch:true,serviceWorkers:'block'}),p=await ctx.newPage(),requested=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(c=>{const conn={effectiveType:c.type,saveData:c.saveData,downlink:c.type==='3g'?1:10,rtt:c.type==='3g'?450:50,addEventListener(){}};Object.defineProperty(navigator,'connection',{configurable:true,value:conn});},cfg);
 let release;const gate=new Promise(r=>release=r);let pendingAhead=0,maxAhead=0;
 await p.route('**/relay/**',async route=>{const n=Number(route.request().url().split('/').at(-1));requested.push(n);if(n>=3&&n<6){pendingAhead++;maxAhead=Math.max(maxAhead,pendingAhead);await gate;pendingAhead--;}else await new Promise(r=>setTimeout(r,80));await route.fulfill({contentType:'image/svg+xml',body:svg}).catch(()=>{});});
 await p.route('**/direct/**',r=>r.fulfill({contentType:'image/svg+xml',body:svg}));
 await p.goto(origin);await p.locator('#card0 img[data-pelak-frame]').waitFor();await p.locator('#card2 img[data-pelak-frame]').waitFor();await p.waitForTimeout(300);
 const allowed=cfg.label==='normal'||cfg.label==='unknown-fast';
 if(allowed){assert.ok(requested.includes(3)||requested.includes(4));assert.ok(maxAhead<=(cfg.label==='normal'?2:1));}else assert.ok(!requested.includes(4),'weak/SaveData must not add wider lookahead');
 assert.ok(requested.every(i=>i<5),'must not eagerly load entire list');assert.equal(await p.evaluate(()=>signCalls.length),0,'speculation must use strict relay only');
 release();await p.waitForTimeout(200);if(cfg.label==='normal')await p.locator('#card4 img[data-pelak-frame]').waitFor({timeout:2000});
 const before=requested.filter(i=>i===4).length;await p.evaluate(()=>document.querySelector('#card4').scrollIntoView({block:'start'}));const card4=p.locator('#card4 img[data-pelak-frame]');await card4.waitFor();assert.equal(await card4.evaluate(e=>e.naturalWidth),160);assert.equal(requested.filter(i=>i===4).length,Math.max(1,before),'normal visible cover never downloads twice');// ScrollIntoView resolves before IntersectionObserver callbacks; an already
 // decoded public card can satisfy its wait synchronously. Wait for actual private
 // near-baseline geometry AND its single sign, without allowing speculative private requests.
 await p.waitForFunction(()=>{const r=document.querySelector('#card6').getBoundingClientRect();return r.bottom>0&&r.top<innerHeight+180&&signCalls.includes(6);},{},{timeout:2500});assert.equal(await p.evaluate(()=>signCalls.filter(i=>i===6).length),1,'private visible/near fixture gets one sign only');
 const countBefore=requested.length;await p.evaluate(()=>document.querySelector('#card13').scrollIntoView({block:'start'}));await p.locator('#card13 img[data-pelak-frame]').waitFor();assert.ok(requested.includes(13)&&requested.includes(14),'rapid scroll jumps directly to visible covers');assert.ok(requested.length-countBefore<8,'bounded local horizon after fast scroll');
 assert.deepEqual(errors,[]);console.log(JSON.stringify({engine,link:cfg.label,requested,maxAhead,prefetchedBeforeScroll:before,decodedVisible:await card4.evaluate(e=>e.naturalWidth>0)}));await ctx.close();
}
 // Explicit cancellation: the pending wider cover never paints after the
 // document is hidden, visible work on a jumped viewport does not wait for it.
 const ctx=await browser.newContext({viewport:{width:390,height:600},serviceWorkers:'block'}),p=await ctx.newPage(),requested=[],failed=[];
 await p.addInitScript(()=>Object.defineProperty(navigator,'connection',{configurable:true,value:{effectiveType:'4g',saveData:false,downlink:10,rtt:50,addEventListener(){}}}));
 p.on('requestfailed',r=>{if(r.url().includes('/relay/'))failed.push(Number(r.url().split('/').at(-1)));});
 let unblock;const gate=new Promise(r=>unblock=r);await p.route('**/relay/**',async route=>{const i=Number(route.request().url().split('/').at(-1));requested.push(i);if(i===4)await gate;else await new Promise(r=>setTimeout(r,80));await route.fulfill({contentType:'image/svg+xml',body:svg}).catch(()=>{});});await p.route('**/direct/**',r=>r.fulfill({contentType:'image/svg+xml',body:svg}));
 await p.goto(origin);await p.locator('#card2 img[data-pelak-frame]').waitFor();await p.waitForTimeout(300);assert.ok(requested.includes(4));assert.equal(await p.evaluate(()=>galleries[4].loaded()),-1);
 await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});document.dispatchEvent(new Event('visibilitychange'));});await p.waitForTimeout(100);
 await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'});document.dispatchEvent(new Event('visibilitychange'));document.querySelector('#card13').scrollIntoView({block:'start'});});await p.locator('#card13 img[data-pelak-frame]').waitFor({timeout:2000});assert.equal(await p.evaluate(()=>galleries[4].loaded()),-1);
 unblock();await p.waitForTimeout(150);assert.equal(await p.evaluate(()=>galleries[4].loaded()),-1,'cancelled cover must not paint late');assert.equal(requested.filter(i=>i===4).length,1);console.log(JSON.stringify({engine,cancelledHidden:true,visiblePriority:true,networkAbortObserved:failed.includes(4)}));await ctx.close();
}finally{await browser.close();server.close();}
