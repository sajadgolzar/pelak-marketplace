import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',root=process.cwd();
function fixture(){
 const categories=['motor','parts','property','car_wanted','services','newspaper','jobs','lost_items','lost_documents','roommates'],cities=['رشت','فومن','تهران'];
 const id=n=>'11111111-2222-4333-8444-'+String(n).padStart(12,'0');
 const date=n=>'2026-12-01T10:00:'+String(Math.floor(n/10)).padStart(2,'0')+'.00100'+n%10+'Z';
 const rows=Array.from({length:132},(_,i)=>({id:id(i+1),category:i%2===0?'auto':categories[Math.floor(i/2)%categories.length],title:'نمونه '+(i%4===0||i%4===1?'ویژه ':'')+i,city:cities[i%3],country:'ایران',description:'توضیح نمونه',details:'{}',make:'نمونه',model:'آزمایش',price:100000,price_negotiable:false,currency:'IRR',year:1403,mileage_km:10,listing_status:'published',photo_paths:[],image_paths:[],contact_phone:'+989999999999',published_at:date(i),expires_at:'2099-01-01T00:00:00Z'}));
 rows[1].expires_at=null;rows[1].storefront_id=id(700); // Permanent active inventory is a published ad.
 rows.push({...rows[0],id:id(900),title:'آگهی منقضی',expires_at:'2025-01-01T00:00:00Z'},{...rows[1],id:id(901),title:'آگهی منقضی',expires_at:'2025-01-01T00:00:00Z'},{...rows[0],id:id(902),title:'پیش‌نویس',listing_status:'draft'});
 const sort=(a,b)=>a.published_at===b.published_at?(a.id<b.id?1:-1):a.published_at<b.published_at?1:-1;
 const active=()=>rows.filter(r=>r.listing_status==='published'&&(r.expires_at===null||Date.parse(r.expires_at)>Date.now())).sort(sort);
 let fail=false;const calls=[];window.auditCalls=calls;window.failNext=()=>fail=true;
 window.expected=(term='',filter=[],scope='all')=>active().filter(r=>(scope!=='vehicles'||['auto','motor'].includes(r.category))&&(!term||r.title.includes(term))&&(!filter.length||filter.includes(r.city))).map(r=>(r.category==='auto'?'car:':'catalog:')+r.id);
 window.changeBeforeCursor=()=>{rows.splice(rows.findIndex(x=>x.id===id(132)),1);rows.push({...rows[0],id:id(999),title:'آگهی تازه',published_at:'2026-12-22T00:00:00.000000Z'});};
 function query(source,params={}){
  const ops=[];const q={};
  for(const name of ['select','eq','in','is','lt','gt','order','limit','range','or'])q[name]=(...args)=>(ops.push([name,...args]),q);
  function run(){
   calls.push([source,...ops]);if(fail&&source==='catalog'){fail=false;return {data:null,error:{message:'simulated outage'}};}
   let list=source==='car'?rows.filter(r=>r.category==='auto'&&r.listing_status==='published'):source==='catalog'?rows.filter(r=>r.category!=='auto'):[];let limit=Infinity,offset=0;
   if(params.q)list=list.filter(r=>r.title.includes(params.q));if(params.country)list=list.filter(r=>r.country===params.country);
   for(const [op,col,argument] of ops){
    if(op==='eq')list=list.filter(r=>r[col]===argument);
    if(op==='in')list=list.filter(r=>argument.includes(r[col]));
    if(op==='gt')list=list.filter(r=>Date.parse(r[col])>Date.parse(argument));
    if(op==='is')list=list.filter(r=>(r[col]??null)===argument);
    if(op==='lt')list=list.filter(r=>r[col]<argument);
    if(op==='limit')limit=col;if(op==='range'){offset=col;limit=argument-col+1;}
    if(op==='or'&&col.startsWith('expires_at'))list=list.filter(r=>!r.expires_at||Date.parse(r.expires_at)>Date.now());
    if(op==='or'&&col.startsWith('published_at.lt.')){
     const x=col.match(/^published_at\.lt\.(.+?),and\(published_at\.eq\.(.+?),id\.lt\.(.+?)\),published_at\.is\.null$/);
     if(!x)throw Error('bad cursor');list=list.filter(r=>r.published_at==null||r.published_at<x[1]||r.published_at===x[2]&&r.id<x[3]);
    }
    if(op==='or'&&col.includes('.ilike.%')){const term=col.match(/\.ilike\.%([^%]+)%/)[1];list=list.filter(r=>r.title.includes(term)||r.city.includes(term)||r.details.includes(term));}
   }
   list.sort(sort);return {data:list.slice(offset,offset+limit),error:null};
  }
  q.maybeSingle=async()=>{const r=run();return {...r,data:r.data?.[0]??null};};q.then=(yes,no)=>new Promise(resolve=>setTimeout(()=>resolve(run()),40)).then(yes,no);return q;
 }
 const db={auth:{getUser:async()=>({data:{user:null}})},from:t=>query(t==='pelak_category_public_listings'?'catalog':t==='listings'?'car':'shops'),rpc:(n,p)=>n==='pelak_search_public_v1'?query('car',p.p_filters):Promise.resolve({data:n==='pelak_property_market_ready_v1'?true:[],error:null})};
 window.db=db;
}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/fixture'){
  res.setHeader('content-type','text/html; charset=utf-8');
  return res.end(`<!doctype html><html dir=rtl lang=fa><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><link rel=stylesheet href=/pelak-category-route.css><link rel=stylesheet href=/pelak-location.css><style>body{margin:0}article{min-width:0}</style><header class="nav pelak-premium-header"><a href="/">پلاک</a></header><nav class=tabs></nav><main id=home><section id=cars></section><div id=category-content></div></main><script src=/pelak-location.js></script><script src=/pelak-category-live.js></script><script>(${fixture.toString()})();window.pelakNavigate=()=>{};(async()=>{if(location.search.includes('standalone')){await window.PelakCategories.activateStandalone(document.querySelector('#category-content'),db,'/all/')}else{await window.PelakCategories.activateHome(db);document.querySelector('[data-category=all]').click()}window.ready=true;})()</script></html>`);
 }
 try{const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',/\.m?js$/.test(f)?'text/javascript':/\.css$/.test(f)?'text/css':'application/octet-stream');res.end(await readFile(f));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
try{
 for(const [width,entry] of (engine==='chromium'?[[320,'home'],[390,'standalone'],[1280,'home']]:[[390,'home'],[1280,'standalone']])){
  const p=await browser.newPage({viewport:{width,height:844}});p.setDefaultTimeout(12000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await p.goto(origin+'/fixture?'+entry);await p.waitForFunction(()=>window.ready);
  const grid=p.locator('.pelak-unified-ad-feed'),more=grid.locator('xpath=following-sibling::button[1]'),ids=()=>grid.locator('[data-pelak-all-id]').evaluateAll(nodes=>nodes.map(x=>x.dataset.pelakAllId));
  const expected=await p.evaluate(()=>window.expected());assert.equal(expected.length,132);
  await p.waitForFunction(()=>document.querySelectorAll('.pelak-unified-ad-feed [data-pelak-all-id]').length>=12);
  const before=await ids();assert.deepEqual(before,expected.slice(0,before.length));assert.equal(await grid.count(),1);
  // Only scroll near the end. Clicking the load-more button would hide an observer failure.
  async function drain(n){
   for(let i=0;i<60;i++){
    const length=(await ids()).length;if(length===n&&!(await more.isVisible()))return;
    if(await more.isVisible())await more.scrollIntoViewIfNeeded();
    await p.waitForTimeout(100);
   }
   throw Error('pagination exhausted incorrectly: '+(await ids()).length+'/'+n);
  }
  await drain(132);assert.deepEqual(await ids(),expected);assert.equal(new Set(await ids()).size,132);
  await p.evaluate(()=>scrollTo(0,0));const search=p.getByRole('searchbox',{name:'جستجوی کلی پلاک'});
  await search.fill('ویژه');await p.waitForTimeout(420);const subset=await p.evaluate(()=>window.expected('ویژه'));await drain(subset.length);assert.deepEqual(await ids(),subset);
  await p.evaluate(()=>window.PelakLocation.set({province:'گیلان',city:'رشت'}));await p.waitForTimeout(180);assert.equal(await search.inputValue(),'ویژه');const city=await p.evaluate(()=>window.expected('ویژه',['رشت']));await drain(city.length);assert.deepEqual(await ids(),city);
  await p.evaluate(()=>window.PelakLocation.set({province:'گیلان'}));await p.waitForTimeout(180);assert.equal(await search.inputValue(),'ویژه');const province=await p.evaluate(()=>window.expected('ویژه',['رشت','فومن']));await drain(province.length);assert.deepEqual(await ids(),province);
  await p.evaluate(()=>window.PelakLocation.set({}));await p.waitForTimeout(100);await p.evaluate(()=>window.failNext());await search.fill('نمونه');await p.getByRole('button',{name:'تلاش دوباره',exact:true}).waitFor();await p.getByRole('button',{name:'تلاش دوباره',exact:true}).click();
  await p.waitForFunction(()=>document.querySelectorAll('.pelak-unified-ad-feed [data-pelak-all-id]').length>=12);await drain(132);assert.deepEqual(await ids(),expected);
  // New publication and deletion on the already fetched page must not shift
  // the following pages (the new item is visible on the next search refresh).
  await p.evaluate(()=>scrollTo(0,0));await search.fill('');await p.waitForTimeout(420);const initial=await ids();assert(initial.length>=12&&initial.length<132);
  await p.evaluate(()=>window.changeBeforeCursor());await drain(132);assert.deepEqual(await ids(),expected);
  await p.evaluate(()=>scrollTo(0,0));await search.fill('تازه');await p.waitForTimeout(420);await drain(1);assert.deepEqual(await ids(),await p.evaluate(()=>window.expected('تازه')));
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,width,entry,all:132,search:subset.length,city:city.length,province:province.length,nearEnd:true,stableCursor:true,retry:true,errors:0}));
  await p.close();
 }
 // The single vehicle main tab merges car and motorcycle rows with their real IDs.
 const vp=await browser.newPage({viewport:{width:390,height:844}});
 await vp.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await vp.goto(origin+'/fixture?home');await vp.waitForFunction(()=>window.ready);
 assert.equal(await vp.locator('#pelakRealCategoryTabs button').count(),6);
 assert.equal(await vp.locator('#pelakRealCategoryTabs [data-category=motor]').count(),0);
 await vp.locator('#pelakRealCategoryTabs [data-category=auto]').click();
 assert.equal((await vp.locator('#pelakRealCategoryTabs [data-category=auto]').innerText()).trim(),'وسایل نقلیه');
 const expectedVehicles=await vp.evaluate(()=>window.expected('',[],'vehicles'));
 const vgrid=vp.locator('.pelak-unified-ad-feed'),vmore=vgrid.locator('xpath=following-sibling::button[1]');
 await vgrid.locator('[data-pelak-all-id]').first().waitFor();
 for(let i=0;i<60&&(await vgrid.locator('[data-pelak-all-id]').count())<expectedVehicles.length;i++){if(await vmore.isVisible())await vmore.scrollIntoViewIfNeeded();await vp.waitForTimeout(100);}
 assert.deepEqual(await vgrid.locator('[data-pelak-all-id]').evaluateAll(nodes=>nodes.map(x=>x.dataset.pelakAllId)),expectedVehicles);
 assert.ok(expectedVehicles.some(x=>x.startsWith('catalog:')));assert.ok(expectedVehicles.some(x=>x.startsWith('car:')));
 await vp.locator('[data-pelak-vehicle-type]').selectOption('motor');
 await vp.getByRole('button',{name:'آگهی‌های موتورسیکلت',exact:true}).waitFor();assert.equal(await vp.locator('[data-pelak-vehicle-type]').inputValue(),'motor');
 await vp.locator('[data-pelak-vehicle-type]').selectOption('vehicles');assert.equal(await vp.locator('[data-pelak-vehicle-type]').inputValue(),'vehicles');
 await vp.locator('[data-pelak-vehicle-type]').selectOption('auto');assert.equal(await vp.locator('#pelakRealCategoryHost').isVisible(),false);
 console.log(JSON.stringify({vehicleUnified:expectedVehicles.length,vehicleTypeFilter:true,sixMainTabs:true}));await vp.close();
 // Shared links open the specific ad in All, without applying the saved browsing location.
 const targetPage=await browser.newPage({viewport:{width:390,height:844}});
 await targetPage.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 for(const [kind,id,mark] of [['car','11111111-2222-4333-8444-000000000001','car:11111111-2222-4333-8444-000000000001'],['ad','11111111-2222-4333-8444-000000000002','catalog:11111111-2222-4333-8444-000000000002']]){
  await targetPage.goto(origin+'/fixture?standalone&focus='+kind+':'+id);
  await targetPage.locator('[data-pelak-shared-focus="1"]').waitFor();assert.equal(await targetPage.locator('[data-pelak-shared-focus="1"]').getAttribute('data-pelak-all-id'),mark);
  await targetPage.waitForFunction(()=>document.querySelectorAll('.pelak-unified-ad-feed [data-pelak-all-id]').length>=12);
  assert.equal(await targetPage.locator('.pelak-all-search-input').inputValue(),'');
  assert.equal(await targetPage.locator('[data-pelak-all-id="'+mark+'"]').count(),1);
  assert.equal(await targetPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 }
 console.log(JSON.stringify({sharedFocus:['car','category'],unfiltered:true,otherAds:true}));await targetPage.close();
}finally{await browser.close();server.close();}
