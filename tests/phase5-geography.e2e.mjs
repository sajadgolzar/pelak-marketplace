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
 const rows=Array.from({length:132},(_,i)=>({id:id(i+1),category:i%2===0?'auto':categories[Math.floor(i/2)%categories.length],title:'نمونه '+(i%4===0||i%4===1?'ویژه ':'')+i,city:cities[i%3],country:'ایران',description:'توضیح نمونه',details:JSON.stringify({'محله':i%12===3?'گلسار':i%12===9?'حمیدیان':''}),intent:'offer',make:'نمونه',model:'آزمایش',price:100000,price_negotiable:false,currency:'IRR',year:1403,mileage_km:10,listing_status:'published',photo_paths:[],image_paths:[],contact_phone:'+989999999999',published_at:date(i),expires_at:'2099-01-01T00:00:00Z'}));
 rows[1].expires_at=null;rows[1].storefront_id=id(700); // Permanent active inventory is a published ad.
 rows.push({...rows[0],id:id(900),title:'آگهی منقضی',expires_at:'2025-01-01T00:00:00Z'},{...rows[1],id:id(901),title:'آگهی منقضی',expires_at:'2025-01-01T00:00:00Z'},{...rows[0],id:id(902),title:'پیش‌نویس',listing_status:'draft'});
 const sort=(a,b)=>a.published_at===b.published_at?(a.id<b.id?1:-1):a.published_at<b.published_at?1:-1;
 const active=()=>rows.filter(r=>r.listing_status==='published'&&(r.expires_at===null||Date.parse(r.expires_at)>Date.now())).sort(sort);
 let fail=false;const calls=[];window.auditCalls=calls;window.failNext=()=>fail=true;
 window.expected=(term='',filter=[])=>active().filter(r=>(!term||r.title.includes(term))&&(!filter.length||filter.includes(r.city))).map(r=>(r.category==='auto'?'car:':'catalog:')+r.id);
 window.fixtureRows=rows;window.changeBeforeCursor=()=>{rows.splice(rows.findIndex(x=>x.id===id(132)),1);rows.push({...rows[0],id:id(999),title:'آگهی تازه',published_at:'2026-12-22T00:00:00.000000Z'});};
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
  q.then=(yes,no)=>new Promise(resolve=>setTimeout(()=>resolve(run()),40)).then(yes,no);return q;
 }
 const db={auth:{getUser:async()=>({data:{user:null}})},from:t=>query(t==='pelak_category_public_listings'?'catalog':'shops'),rpc:(n,p)=>n==='pelak_search_public_v1'?query('car',p.p_filters):Promise.resolve({data:n==='pelak_property_market_ready_v1'?true:[],error:null})};
 window.db=db;
}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/fixture'){
  res.setHeader('content-type','text/html; charset=utf-8');
  return res.end(`<!doctype html><html dir=rtl lang=fa><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><link rel=stylesheet href=/pelak-category-route.css><link rel=stylesheet href=/pelak-location.css><style>body{margin:0}article{min-width:0}</style><header class="nav pelak-premium-header"><a href="/">پلاک</a></header><nav class=tabs></nav><main id=home><section id=cars></section><div id=category-content></div></main><script src=/pelak-location.js></script><script src=/pelak-category-live.js></script><script>(${fixture.toString()})();window.pelakNavigate=()=>{};(async()=>{if(location.search.includes('standalone')){await window.PelakCategories.activateStandalone(document.querySelector('#category-content'),db,'/all/')}else{await window.PelakCategories.activateHome(db);document.querySelector('[data-category=all]').click()}window.ready=true;})()</script></html>`);
 }
 try{const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',/\.m?js$/.test(f)?'text/javascript':/\.css$/.test(f)?'text/css':/\.json$/.test(f)?'application/json':'application/octet-stream');res.end(await readFile(f));}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});

try{
 for(const [width,entry] of engine==='chromium'?[[320,'home'],[390,'standalone'],[1280,'home']]:[[390,'home'],[1280,'standalone']]){
  const p=await browser.newPage({viewport:{width,height:844}});p.setDefaultTimeout(20000);
  const errors=[],mapRequests=[],external=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{localStorage.setItem('pelakLocationV1',JSON.stringify({province:'گیلان',city:'رشت',radiusKm:5,rangeCities:[['گیلان','رشت']]}));window.geoCalls=0;window.geoDeny=false;Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(ok,fail){window.geoCalls++;if(window.geoDeny)fail({code:1});else ok({coords:{latitude:37.28123456,longitude:49.58123456,accuracy:19}});}}});});
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='tile.openstreetmap.org')return r.abort();if(u.origin!==origin){external.push(u.origin);return r.abort();}if(u.pathname.startsWith('/pelak-geography-'))mapRequests.push(u.pathname);return r.continue();});
  await p.goto(origin+'/fixture?'+entry);await p.waitForFunction(()=>window.ready);
  const grid=p.locator('.pelak-unified-ad-feed');await grid.locator('[data-pelak-all-id]').first().waitFor();
  assert.equal(await p.evaluate(()=>PelakLocation.get().province),'','legacy location must not silently filter a fresh opening');const initial=await grid.locator('[data-pelak-all-id]').evaluateAll(x=>x.map(n=>n.dataset.pelakAllId));assert.ok(await p.evaluate(ids=>fixtureRows.some(r=>r.city==='تهران'&&ids.includes((r.category==='auto'?'car:':'catalog:')+r.id)),initial),'fresh All must show outside saved region');assert.equal(mapRequests.length,0,'map assets must not load before opening the map');assert.equal(await p.evaluate(()=>geoCalls),0);
  const allSearch=p.getByRole('searchbox',{name:'جستجوی کلی پلاک'});await allSearch.fill('ویژه');
  await p.waitForTimeout(420);
  await p.locator('#pelakLocationBar .pelak-location-trigger').click();
  const dia=p.locator('#pelakLocationDialog');await dia.getByLabel('استان',{exact:true}).selectOption('گیلان');await dia.getByLabel('شهر',{exact:true}).selectOption('رشت');
  assert.equal(mapRequests.length,0);
  await dia.getByRole('button',{name:'انتخاب محله یا روی نقشه'}).click();await dia.locator('svg.pelak-geo-map').waitFor();await dia.getByText('نقشه خیابانی دریافت نشد؛ انتخاب شهر و محله همچنان فعال است.',{exact:true}).waitFor();
  assert.ok(mapRequests.includes('/pelak-geography-data.json'));
  assert.equal(await p.evaluate(()=>geoCalls),0);
  const marker=dia.locator('[data-map-name="گلسار"]');await marker.waitFor();
  // Keyboard selection of a real map place, then radius.
  await marker.focus();await marker.press('Enter');
  assert.equal(await dia.getByLabel('محله',{exact:true}).inputValue(),'گلسار');
  await dia.getByLabel('شعاع جستجو',{exact:true}).selectOption('5');
  await dia.getByRole('button',{name:'نمایش آگهی‌ها'}).click();
  await p.waitForTimeout(650);
  assert.equal(await p.getByRole('searchbox',{name:'جستجوی کلی پلاک'}).inputValue(),'ویژه');
  const scope=await p.evaluate(()=>PelakLocation.get());assert.equal(scope.neighborhood,'گلسار');assert.equal(scope.radiusKm,5);assert.deepEqual(scope.cities,['رشت']);
  const more=grid.locator('xpath=following-sibling::button[1]');for(let i=0;i<30&&await more.isVisible();i++){await more.scrollIntoViewIfNeeded();await p.waitForTimeout(100);}
  const ids=await grid.locator('[data-pelak-all-id]').evaluateAll(x=>x.map(n=>n.dataset.pelakAllId));assert.ok(ids.length>0);assert.equal(ids.length,new Set(ids).size);
  const shown=await p.evaluate(ids=>fixtureRows.filter(r=>ids.includes((r.category==='auto'?'car:':'catalog:')+r.id)).map(r=>[r.city,r.details]),ids);assert.ok(shown.every(x=>x[0]==='رشت'&&!x[1].includes('حمیدیان')));
  assert.ok(await grid.locator('.pelak-geography-badge').count()>0);
  // Denied permissions do not reset selection; actual allowed geo stays local and snaps to city.
  await p.evaluate(()=>{window.geoDeny=true});await p.locator('#pelakLocationBar .pelak-location-trigger').click();
  const d2=p.locator('#pelakLocationDialog');await d2.getByText('نقشه خیابانی دریافت نشد؛ انتخاب شهر و محله همچنان فعال است.',{exact:true}).waitFor();await d2.getByRole('button',{name:'نزدیک من'}).waitFor();await d2.getByRole('button',{name:'نزدیک من'}).click();
  await d2.getByText('اجازه یا موقعیت دریافت نشد؛ انتخاب دستی همچنان فعال است.').waitFor();assert.equal(await p.evaluate(()=>geoCalls),1);
  await p.evaluate(()=>{window.geoDeny=false});await d2.getByRole('button',{name:'نزدیک من'}).click();await d2.getByText(/محدوده تقریبی نزدیک رشت انتخاب شد/).waitFor();
  await d2.getByRole('button',{name:'نمایش آگهی‌ها'}).click();await p.waitForTimeout(450);
  assert.equal(await p.evaluate(()=>geoCalls),2);
  assert.equal(await p.evaluate(()=>PelakLocation.get().city),'رشت');
  assert.doesNotMatch(await p.evaluate(()=>sessionStorage.getItem('pelakLocationVisitV1')),/37\.28123456|49\.58123456|latitude|longitude|accuracy/);
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  // Existing selector still offers reset; no hidden precise state after reset.
  await p.locator('#pelakLocationBar .pelak-location-reset').click();await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>PelakLocation.get().province),'');
  if(entry==='home'){
   await p.locator('#pelakRealCategoryTabs [data-category=services]').click();
   await p.getByRole('searchbox',{name:'جستجو در دسته انتخاب‌شده'}).fill('ویژه');
   await p.waitForTimeout(430);
   await p.locator('[data-intent=wanted]').click();
   await p.locator('#pelakLocationBar .pelak-location-trigger').click();
   const d3=p.locator('#pelakLocationDialog');await d3.getByLabel('استان',{exact:true}).selectOption('گیلان');await d3.getByLabel('شهر',{exact:true}).selectOption('فومن');
   await d3.getByRole('button',{name:'نمایش آگهی‌ها'}).click();await p.waitForTimeout(430);
   assert.equal(await p.getByRole('searchbox',{name:'جستجو در دسته انتخاب‌شده'}).inputValue(),'ویژه');
   assert.equal(await p.locator('[data-intent=wanted]').getAttribute('aria-pressed'),'true');
   // City and term survive re-mount after geographic selection.
   assert.equal(await p.evaluate(()=>PelakLocation.get().city),'فومن');
   await p.locator('#pelakLocationBar .pelak-location-reset').click();
  }
  console.log(JSON.stringify({engine,width,entry,filtered:ids.length,geoCalls:2,noExternal:true,noRawGPS:true,mapLazy:true,legacy:true,errors:0}));
  await p.close();
 }
}finally{await browser.close();server.close();}
