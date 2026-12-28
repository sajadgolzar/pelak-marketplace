import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const source=await readFile('index.html','utf8');
const css=source.match(/<style id="pelak-category-first-paint">([\s\S]*?)<\/style>/)[1];
const initial=source.match(/<nav id="pelakInitialCategoryTabs"[\s\S]*?<\/nav>/)[0]+source.match(/<nav id="pelakVehicleSubtabs"[\s\S]*?<\/nav>/)[0];
const intro=source.match(/<a id="pelakIntroLink"[\s\S]*?<\/a>/)[0];
const location=source.match(/<div id="pelakInitialLocationBar"[\s\S]*?<\/div>/)[0];
const compactCSS=source.match(/<style id="pelak-post5-compact-critical">([\s\S]*?)<\/style>/)[1];
const pairCSS=source.match(/<style id="pelak-vehicle-switch-style">([\s\S]*?)<\/style>/)[1];
const server=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://localhost');if(u.pathname==='/fixture'){
    res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><html dir="rtl" lang="fa" class="pelak-site-fallback"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/pelak-location.css"><style>body{margin:0;font:14px/1.5 Tahoma,Arial}header{height:52px}'+css+pairCSS+compactCSS+'</style><body><header class="nav pelak-premium-header"></header>'+intro+initial+'<main id="home"><div class="pelak-new-intro"><div id="pelakSharedSearchToolbar">'+location+'</div></div><section id="cars"><b>آگهی‌ها</b></section></main></body></html>');return;
  }
  try{const p=path.join(process.cwd(),u.pathname);res.setHeader('content-type',u.pathname.endsWith('.mjs')||u.pathname.endsWith('.js')?'text/javascript':'text/css');res.end(await readFile(p));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
try{for(const width of [320,390,1365]){const p=await b.newPage({viewport:{width,height:800}});await p.goto('http://127.0.0.1:'+server.address().port+'/fixture');
const y=await p.locator('#cars').evaluate(e=>e.getBoundingClientRect().top);assert.equal(await p.locator('#pelakInitialCategoryTabs a').count(),6);assert.equal(await p.locator('#pelakInitialCategoryTabs a[aria-current=page]').innerText(),'وسایل نقلیه');
await p.evaluate(async()=>{await import('/pelak-location.js?v=2');const {attachPelakCategoryHome}=await import('/staging/category-listings/pelak-category-live-host.mjs');const db={auth:{getUser:async()=>({data:{user:null}})},rpc:()=>({then:r=>r({data:[],error:null})}),from:()=>({})};window.pelakNavigate=()=>{};window.cleanup=attachPelakCategoryHome({db,capabilities:{public:['motor','parts','services','newspaper','business','car_wanted','property'],owner:true,media:true,review:true}});});
await p.locator('#pelakRealCategoryTabs').waitFor({state:'visible'});const y2=await p.locator('#cars').evaluate(e=>e.getBoundingClientRect().top);
assert.equal(await p.locator('#pelakInitialCategoryTabs,#pelakInitialLocationBar').count(),0);assert.equal(await p.locator('#pelakRealCategoryTabs button').count(),6);assert.equal(await p.locator('#pelakVehicleSubtabs select option').count(),3);assert.equal(await p.locator('#pelakRealCategoryTabs button[aria-pressed=true]').innerText(),'وسایل نقلیه');assert(Math.abs(y-y2)<=6,`${width}: ${y} → ${y2}`);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);console.log(width+'px home category first paint '+y+'→'+y2);await p.close();}}finally{await b.close();server.close();}
