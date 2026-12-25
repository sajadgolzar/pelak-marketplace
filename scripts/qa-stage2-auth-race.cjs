const { chromium }=require(process.env.PELAK_PLAYWRIGHT_PATH||'playwright');
const http=require('node:http'), fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const bases={base:process.env.PELAK_BASELINE_DIR,new:process.cwd()};
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#234568"/></svg>';
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}.pelak-category-card-media{width:280px}</style><main></main><script type="module">
import {createCategoryCard} from '/VAR/staging/category-listings/pelak-category-card.mjs';
let calls=[];window.calls=calls;window.triggerAuth=null;const db={auth:{onAuthStateChange(cb){window.triggerAuth=cb;return {data:{subscription:{unsubscribe(){}}}};}},storage:{from(){return {async createSignedUrl(p,ttl,opts){calls.push({p,width:opts?.transform?.width??0});await new Promise(r=>setTimeout(r,350));return {data:{signedUrl:'/image/'+encodeURIComponent(p)+'?w='+(opts?.transform?.width??0)+'&token='+calls.length}};}};}}};
const id='11111111-2222-4333-8444-555555555555',row={id,category:'motor',title:'Fixture',published_at:new Date().toISOString(),expires_at:null,photo_paths:[id+'/one.jpg',id+'/two.jpg']};
const card=createCategoryCard(row,{db});document.querySelector('main').append(card.node);window.card=card;
</script>`;
(async()=>{let server=http.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname.startsWith('/image/')){setTimeout(()=>{res.setHeader('content-type','image/svg+xml');res.end(svg);},350);return;}const [,variant,...rest]=u.pathname.split('/');if(rest.length===0||rest[0]===''){res.setHeader('content-type','text/html');res.end(html.replaceAll('VAR',variant));return;}let f=path.join(bases[variant],...rest);if(!fs.existsSync(f)){res.statusCode=404;res.end();return;}res.setHeader('content-type','text/javascript');fs.createReadStream(f).pipe(res);});await new Promise(r=>server.listen(8921,'127.0.0.1',r));const browser=await chromium.launch({...(process.env.PELAK_CHROMIUM_PATH?{executablePath:process.env.PELAK_CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true});
// Hold both public cover requests so an old session response cannot paint while the new authorization is pending.
let releaseFirst,releaseNew;const gate=new Promise(r=>releaseFirst=r),newGate=new Promise(r=>releaseNew=r);
const coverToken=req=>{const u=new URL(req.url());return u.pathname.includes('/image/')&&u.pathname.includes('one.jpg')&&u.searchParams.get('w')!=='0'?u.searchParams.get('token'):null;};
await p.route('**/image/**',async route=>{const token=coverToken(route.request());if(token==='1')await gate;else if(token)await newGate;await route.continue().catch(()=>{});});
const firstRequest=p.waitForRequest(r=>coverToken(r)==='1');await p.goto('http://127.0.0.1:8921/new/',{waitUntil:'domcontentloaded'});await firstRequest;
const nextRequest=p.waitForRequest(r=>coverToken(r)!==null&&coverToken(r)!=='1');
await p.evaluate(()=>triggerAuth('SIGNED_OUT'));const fresh=await nextRequest;const token=coverToken(fresh);assert.notEqual(token,'1');
releaseFirst();await p.waitForTimeout(600);
// The obsolete response was allowed to finish, but should never become visible.
assert.equal(await p.locator('main img').evaluate(e=>e.hidden&&!e.naturalWidth),true);
await p.locator('main').getByRole('button',{name:/مشاهدهٔ? آگهی کامل/}).click();
const cover=await p.locator('.pelak-category-instant-cover').count();assert.equal(cover,0);
await p.waitForFunction(()=>{const e=document.querySelector('dialog img');return !e.hidden&&e.complete&&e.naturalWidth;});
assert.equal((await p.evaluate(()=>calls)).at(-1).width,0);await p.getByRole('button',{name:'بستن جزئیات آگهی'}).click();
releaseNew();await p.waitForFunction(token=>{const e=document.querySelector('main img');return !e.hidden&&e.complete&&e.naturalWidth&&new URL(e.src).searchParams.get('token')===token;},token);
assert.equal(await p.locator('main .pelak-category-photo-status').isVisible(),false);
console.log(JSON.stringify({authRace:true,oldScopeCover:cover,freshFullOriginal:true,automaticFreshCover:true}));await p.close();
await browser.close();server.close();})().catch(e=>{console.error(e);process.exit(1)});
