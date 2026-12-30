import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import {createServer} from 'node:http';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),root=process.cwd(),engine=process.env.PELAK_ENGINE||'chromium';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',STORE='55555555-5555-4555-8555-555555555555',AD='77777777-7777-4777-8777-777777777777',INITIAL='66666666-6666-4666-8666-666666666666';
const store={id:STORE,category:'business',trade_key:'craftshop',name:'گالری هنری نمونه',city:'رشت',neighborhood:'گلسار',description:'تابلوهای هنری دست‌ساز و محصولات دکوراتیو؛ برای مشاهده محصولات، آگهی‌های فروشگاه را ببینید.',contact_phone:'+989120000000',avatar_path:STORE+'/'+A+'.jpg',published_at:'2026-12-25T00:00:00Z'};
const listing={id:AD,category:'services',intent:'offer',title:'تابلوی نقاشی نمونه',city:'رشت',storefront_id:STORE,photo_paths:[AD+'/'+A+'.jpg'],amount_toman:1500000,published_at:'2026-12-25T00:00:00Z',expires_at:null,details:{}};
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.jpg':'image/jpeg'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/fixture'){res.setHeader('content-type',mime['.html']);return res.end('<html dir="rtl" lang="fa"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/pelak-font.css"><style>body{margin:8px;color:#10233f;font-family:Vazirmatn,Tahoma,sans-serif;background:#f7f9fc}main{max-width:760px;margin:auto}</style><body><main id="root"></main></body></html>');}if(u.pathname==='/sample-art.svg'||u.pathname==='/sample-initial.svg'){res.setHeader('content-type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#192b3c"/><rect x="18" y="18" width="264" height="264" fill="#eee7d6"/><path d="M75 240C110 75 216 85 215 210S45 210 88 110" fill="none" stroke="#667b67" stroke-width="12"/><circle cx="150" cy="142" r="44" fill="#c59f70"/></svg>');}const f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME,args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
try{for(const width of (process.env.QA_WIDTHS||'320,390,1365').split(',').map(Number)){
 const p=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:\/\//,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await p.goto(origin+'/fixture');await p.evaluate(async ({store,listing,A,B,INITIAL})=>{
  const ok=data=>({data,error:null}),calls=[];window.calls=calls;window.actor=A;window.enabled=true;window.shareCalls=[];
  Object.defineProperty(navigator,'share',{value:async d=>window.shareCalls.push(d),configurable:true});
  const votes=new Map(),bookmarks=new Set(),comments=[];const authCallbacks=new Set();
  const id=(key,actor)=>key+':'+actor;
  const db={auth:{getSession:async()=>ok({session:window.actor?{user:{id:window.actor}}:null}),getUser:async()=>ok({user:window.actor?{id:window.actor}:null}),onAuthStateChange:fn=>{authCallbacks.add(fn);queueMicrotask(()=>fn('INITIAL_SESSION',window.actor?{user:{id:window.actor}}:null));return {data:{subscription:{unsubscribe(){authCallbacks.delete(fn);}}}};}},
   storage:{from(){return {createSignedUrl:async p=>ok({signedUrl:p===INITIAL+'/initial.jpg'?'/sample-initial.svg':'/sample-art.svg'}),getPublicUrl:()=>({data:{publicUrl:'/sample-art.svg'}})}}},
   async rpc(name,args={}){
    const act=args.p_action,d=args.p_data||{};calls.push({name,act,d});
    if(name==='pelak_storefront_social_api_v1'){
     if(act==='status')return ok({enabled:window.enabled});
     const key=d.target_kind+':'+d.target_key,who=id(key,window.actor);
     if(act==='stats')return ok({likes:[...votes].filter(([k,v])=>k.startsWith(key+':')&&v===1).length,dislikes:[...votes].filter(([k,v])=>k.startsWith(key+':')&&v===-1).length,comments:comments.filter(x=>x.key===key).length,my_vote:votes.get(who)||0,bookmarked:bookmarks.has(who),is_owner:false});
     if(act==='vote'){votes.set(who,d.vote);return ok({ok:true});}
     if(act==='bookmark'){if(d.saved)bookmarks.add(who);else bookmarks.delete(who);return ok({saved:d.saved});}
     if(act==='comments')return ok(comments.filter(x=>x.key===key&&!d.parent_id).map(x=>({...x,is_mine:x.actor===window.actor})));
     if(act==='post'){comments.push({key,actor:window.actor,id:'88888888-8888-4888-8888-888888888888',body:d.body,created_at:new Date().toISOString(),display_name:'کاربر آزمایشی',likes:0,replies:0});return ok({ok:true});}
     return ok({ok:true});
    }
    if(name==='pelak_storefront_avatar_ready_v1')return ok(true);
    if(name==='pelak_category_social_api_v1'){if(act==='stats'&&d.listing_id===INITIAL){window.initialStatsRequested=true;await window.initialStatsGate;}if(act==='status')return ok({enabled:true});if(act==='stats')return ok({likes:0,dislikes:0,comments:0,my_vote:0,bookmarked:false,is_owner:false});}
    if(name==='pelak_search_storefronts_v1')return ok([store]);return ok(false);
   },from(table){let columns='';const q={select(c){columns=c;return q;},eq(){return q;},or(){return q;},in(){return q;},not(){return q;},order(){return q;},ilike(){return q;},limit(n){return n===0?Promise.resolve({data:[],status:200}):q;},maybeSingle(){if(columns.includes('public_latitude'))return Promise.resolve(ok({city:store.city,public_latitude:37.28,public_longitude:49.58}));return Promise.resolve(ok(store));},range(){if(table==='pelak_public_category_storefronts')return Promise.resolve(ok([store]));if(columns==='id,storefront_id')return Promise.resolve({count:1,data:[{id:listing.id,storefront_id:store.id}]});return Promise.resolve(ok([listing]));}};return q;}};
  window.switchActor=x=>{window.actor=x;for(const cb of authCallbacks)cb(x?'SIGNED_IN':'SIGNED_OUT',x?{user:{id:x}}:null);};
  await import('/staging/category-listings/pelak-category-social.mjs');const {mountStorefrontDirectory}=await import('/staging/category-listings/pelak-storefronts.mjs');window.disposeDirectory=mountStorefrontDirectory(document.querySelector('#root'),db,{category:'business'});
  window.openInitialListingFixture=async()=>{window.disposeDirectory?.();const {createCategoryCard}=await import('/staging/category-listings/pelak-category-card.mjs');window.initialStatsGate=new Promise(r=>{window.releaseInitialStats=r;});const card=createCategoryCard({...listing,id:INITIAL,photo_paths:[INITIAL+'/initial.jpg']},{db,prime:true});document.querySelector('#root').append(card.node);window.disposeDirectory=()=>{card.dispose();card.node.remove();};};
  window.openShowroomCardFixture=async()=>{window.disposeDirectory?.();const {createVehicleStoreCard}=await import('/pelak-showroom-profile.mjs');const card=createVehicleStoreCard({slug:'demo-showroom',name:'نمایشگاه نمونه',city:'رشت',cars:1,verified:true},{db,avatarURL:location.origin+'/sample-art.svg'});document.querySelector('#root').append(card);window.disposeDirectory=()=>{card.__pelakDisposeStoreCard?.();card.remove();};};
  window.openShowroomFixture=async()=>{window.disposeDirectory?.();const {mountVehicleStoreProfile}=await import('/pelak-showroom-profile.mjs');const row={slug:'demo-showroom',name:'نمایشگاه نمونه',city:'رشت',phone:'09120000000',bio:'نمایشگاه نمونه خودرو',map:'https://example.invalid/map',cars:1,verified:true};const profile=mountVehicleStoreProfile(row,{db,avatarURL:location.origin+'/sample-art.svg'});document.querySelector('#root').append(profile.node);window.disposeDirectory=()=>{profile.dispose();profile.node.remove();};};
 },{store,listing,A,B,INITIAL});
 const card=p.locator('.pelak-category-card--store'),cardbar=card.locator('.pelak-store-card-social');
 await cardbar.locator('[data-action=like]').waitFor({state:'visible'});
 const icons=await cardbar.evaluate(e=>[...e.querySelectorAll('button')].map(b=>({label:b.getAttribute('aria-label'),x:Math.round(b.getBoundingClientRect().x),y:Math.round(b.getBoundingClientRect().y),w:Math.round(b.getBoundingClientRect().width),icon:Math.round(b.querySelector('svg').getBoundingClientRect().width)})).sort((a,b)=>a.x-b.x));
 assert.deepEqual(icons.map(x=>x.label),['پسندیدن','نپسندیدن','دیدگاه‌ها','اشتراک‌گذاری','نشان فروشگاه']);
 assert.ok(icons.every(x=>x.w>=44&&x.icon===21),JSON.stringify(icons));assert.equal(new Set(icons.map(x=>x.y)).size,1,JSON.stringify(icons));
 assert.equal(await card.locator('.pelak-shared-card-social button[aria-label="اشتراک‌گذاری"]:visible').count(),1);
 assert.equal(await card.locator('.pelak-shared-card-footer').evaluate(n=>new Set([...n.children].map(c=>Math.round(c.getBoundingClientRect().top))).size),width>350?1:2);
 await cardbar.getByRole('button',{name:'دیدگاه‌ها'}).click();await p.locator('.ps-sheet').waitFor();await p.locator('.ps-close').click();
 await cardbar.getByRole('button',{name:'اشتراک‌گذاری'}).click();assert.ok(await p.evaluate(()=>shareCalls.at(-1).url.includes('/market/shop/')));
 await cardbar.getByRole('button',{name:'پسندیدن',exact:true}).click();await p.waitForFunction(()=>document.querySelector('.pelak-store-card-social [data-action=like]')?.getAttribute('aria-pressed')==='true');
 await cardbar.getByRole('button',{name:'پسندیدن',exact:true}).click();await p.waitForFunction(()=>document.querySelector('.pelak-store-card-social [data-action=like]')?.getAttribute('aria-pressed')==='false');
 await cardbar.getByRole('button',{name:'نشان فروشگاه'}).click();await p.waitForFunction(()=>document.querySelector('.pelak-store-card-social [aria-label="نشان فروشگاه"]')?.getAttribute('aria-pressed')==='true');
 await cardbar.getByRole('button',{name:'نشان فروشگاه'}).click();await p.waitForFunction(()=>document.querySelector('.pelak-store-card-social [aria-label="نشان فروشگاه"]')?.getAttribute('aria-pressed')==='false');
 if(process.env.PELAK_PREVIEW_DIR)await p.screenshot({path:path.join(process.env.PELAK_PREVIEW_DIR,'store-card-'+width+'.png')});
 await p.evaluate(()=>{shareCalls.length=0;});
 await p.getByRole('button',{name:'مشاهدهٔ فروشگاه',exact:true}).click();
 assert.equal(await p.locator('.pelak-storefront-directory-head').isVisible(),false);
 const profile=p.locator('.pelak-store-profile'),bar=profile.locator('.pelak-store-socialbar');await bar.waitFor({state:'visible'});
 assert.equal(await profile.locator('a[href="tel:+989120000000"]').count(),1);assert.equal(await profile.locator('a[href="sms:+989120000000"]').count(),1);await profile.locator('.pelak-map-launch').waitFor();
 const shape=await bar.evaluate(e=>[...e.querySelectorAll('button')].map(b=>({label:b.getAttribute('aria-label'),x:Math.round(b.getBoundingClientRect().x),w:Math.round(b.getBoundingClientRect().width),icon:Math.round(b.querySelector('svg').getBoundingClientRect().width)})).sort((a,b)=>a.x-b.x));
 assert.deepEqual(shape.map(x=>x.label),['پسندیدن','نپسندیدن','دیدگاه‌ها','اشتراک‌گذاری','نشان فروشگاه']);assert.ok(shape.every(x=>x.w>=44&&x.icon===21),JSON.stringify(shape));
 assert.equal(await profile.locator('.pelak-store-share-fallback').isVisible(),false);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await bar.getByRole('button',{name:'پسندیدن',exact:true}).click();await p.waitForFunction(()=>document.querySelector('.pelak-store-profile .pelak-store-socialbar [data-action=like]')?.getAttribute('aria-pressed')==='true');
 await bar.getByRole('button',{name:'نشان فروشگاه'}).click();await p.waitForFunction(()=>document.querySelector('.pelak-store-profile .pelak-store-socialbar [aria-label="نشان فروشگاه"]')?.getAttribute('aria-pressed')==='true');
 await bar.getByRole('button',{name:'اشتراک‌گذاری'}).click();assert.equal(await p.evaluate(()=>shareCalls[0].url.includes('/market/shop/')),true);
 await bar.getByRole('button',{name:'دیدگاه‌ها'}).click();const dialog=p.locator('.ps-sheet');await dialog.waitFor();const close=dialog.getByRole('button',{name:'بستن',exact:true});assert.equal(await close.textContent(),'بستن');assert.ok(await close.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>=72&&r.height>=44&&s.color==='rgb(180, 35, 24)'&&parseFloat(s.fontSize)>=15;}));await dialog.locator('input').fill('دیدگاه آزمایشی');await dialog.locator('.ps-send').click();await dialog.getByText('دیدگاه آزمایشی',{exact:true}).waitFor();await dialog.locator('.ps-close').click();
 assert.ok(await p.evaluate(()=>calls.filter(x=>x.name==='pelak_storefront_social_api_v1'&&['vote','bookmark','post'].includes(x.act)).every(x=>x.d.target_kind==='store'&&x.d.target_key&&!( 'listing_id' in x.d))));
 if(process.env.PELAK_PREVIEW_DIR)await p.screenshot({path:path.join(process.env.PELAK_PREVIEW_DIR,'store-profile-'+width+'.png')});
 await p.evaluate(B=>switchActor(B),B);await p.waitForFunction(()=>document.querySelector('.pelak-store-profile .pelak-store-socialbar [aria-label="نشان فروشگاه"]')?.getAttribute('aria-pressed')==='false');assert.equal(await bar.getByRole('button',{name:'پسندیدن',exact:true}).getAttribute('aria-pressed'),'false');
 await p.evaluate(()=>openShowroomCardFixture());const showCard=p.locator('.pelak-vehicle-store-card');await showCard.locator('.pelak-store-card-social [data-action=like]').waitFor();assert.equal(await showCard.locator('.pelak-shared-card-social button:visible').count(),5);
 await showCard.getByRole('button',{name:'نشان فروشگاه'}).click();await p.waitForFunction(()=>document.querySelector('.pelak-vehicle-store-card [aria-label="نشان فروشگاه"]')?.getAttribute('aria-pressed')==='true');
 assert.ok(await p.evaluate(()=>calls.some(c=>c.name==='pelak_storefront_social_api_v1'&&c.act==='bookmark'&&c.d.target_kind==='showroom'&&c.d.target_key==='demo-showroom')));
 await showCard.getByRole('button',{name:'نشان فروشگاه'}).click();await p.waitForFunction(()=>document.querySelector('.pelak-vehicle-store-card [aria-label="نشان فروشگاه"]')?.getAttribute('aria-pressed')==='false');
 await p.evaluate(()=>openShowroomFixture());const show=p.locator('.pelak-showroom-profile.pelak-store-profile');await show.locator('.pelak-store-socialbar').waitFor({state:'visible'});assert.equal(await show.locator('a[href="sms:09120000000"]').count(),1);assert.equal(await show.locator('.pelak-store-socialbar [data-action=like]').getAttribute('aria-pressed'),'false');
 if(process.env.PELAK_PREVIEW_DIR)await p.screenshot({path:path.join(process.env.PELAK_PREVIEW_DIR,'showroom-social-'+width+'.png')});
 await p.evaluate(()=>{window.enabled=false;switchActor(null);});await show.locator('.pelak-store-share-fallback').waitFor({state:'visible'});assert.equal(await show.locator('.pelak-store-socialbar').isVisible(),false);
 // A fresh listing and URL prevent an earlier storefront photo from satisfying this check from memory.
 // Hold both actual asynchronous requests until the pending DOM is inspected; no sleep-based visibility race.
 let releasePhoto,observePhoto;const photoGate=new Promise(resolve=>{releasePhoto=resolve;});
 const photoRequested=new Promise(resolve=>{observePhoto=resolve;});
 await p.route('**/sample-initial.svg',async r=>{observePhoto();await photoGate;await r.continue();});
 await p.evaluate(()=>openInitialListingFixture());
 const firstMedia=p.locator('.pelak-category-card-media');
 const firstRow=p.locator('.pelak-shared-card-social');
 const position=row=>row.evaluate(e=>[...e.querySelectorAll('button,.pelak-social-reserved')].filter(n=>n.getClientRects().length).map(n=>{const b=n.getBoundingClientRect(),svg=n.querySelector('svg'),r=svg?.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),iconX:Math.round(r?.x),iconY:Math.round(r?.y),iconW:Math.round(r?.width),iconH:Math.round(r?.height)};}).sort((a,b)=>a.x-b.x));
 let firstGeometry;
 try{
  let timeout;try{await Promise.race([photoRequested,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('fresh initial photo request not observed')),10000);})]);}finally{clearTimeout(timeout);}
  await p.waitForFunction(()=>window.initialStatsRequested===true);
  await firstMedia.locator('.pelak-category-card-fallback').waitFor({state:'attached'});
  const before=await firstMedia.evaluate(n=>({pending:n.classList.contains('pelak-initial-photo-pending'),fallback:getComputedStyle(n.querySelector('.pelak-category-card-fallback')).visibility,loaded:[...n.querySelectorAll('img:not([hidden])')].some(i=>i.naturalWidth>0)}));
  assert.deepEqual(before,{pending:true,fallback:'hidden',loaded:false});
  assert.equal(await p.locator('.pelak-social-reserved').count(),4);
  firstGeometry=await position(firstRow);assert.equal(firstGeometry.length,5);assert.equal(new Set(firstGeometry.map(r=>r.y)).size,1);
 }finally{releasePhoto();await p.evaluate(()=>window.releaseInitialStats?.());}
 await p.waitForFunction(()=>{const n=document.querySelector('.pelak-category-card-media img:not([hidden])');return n?.naturalWidth>0;});
 assert.equal(await firstMedia.evaluate(n=>n.classList.contains('pelak-initial-photo-pending')),false);
 await p.locator('.pelak-category-card .ps-reaction[data-action=like]').waitFor();await p.waitForFunction(()=>!document.querySelector('.pelak-social-reserved'));
 const afterGeometry=await position(firstRow);assert.deepEqual(afterGeometry,firstGeometry,'all five actual SVG/44px targets must replace pending glyphs without moving');console.log(JSON.stringify({width,before:firstGeometry,after:afterGeometry}));
 // Verify count width changes cannot move any button or icon; exact counts remain in the DOM.
 await firstRow.evaluate(e=>{[...e.querySelectorAll('.ps-action-count')].forEach((n,i)=>n.textContent=['۱۲۳٬۴۵۶','۹٬۹۹۹','۰'][i]);});
 assert.deepEqual(await position(firstRow),firstGeometry,'large count changes must not move any slot');
 assert.deepEqual(errors,[]);await p.close();console.log(width,JSON.stringify(shape),'store & showroom real adapter browser flow, two accounts, off-gate, SMS/map and scroll width PASS');
}}finally{await browser.close();server.close();}

