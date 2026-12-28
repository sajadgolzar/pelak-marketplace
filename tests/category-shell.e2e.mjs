import assert from 'node:assert/strict';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=process.cwd();
const liveModule='/staging/category-listings/pelak-category-live-entry.mjs';
let runCount=0;
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');const type=url.searchParams.get('type')||'inline';
 if(url.pathname==='/fixture'){
  res.setHeader('content-type','text/html');
  res.end(`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/pelak-category-route.css"><body>${type==='standalone'?'<header><a href="/"><img src="/pelak-wordmark-original-20261208.png" alt="PELAK"></a><a href="/?pelakView=account">پلاک من</a></header><nav class="tabs"><a href="/wanted-cars/">درخواست خرید خودرو</a></nav><main><div id="category-content"></div></main>':'<div id="pelakRealCategoryHost"></div>'}<script type="module">import {installCategoryShellStyles,mountStandaloneCategoryShell} from '/staging/category-listings/pelak-category-shell.mjs';import {mountLiveCategoryEntry} from '${liveModule}';const db={auth:{getUser:async()=>({data:{user:null}})},rpc:()=>query(),from:()=>query()};const query=()=>{let q=new Proxy({then:(resolve)=>resolve({data:[],error:null})},{get(t,k){return k==='then'?t.then:()=>q}});return q};installCategoryShellStyles();if('${type}'==='standalone')mountStandaloneCategoryShell(document,'/property/');mountLiveCategoryEntry(document.querySelector('#category-content,#pelakRealCategoryHost'),db,{path:'/property/',capabilities:{public:['property'],owner:true},geography:{},onOpenOwner:()=>{window.didRegister=true}});window.fixtureReady=true;</script></body>`);
  return;
 }
 const file=path.join(root,url.pathname);try{const bytes=await readFile(file);res.setHeader('content-type',/\.m?js$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':'image/png');res.end(bytes);}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const b=await chromium.launch({executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox']});
try{for(const width of [320,390,1365])for(const type of ['inline','standalone']){
 const p=await b.newPage({viewport:{width,height:800}});p.on('pageerror',e=>console.error('category shell fixture',e));p.on('console',m=>{if(m.type()==='error')console.error(m.text())});await p.goto('http://127.0.0.1:'+server.address().port+'/fixture?type='+type);await p.waitForFunction(()=>window.fixtureReady);
 const mode=p.getByRole('button',{name:'آگهی‌های املاک',exact:true});assert.equal(await mode.getAttribute('aria-pressed'),'true');
 const colors=await mode.evaluate(e=>{let s=getComputedStyle(e);return [s.backgroundColor,s.borderRadius]});assert.equal(colors[0],'rgb(226, 245, 233)');assert.equal(colors[1],'10px');
 const typeFilter=p.getByLabel('نوع ملک',{exact:true}),deal=p.getByLabel('نوع معامله',{exact:true});for(const s of [typeFilter,deal]){const r=await s.boundingBox();assert(r.width>138,`${width} ${type}: clipped select ${r.width}`)}
 const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false);
 await p.getByRole('button',{name:'درخواست خرید یا اجاره',exact:true}).click();assert.equal(await p.getByRole('button',{name:'درخواست خرید یا اجاره',exact:true}).getAttribute('aria-pressed'),'true');
 await p.getByRole('button',{name:'＋ ثبت آگهی'}).click();assert.equal(await p.evaluate(()=>window.didRegister),true);
 if(type==='standalone'){assert.equal(await p.locator('.tabs > a').count(),6);assert.equal(await p.locator('.tabs svg').count(),6);assert.equal(await p.locator('.tabs').getByText('درخواست خرید خودرو').count(),0);assert.equal(await p.locator('.pelak-standalone-dock a').count(),5);assert.equal(await p.locator('.pelak-standalone-dock').isVisible(),width<=760);}
 runCount++;await p.close();
}}finally{await b.close();server.close();}
console.log(`category shell: ${runCount} responsive cases passed`);
