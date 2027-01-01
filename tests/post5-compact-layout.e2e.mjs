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
  let legacyShop=false;const p=await ctx.newPage(),errors=[],writes=[],avatarSigns=[],cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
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
   } else if(n.endsWith('/pelak_category_public_listings')){const group=u.searchParams.get('category'),intent=u.searchParams.get('intent');if(group?.replaceAll(String.fromCharCode(34),'')==='in.(services,parts)'){json=combinedRows.filter(x=>!intent||intent==='eq.'+x.intent).sort((a,b)=>b.published_at.localeCompare(a.published_at));}else if(group==='eq.services')json=combinedRows.filter(x=>x.category==='services'&&(!intent||intent==='eq.'+x.intent));else if(group==='eq.parts')json=[part];else json=[art];}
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

  await p.goto(origin+'/?pelakCategory=auto',{waitUntil:'domcontentloaded'});
  await p.locator('#carsGrid .car-card').first().waitFor();await p.locator('#pelakRealCategoryTabs button').first().waitFor();
  // The actual pre-wrapper feed loader must not erase the existing brand list.
  // This is the deterministic race: a load started before wrapper installation
  // completes after the brand picker already seeded its canonical options.
  if(width===(engine==='chromium'?320:390)){
   const race=await p.evaluate(async()=>{const make=document.getElementById('makeFilter'),brand='بی‌ام‌و';
    const before=[...make.options].map(o=>o.value);const saved=make.value;
    if(typeof window.qaRawVehicleLoad!=='function')throw Error('Missing original loader fixture');
    const ok=await window.qaRawVehicleLoad();
    return {before,after:[...make.options].map(o=>o.value),selected:make.value,saved,ok};
   });
   assert.equal(race.ok,true,'real original feed load completed');assert.ok(race.before.includes('بی‌ام‌و'),'initial canonical brand options present');
   assert.ok(race.before.every(x=>race.after.includes(x)),JSON.stringify({error:'raw startup load erased canonical options',before:race.before.length,after:race.after.length,missing:race.before.filter(x=>!race.after.includes(x))}));
   assert.equal(race.selected,race.saved);console.log(JSON.stringify({engine,width,earlyLoaderCanonicalBrands:race.before.length,after:race.after.length,preserved:true}));
   if(process.env.QA_BRAND_RACE_ONLY==='1'){await ctx.close();break;}
  }

  const toolbar=p.locator('#pelakSharedSearchToolbar'),toggle=p.locator('#pelakCompactFilterToggle'),loc=toolbar.locator('#pelakLocationBar .pelak-location-trigger');
  await loc.waitFor();assert.equal(await toolbar.locator('#pelakQuickQuery').count(),1);await p.waitForTimeout(500);assert.equal(await toggle.locator('[data-pelak-filter-count]').isVisible(),false,'no active filters at launch');assert.equal(await p.locator('#countryFilter').inputValue(),'','no implicit country search');assert.equal(await p.locator('#currencyFilter').inputValue(),'','no implicit currency search');
  const tabs=p.locator('#pelakRealCategoryTabs');assert.equal(await tabs.locator('button').count(),6);
  const tabLayout=await tabs.evaluate(e=>({display:getComputedStyle(e).display,scroll:e.scrollWidth,client:e.clientWidth,items:[...e.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return [r.left,r.right,r.width,r.height];})}));
  assert.equal(tabLayout.display,'grid');assert.ok(tabLayout.scroll<=tabLayout.client+1);assert.ok(tabLayout.items.every(x=>x[0]>=0&&x[1]<=width+1&&x[2]>0));
  assert.equal(await p.locator('#pelakIntroLink').count(),0);assert.equal(await p.locator('#pelakMenuItems a[data-target=about]').getAttribute('href'),'/about/');
  assert.equal(await p.locator('#pelakApprovedTools [data-pelak-view=search]').isVisible(),false);
  assert.equal(await p.locator('body>#pelakVehicleSubtabs').isVisible(),false);
  const referencePill=p.locator('#pelakShowroomTrack a').first();await referencePill.waitFor({state:'visible'});const reference=await referencePill.evaluate(a=>{const r=a.getBoundingClientRect(),avatar=a.querySelector('.pelak-showroom-avatar'),c=getComputedStyle(a);return {w:r.width,h:r.height,avatar:avatar.getBoundingClientRect().width,round:getComputedStyle(avatar).borderRadius,radius:c.borderRadius,font:c.fontSize};});
  const saveShot=async(name)=>{if(process.env.PELAK_PREVIEW_DIR&&(width===390||width===1280))await p.screenshot({path:process.env.PELAK_PREVIEW_DIR+'/'+name+'-'+engine+'-'+width+(pwa?'-pwa':'')+'.png'});};
  await p.evaluate(()=>scrollTo(0,0));await saveShot('post5-tabs');
  await toggle.click();const d=p.locator('#pelakVehicleFilterDialog');await d.waitFor({state:'visible'});
  const brand=d.getByRole('combobox',{name:'جست‌وجوی برند، مدل یا تیپ در همین فیلد',exact:true});await brand.waitFor();assert.equal(await brand.getAttribute('aria-expanded'),'false');await d.locator('#pelakOpenBrandPicker').click();await d.locator('#pelakBrandInlineSuggestions [role=option]').first().waitFor();assert.ok(await d.locator('#pelakBrandInlineSuggestions [role=option]').count()>100);await brand.fill('بی ام');assert.equal(await d.locator('#makeFilter').inputValue(),'');assert.equal(await d.locator('#pelakBrandInlineSuggestions button:has(.pelak-suggestion-path:text-is("تویوتا"))').count(),0,'typing replaces the full list synchronously; a stale option must not be tappable');await brand.fill('بی ام و');assert.equal(await d.locator('#makeFilter').inputValue(),'بی‌ام‌و');assert.equal(await brand.getAttribute('aria-expanded'),'false');await d.getByRole('combobox',{name:'جست‌وجو در مدل خودرو',exact:true}).waitFor();await p.waitForTimeout(150);assert.ok(await toggle.locator('[data-pelak-filter-count]').isVisible());await d.locator('#countryFilter').selectOption('ایران');assert.equal(await d.locator('#currencyFilter').inputValue(),'IRR','manual country selection recommends currency');
  await saveShot('post5-vehicle-filters');await d.getByRole('button',{name:'پاک کردن همه'}).click();assert.equal(await d.locator('#makeFilter').inputValue(),'');assert.equal(await brand.inputValue(),'');assert.equal(await d.locator('#countryFilter').inputValue(),'');assert.equal(await d.locator('#currencyFilter').inputValue(),'');
  await d.getByRole('button',{name:'نمایش آگهی‌ها'}).click();await d.waitFor({state:'detached'});
  // Location stays next to search before/after geographic selection; no duplicated location row.
  await loc.click();const geo=p.locator('#pelakLocationDialog');await geo.getByLabel('استان',{exact:true}).selectOption('گیلان');await geo.getByLabel('شهر',{exact:true}).selectOption('رشت');
  await geo.getByRole('button',{name:'انتخاب محله یا روی نقشه'}).click();await geo.locator('.pelak-geo-map').waitFor();
  await geo.locator('[data-map-name="گلسار"]').click();await geo.getByLabel('شعاع جستجو',{exact:true}).selectOption('5');await geo.getByRole('button',{name:'نمایش آگهی‌ها'}).click();
  assert.equal(await p.evaluate(()=>PelakLocation.get().city),'رشت');assert.equal(await loc.locator('span').textContent(),'رشت');
  await p.locator('#pelakRealCategoryTabs [data-category=all]').click();
  const all=p.locator('.pelak-unified-ad-feed');await all.locator('[data-pelak-all-id]').first().waitFor();
  await toolbar.locator('#pelakQuickQuery').fill('نقاشی');
  // Wait for the matching replacement feed, not a row from the pre-search feed.
  await p.waitForFunction(()=>{const root=document.querySelector('.pelak-unified-ad-feed');return root&&[...root.querySelectorAll('[data-pelak-all-id] h3')].some(h=>h.textContent.trim()==='نقاشی آزمایشی')&&document.querySelector('.pelak-all-search-input')?.value==='نقاشی';});
  assert.equal(await all.getByText('نقاشی آزمایشی',{exact:true}).count(),1);
  assert.equal(await p.locator('.pelak-all-search-input').inputValue(),'نقاشی');assert.equal(await p.locator('.pelak-all-search-input').isVisible(),false);
  await p.locator('#pelakRealCategoryTabs [data-category=services]').click();
  const defaultMarket=p.locator('#pelakRealCategoryHost');await defaultMarket.getByText('نقاشی آزمایشی',{exact:true}).waitFor();assert.equal(await defaultMarket.getByText('نقاشی آزمایشی',{exact:true}).count(),1);assert.equal(await defaultMarket.locator('.pelak-category-card--listing').count(),4);for(const row of combinedRows)assert.equal(await defaultMarket.getByText(row.title,{exact:true}).count(),1);assert.deepEqual(await defaultMarket.locator('.pelak-category-card--listing h3').allTextContents(),combinedRows.map(row=>row.title));await saveShot('stage76-market-default');assert.equal(await defaultMarket.locator('[data-market-subgroup=all]').getAttribute('aria-pressed'),'true');
  if(width===390&&!pwa){const pill=defaultMarket.locator('.pelak-real-store-pill'),image=pill.locator('img');await image.waitFor({state:'visible'});const current=await pill.evaluate(a=>{const r=a.getBoundingClientRect(),avatar=a.querySelector('.pelak-real-store-avatar'),c=getComputedStyle(a);return {w:r.width,h:r.height,avatar:avatar.getBoundingClientRect().width,round:getComputedStyle(avatar).borderRadius,radius:c.borderRadius,font:c.fontSize,city:a.querySelector('small')?.textContent};});assert.ok(Math.abs(current.w-reference.w)<=3,JSON.stringify({reference,current}));assert.equal(current.h,reference.h);assert.equal(current.avatar,reference.avatar);assert.equal(current.round,reference.round);assert.equal(current.radius,reference.radius);assert.equal(current.font,reference.font);assert.equal(current.city,'رشت');assert.match(await image.getAttribute('src'),/pelak-storefront-avatars/);assert.ok((await image.getAttribute('src')).includes(shop.id));assert.equal(await pill.count(),1);const before=await p.evaluate(()=>qaStoreTicks),signs=avatarSigns.length;await p.waitForFunction(n=>qaStoreTicks>n,before,{timeout:8500});assert.equal(avatarSigns.length,signs,'single merchant keeps rotating without another avatar signing request');assert.equal(await image.isVisible(),true);await saveShot('stage76-merchant-avatar-ticker');}
  await toggle.click();
  const goods=p.locator('[data-market-subgroup=goods]'),filter=p.locator('#pelakDedicatedFilterDialog');await filter.locator('.pelak-dedicated-group').filter({has:goods}).locator('select').selectOption({label:'فروش کالا و محصولات'});await defaultMarket.getByText('نقاشی آزمایشی',{exact:true}).waitFor();assert.equal(await defaultMarket.locator('.pelak-category-card--listing').count(),1);assert.equal(await defaultMarket.getByText('خدمت آزمایشی',{exact:true}).count(),0);assert.equal(await defaultMarket.getByText('قطعه آزمایشی',{exact:true}).count(),0);
  await saveShot('post5-category-filters');await p.locator('#pelakDedicatedFilterDialog').getByRole('button',{name:'نمایش آگهی‌ها'}).click();
  assert.equal(await goods.isVisible(),false);await p.locator('#pelakRealCategoryHost .pelak-category-card--listing').first().scrollIntoViewIfNeeded();
  await p.waitForTimeout(500);await saveShot('post5-unified-card');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  if(width===390&&!pwa){
   const pill=defaultMarket.locator('.pelak-real-store-pill');const pathBefore=await pill.locator('img').getAttribute('src');await pill.click();await p.waitForURL(u=>u.pathname==='/businesses/'&&u.searchParams.get('store')===shop.id);const profilePhoto=p.locator('#category-content .pelak-store-profile-avatar img');await profilePhoto.waitFor({state:'visible'});assert.equal(new URL(await profilePhoto.getAttribute('src')).pathname,new URL(pathBefore).pathname,'same profile photo in ticker and storefront');await saveShot('stage76-merchant-avatar-profile');
   legacyShop=true;await p.goto(origin+'/',{waitUntil:'domcontentloaded'});await p.locator('#pelakRealCategoryTabs [data-category=services]').click();await defaultMarket.locator('.pelak-real-store-pill').waitFor({state:'visible'});assert.match(await defaultMarket.locator('.pelak-real-store-pill').innerText(),/فروشگاه آزمایشی/);assert.equal(await defaultMarket.locator('.pelak-real-store-pill img').isVisible(),false);assert.equal(await defaultMarket.locator('.pelak-real-store-pill svg').isVisible(),true);legacyShop=false;
   await p.goto(origin+'/services/?section=goods',{waitUntil:'domcontentloaded'});
   const stand=p.locator('#pelakStandaloneToolbar');await stand.locator('input').waitFor();
   await p.locator('#category-content .pelak-category-card--listing').first().waitFor();
   assert.equal(await stand.locator('#pelakLocationBar').count(),1);
   assert.equal(await p.locator('nav.tabs>a').count(),6);
   await stand.getByRole('button',{name:/فیلترها/}).click();await p.locator('#pelakDedicatedFilterDialog .pelak-dedicated-group').filter({has:p.locator('[data-market-subgroup=goods]')}).locator('select').waitFor({state:'visible'});
   await p.locator('#pelakDedicatedFilterDialog').getByRole('button',{name:'نمایش آگهی‌ها'}).click();
   await p.goto(origin+'/?pelakView=search',{waitUntil:'domcontentloaded'});await p.locator('#pelakVehicleFilterDialog').waitFor({state:'visible'});await p.locator('#pelakVehicleFilterDialog').getByRole('button',{name:'بستن'}).click();
   await p.goto(origin+'/?pelakGeo=1',{waitUntil:'domcontentloaded'});await p.locator('#pelakLocationDialog').waitFor({state:'visible'});await p.locator('#pelakLocationDialog').getByRole('button',{name:'بستن',exact:true}).click();
  }
  console.log(JSON.stringify({engine,width,pwa,tabs:6,compactFilter:true,brandReset:true,location:true,unifiedSearch:true,mergedGoods:true,noOverflow:true,errors:0}));
  await ctx.close();
 }
}finally{await browser.close();server.close();}
