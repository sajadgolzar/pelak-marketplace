import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {createServer} from 'node:http';import path from 'node:path';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',root=process.cwd();
const id=n=>'11111111-2222-4333-8444-'+String(n).padStart(12,'0');
const cars=[1,2].map(n=>({id:id(n),user_id:id(100+n),listing_status:'published',expires_at:'2099-01-01T00:00:00Z',created_at:'2026-12-10T00:00:00Z',published_at:'2026-12-10T00:00:00Z',title:'خودرو آزمایشی '+n,make:'BMW',model:'320',trim:'',year:2022,price:200000000,currency:'IRR',city:'رشت',country:'ایران',vehicle_status:'ready',description:'توضیحات واقعی آزمایشی',mileage_km:12000,seller_phone:'+989999999999',seller_contact_consent:n===1,seller_whatsapp:n===1,image_paths:n===1?[id(n)+'/one.jpg',id(n)+'/two.jpg']:[id(n)+'/one.jpg']}));
const art={id:id(9),category:'services',intent:'offer',title:'نقاشی آزمایشی',city:'رشت',details:JSON.stringify({'رستهٔ شغلی':'craftshop','شرح خدمات':'تابلوی نقاشی','محدودهٔ خدمت':'گیلان'}),amount_toman:20000,photo_paths:[id(9)+'/one.jpg',id(9)+'/two.jpg'],contact_phone:'+989888888888',published_at:'2026-12-12T00:00:00Z',expires_at:'2099-01-01T00:00:00Z',storefront_id:null};
const service={...art,id:id(10),title:'خدمت آزمایشی',details:JSON.stringify({'رستهٔ شغلی':'decor','شرح خدمات':'آزمون یکپارچه'}),published_at:'2026-12-11T00:00:00Z',photo_paths:[]};
const part={...art,id:id(11),category:'parts',title:'قطعه آزمایشی',details:JSON.stringify({'سازگار با چه خودرویی؟':'پژو ۲۰۶'}),published_at:'2026-12-10T00:00:00Z',photo_paths:[]};
const wanted={...art,id:id(12),intent:'wanted',title:'درخواست آزمایشی',published_at:'2026-12-09T00:00:00Z',photo_paths:[]};
const combinedRows=[art,service,part,wanted];
const freshHome={...art,id:id(13),title:'مبل نمونه',published_at:new Date(Date.now()-3600000).toISOString(),details:JSON.stringify({'رستهٔ شغلی':'furniture','شرح خدمات':'مبل نمونه'}),amount_toman:40000,photo_paths:[id(13)+'/one.jpg']};
const shop={id:id(21),category:'business',name:'فروشگاه آزمایشی',city:'رشت',neighborhood:'گلسار',description:'فروشگاه آزمایشی با عکس',trade_key:'craftshop',contact_phone:'+989888888888',published_at:art.published_at,avatar_path:id(21)+'/'+id(22)+'.jpg'};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'),relative=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname,f=path.resolve(root,'.'+relative);
 if(!f.startsWith(root+'/'))throw Error();
 const ext=path.extname(f),type={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}[ext]||'application/octet-stream';
  res.setHeader('content-type',type);
 if(relative==='/index.html'){
  const html=await readFile(process.env.PELAK_BRAND_BASELINE_HTML||f,'utf8');
  // Deterministically exercise the real original asynchronous loader even if
  // the brand-catalog wrapper has already mounted when this request resolves.
  const marker='let pelakVehicleFeedTask=null;';assert.equal(html.split(marker).length,2);
  return res.end(html.replace(marker,'window.qaRawVehicleLoad=loadPublic;'+marker));
 }
 res.end(await readFile(f));
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
try{
 const configs=engine==='chromium'?[[320,false],[390,false],[390,true],[1280,false]]:engine==='webkit'?[[390,true],[1280,false]]:[[390,false],[1280,false]];
 for(const [width,pwa] of configs){
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',hasTouch:width<600});
  let legacyShop=false;const filteredRequests=[];const p=await ctx.newPage(),errors=[],writes=[],avatarSigns=[],cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(20000);
  await p.addInitScript(pwa=>{if(pwa)Object.defineProperty(navigator,'standalone',{value:true});
    window.qaShared=[];window.qaStoreTicks=0;const nativeAnimate=Element.prototype.animate;Element.prototype.animate=function(...args){if(this.classList.contains('pelak-real-store-pill'))window.qaStoreTicks++;return nativeAnimate.apply(this,args);};Object.defineProperty(navigator,'share',{configurable:true,value:async payload=>window.qaShared.push(payload)});
  },pwa);
  await p.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url()),n=u.pathname,b=req.postDataJSON?.();
   if(n==='/api/public-feed')return r.fulfill({json:{v:1,snapshot:'2026-12-23T00:00:00Z',rows:cars,hasMore:false}});
   if(u.origin===origin)return r.continue();
   if(!u.hostname.endsWith('supabase.co'))return r.abort();
   if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
   if(n.startsWith('/storage/v1/object/sign/')&&req.method()==='POST'){
    if(n.includes('/pelak-storefront-avatars/'))avatarSigns.push(n);const signed=n.replace('/storage/v1','').replace('/object/sign/',b?.transform?'/render/image/sign/':'/object/sign/')+'?token=qa';
    return r.fulfill({json:{signedURL:signed},headers:cors});
   }
   if(process.env.PELAK_PREVIEW_DIR&&n.startsWith('/storage/v1/')&&req.method()==='GET'){const img=n.includes('/'+art.id+'/')?process.env.PELAK_PREVIEW_ART:root+'/pelak-sclass-hero.webp';if(img)return r.fulfill({path:img,contentType:img.endsWith('.jpg')?'image/jpeg':'image/webp',headers:cors});}
   if(n.startsWith('/storage/v1/')&&req.method()==='GET')return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="'+(n.includes('two.jpg')?'#b48324':'#127567')+'"/></svg>',headers:cors});
   let json=[];
   if(n==='/rest/v1/listings'||n.endsWith('/pelak_search_public_v1')){
    const filter=u.searchParams.get('id');json=filter?.startsWith('eq.')?cars.filter(x=>x.id===filter.slice(3)):filter?.startsWith('in.')?cars.filter(x=>filter.includes(x.id)):cars;
    if(req.headers()['accept']?.includes('vnd.pgrst.object')&&json.length===1)json=json[0];
   } else if(n.endsWith('/pelak_category_public_listings')){const group=u.searchParams.get('category'),intent=u.searchParams.get('intent');if(group?.replaceAll(String.fromCharCode(34),'')==='in.(services,parts)'){json=combinedRows.filter(x=>!intent||intent==='eq.'+x.intent).sort((a,b)=>b.published_at.localeCompare(a.published_at));}else if(group==='eq.services')json=combinedRows.filter(x=>x.category==='services'&&(!intent||intent==='eq.'+x.intent));else if(group==='eq.parts')json=[part];else if(group?.includes('services')&&(u.searchParams.getAll('or').some(x=>x.includes('رستهٔ شغلی')))){filteredRequests.push(u.toString());json=[freshHome].filter(x=>Number(x.amount_toman)>=Number((u.searchParams.getAll('amount_toman').find(x=>x.startsWith('gte.'))||'gte.0').slice(4)));}else json=[art];}
   else if(n.endsWith('/pelak_public_showroom_directory'))json=[{verified:true,slug:'showroom-demo-1234',name:'نمایشگاه خودرو نمونه',city:'رشت'}];
   else if(n.endsWith('/pelak_storefront_avatar_ready_v1'))json=true;
   else if(n.endsWith('/pelak_public_category_storefronts')){const group=u.searchParams.get('category'),byId=u.searchParams.get('id');json=(!group||group.includes('business'))&&(!byId||byId==='eq.'+shop.id)?[{...shop,avatar_path:legacyShop?null:shop.avatar_path}]:[];if(req.headers()['accept']?.includes('vnd.pgrst.object')&&json.length===1)json=json[0];}
   else if(n.endsWith('/pelak_search_storefronts_v1'))json=[{...shop,avatar_path:legacyShop?null:shop.avatar_path}];
   else if(n.endsWith('/pelak_property_market_ready_v1')||n.endsWith('/pelak_category_safety_ready_v1'))json=true;
   else if(n.endsWith('/pelak_category_social_api_v1')){
    if(b?.p_action==='status')json={enabled:process.env.PELAK_PREVIEW_SOCIAL==='1'};
    else if(b?.p_action==='stats')json={likes:0,dislikes:0,comments:0,my_vote:0,bookmarked:false,is_owner:false};
    else json=[];
   }else if(n.endsWith('/pelak_social_api_v1')){
    if(b?.p_action==='status')json={enabled:true};
    else if(b?.p_action==='stats')json={likes:2,dislikes:1,comments:1,my_vote:0,is_owner:false};
    else if(b?.p_action==='comments')json=[{id:id(55),body:'نظر آزمایشی',created_at:'2026-12-15T00:00:00Z',replies:0,likes:0,author_name:'کاربر آزمایشی',is_owner:false}];
    else {writes.push(b?.p_action);json={ok:false};}
   }else if(!['GET','POST'].includes(req.method()))writes.push(n);
   return r.fulfill({json,headers:cors});
  });

  // Normal root starts All; test real existing entry point, no data writes.
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#pelakRealCategoryTabs button[data-category=all]').waitFor();
  await p.locator('.pelak-unified-ad-feed [data-pelak-all-id]').first().waitFor();
  const toggle=p.locator('#pelakCompactFilterToggle'),toolbar=p.locator('#pelakSharedSearchToolbar'),dlg=p.locator('#pelakAllFilterDialog');
  await p.waitForFunction(()=>!document.documentElement.classList.contains('pelak-startup-pending'));await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await p.waitForTimeout(350);
  const before=await p.evaluate(()=>scrollY);
  const tappedAt=await toggle.evaluate(e=>{e.addEventListener('pointerdown',()=>window.qaFilterTapScroll=scrollY,{once:true});return scrollY;});
  await toggle.click(); await dlg.waitFor();
  assert.equal(await dlg.locator('#pelakAllFilterCategory').inputValue(),'all');
  assert.deepEqual(await dlg.locator('#pelakAllFilterCategory option').evaluateAll(ns=>ns.map(n=>n.value)),['all','auto','property','digital','home','personal','leisure','food','services','industry','jobs','newspaper','other']);
  assert.equal(await dlg.locator('.pelak-all-filter-area').textContent(),'همهٔ مناطق');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  const after=await p.evaluate(()=>scrollY),clickScroll=await p.evaluate(()=>window.qaFilterTapScroll);assert.ok(Math.abs(after-clickScroll)<4,JSON.stringify({error:'filter must not scroll the page',before,tappedAt,clickScroll,after,width,pwa}));
  assert.equal(await p.locator('.pelak-compact-panel-foot').count(),0,'no footer overlay on feed');
  const geometry=await dlg.evaluate(e=>{const r=e.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom,innerWidth,innerHeight];});assert.ok(geometry[0]>=0&&geometry[1]<=geometry[4]&&geometry[2]>=0&&geometry[3]<=geometry[5],JSON.stringify(geometry));
  if(width===390&&!pwa){await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:'/tmp/filter-qa/fixed.png'});}
  await dlg.getByRole('button',{name:'بستن'}).click();await dlg.waitFor({state:'detached'});assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  // Same modal: choose a real nested trade, photo, published time and price;
  // never navigate away, never send a synthetic database category.
  await toggle.click();await dlg.locator('#pelakAllFilterCategory').selectOption('home');
  const sub=dlg.locator('#pelakAllFilterSubcategory');await sub.waitFor({state:'visible'});
  assert.ok((await sub.locator('option').evaluateAll(es=>es.map(e=>e.value))).includes('trade:furniture'));
  await sub.selectOption('trade:furniture');await dlg.locator('#pelakAllFilterPhoto').check();await dlg.locator('#pelakAllFilterTime').selectOption('7');
  const min=dlg.getByLabel('حداقل قیمت (تومان)'),max=dlg.getByLabel('حداکثر قیمت (تومان)');await min.fill('۵۰۰۰۰');await max.fill('۲۵۰۰۰');await dlg.getByRole('button',{name:'نمایش آگهی‌ها'}).click();assert.equal(await dlg.getByRole('alert').isVisible(),true);
  await min.fill('۲۰۰۰۰');await max.fill('۵۰۰۰۰');await dlg.getByRole('button',{name:'نمایش آگهی‌ها'}).click();await dlg.waitFor({state:'detached'});
  await p.locator('[data-pelak-all-id="catalog:'+freshHome.id+'"]').waitFor();
  assert.equal(await p.locator('[data-category=all]').getAttribute('aria-pressed'),'true');
  assert.ok(filteredRequests.length>0);const rq=new URL(filteredRequests.at(-1));
  assert.match(rq.searchParams.get('category'),/services/);assert.match(rq.searchParams.getAll('or').join(' '),/furniture/);
  assert.ok(rq.searchParams.getAll('photo_paths').some(x=>x==='neq.{}'));assert.ok(rq.searchParams.getAll('published_at').some(x=>x.startsWith('gte.')));
  assert.deepEqual(rq.searchParams.getAll('amount_toman'),['gte.20000','lte.50000']);
  await toggle.click();assert.equal(await dlg.locator('#pelakAllFilterCategory').inputValue(),'home');assert.equal(await sub.inputValue(),'trade:furniture');assert.equal(await min.inputValue(),'20000');assert.equal(await dlg.locator('#pelakAllFilterPhoto').isChecked(),true);
  await dlg.getByRole('button',{name:'پاک کردن همه'}).click();assert.equal(await dlg.locator('#pelakAllFilterCategory').inputValue(),'all');assert.equal(await dlg.locator('#pelakAllFilterPhoto').isChecked(),false);await dlg.getByRole('button',{name:'بستن'}).click();await dlg.waitFor({state:'detached'});

  await toggle.click();await dlg.locator('#pelakAllFilterCategory').selectOption('auto');await dlg.getByRole('button',{name:'نمایش آگهی‌ها'}).click();
  await p.locator('[data-pelak-vehicle-type]').waitFor({state:'attached'});assert.equal(await p.locator('[data-category=auto]').getAttribute('aria-pressed'),'true');
  const dedicated=p.locator('#pelakDedicatedFilterDialog');
  await toggle.click();await dedicated.waitFor();await dedicated.locator('[data-pelak-vehicle-type]').waitFor({state:'visible'});await dedicated.getByRole('button',{name:'نمایش آگهی‌ها'}).click();await dedicated.waitFor({state:'detached'});assert.equal(await p.locator('[data-pelak-vehicle-type]').isVisible(),false);
  await p.locator('[data-category=all]').click();await p.locator('.pelak-unified-ad-feed [data-pelak-all-id]').first().waitFor();await toggle.click();await dlg.locator('.pelak-all-filter-area').click();await dlg.waitFor({state:'detached'});
  const geo=p.locator('#pelakLocationDialog');await geo.waitFor();await geo.getByLabel('استان',{exact:true}).selectOption('گیلان');await geo.getByLabel('شهر',{exact:true}).selectOption('رشت');await geo.getByRole('button',{name:'نمایش آگهی‌ها'}).click();await geo.waitFor({state:'detached'});
  await p.waitForFunction(()=>PelakLocation.get().city==='رشت');await toggle.click();await dlg.waitFor();assert.equal(await dlg.locator('.pelak-all-filter-area').textContent(),'گیلان، رشت');await dlg.getByRole('button',{name:'پاک کردن همه'}).click();await dlg.waitFor();assert.equal(await dlg.locator('.pelak-all-filter-area').textContent(),'همهٔ مناطق');assert.equal(await p.evaluate(()=>PelakLocation.get().province),'');await dlg.getByRole('button',{name:'بستن'}).click();
  await dlg.waitFor({state:'detached'});await toolbar.locator('#pelakQuickQuery').evaluate(e=>{e.value='نقاشی';e.dispatchEvent(new Event('input',{bubbles:true}));});assert.equal(await toolbar.locator('#pelakQuickQuery').inputValue(),'نقاشی');await toggle.click();await dlg.locator('#pelakAllFilterCategory').selectOption('services');await dlg.getByRole('button',{name:'نمایش آگهی‌ها'}).click();await p.locator('[data-category=services][aria-pressed=true]').waitFor();assert.equal(await toolbar.locator('#pelakQuickQuery').inputValue(),'نقاشی','category filter continues the search');
  await toggle.click();await dedicated.waitFor();const subgroups=dedicated.locator('.pelak-dedicated-group').filter({has:p.locator('[data-market-subgroup=goods]')}).locator('select');
  await subgroups.selectOption({label:await dedicated.locator('[data-market-subgroup=goods]').textContent()});
  if(width===390&&!pwa)await p.screenshot({path:'/tmp/filter-qa/dedicated-services.png'});
  await p.locator('.pelak-category-card--listing').first().waitFor();assert.equal(await p.locator('.pelak-compact-panel-foot').count(),0);
  await dedicated.getByRole('button',{name:'نمایش آگهی‌ها'}).click();await dedicated.waitFor({state:'detached'});assert.equal(await p.locator('[data-market-subgroup=goods]').isVisible(),false);
  for(const key of ['property','newspaper','business','vehicles']){
   const tab=p.locator('#pelakRealCategoryTabs [data-category='+key+']');if(!(await tab.count()))continue;
   await tab.click();await p.waitForTimeout(300);await toggle.click();await dedicated.waitFor();const g=await dedicated.evaluate(e=>{const r=e.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom,innerWidth,innerHeight]});assert.ok(g[0]>=0&&g[1]<=g[4]&&g[2]>=0&&g[3]<=g[5],JSON.stringify(g));await dedicated.getByRole('button',{name:'بستن'}).click();await dedicated.waitFor({state:'detached'});
  }
  await p.locator('[data-category=payments]').click();assert.equal(await toggle.isVisible(),false);assert.equal(await p.locator('#pelakVehicleFilterDialog').count(),0);
  await p.locator('[data-category=all]').click();await toggle.click();await dlg.waitFor();await dlg.getByRole('button',{name:'بستن'}).click();
  if(width===390&&!pwa){await p.goto(origin+'/all/',{waitUntil:'domcontentloaded'});await p.locator('.pelak-unified-ad-feed [data-pelak-all-id]').first().waitFor();const stand=p.locator('#pelakStandaloneToolbar .pelak-compact-filter-toggle');await stand.click();await dlg.waitFor();assert.deepEqual(await dlg.locator('#pelakAllFilterCategory option').evaluateAll(ns=>ns.map(n=>n.value)),['all','auto','property','digital','home','personal','leisure','food','services','industry','jobs','newspaper','other']);await dlg.getByRole('button',{name:'بستن'}).click();await stand.click();await dlg.locator('#pelakAllFilterCategory').selectOption('property');await dlg.getByRole('button',{name:'نمایش آگهی‌ها'}).click();await p.waitForURL(u=>u.pathname==='/property/');
   for(const url of ['/services/','/businesses/','/property/','/newspaper/','/parts/','/motorcycles/','/wanted-cars/']){
    await p.goto(origin+url,{waitUntil:'domcontentloaded'});await stand.waitFor();await stand.click();await dedicated.waitFor();assert.equal(await dedicated.locator('.pelak-dedicated-filter-fields').evaluate(e=>e.children.length>0),true,url);
    await dedicated.getByRole('button',{name:'بستن'}).click();await dedicated.waitFor({state:'detached'});
   }
   // Delay the external category bundle so first tap before hydration can be exercised.
   await p.route('**/pelak-category-home.js*',async r=>{await new Promise(resolve=>setTimeout(resolve,2500));await r.continue();});
   await p.goto(origin+'/',{waitUntil:'commit'});await p.waitForFunction(()=>document.documentElement.classList.contains('pelak-home-all-pending')&&typeof window.pelakOpenCompactVehicleFilters==='function');await toggle.click();await dlg.waitFor({state:'visible'});assert.equal(await dlg.getAttribute('data-pelak-initial-all-filter'),'');assert.equal(await p.locator('#pelakVehicleFilterDialog').count(),0);await dlg.locator('#pelakAllFilterCategory').selectOption('services');await p.locator('#pelakRealCategoryTabs').waitFor({timeout:15000});assert.equal(await dlg.count(),1);assert.equal(await dlg.locator('#pelakAllFilterCategory').inputValue(),'services');await dlg.getByRole('button',{name:'نمایش آگهی‌ها'}).click();await p.locator('[data-category=services][aria-pressed=true]').waitFor();await dlg.waitFor({state:'detached'});
   // A missing new static asset falls back once to the established full bundle.
   await p.unroute('**/pelak-category-home.js*');await p.route('**/pelak-category-home.js*',r=>r.abort());let fallback=0;await p.route('**/pelak-category-live.js*',r=>{fallback++;return r.continue();});
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});await p.locator('.pelak-unified-ad-feed [data-pelak-all-id]').first().waitFor();assert.equal(fallback,1);assert.equal(await p.locator('#pelakRealCategoryTabs').count(),1);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  console.log(JSON.stringify({engine,width,pwa,allModal:true,location:true,category:true,applyBeforeFeed:true,clearAndRestore:true,paymentGuard:true,errors:0,writes:0}));
  await ctx.close();
 }
}finally{await browser.close();server.close();}
