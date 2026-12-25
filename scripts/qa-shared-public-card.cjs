/* Controlled browser A/B, no live writes. Optional real public photo fixtures, no tokens or personal metadata. */
const {chromium,firefox,webkit}=require(process.env.PELAK_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const root=process.cwd(),base=process.env.PELAK_CARD_BASELINE_DIR,fixture=process.env.PELAK_CARD_PHOTOS,engine=process.env.PELAK_ENGINE||'chromium',out=process.env.PELAK_CARD_OUTPUT||'/tmp/card-review-output';
const id=n=>'11111111-2222-4333-8444-'+String(n).padStart(12,'0'),date='2026-12-23T00:00:00Z',wait=n=>new Promise(r=>setTimeout(r,n));
fs.mkdirSync(out,{recursive:true});
const car=n=>({id:id(n),user_id:id(100+n),listing_status:'published',expires_at:'2099-01-01T00:00:00Z',created_at:date,published_at:date,title:'خودرو نمونه '+n,make:'BMW',model:'320',year:2022,price:200000000,currency:'IRR',city:'رشت',country:'ایران',vehicle_status:'ready',description:'توضیحات آزمایشی',mileage_km:12000,image_paths:[id(n)+'/one.jpg',id(n)+'/two.jpg']});
const art={id:id(90),category:'services',intent:'offer',title:'نمونه آگهی نقاشی',city:'رشت',details:JSON.stringify({'رستهٔ شغلی':'craftshop','شرح خدمات':'تابلوی نقاشی','محدودهٔ خدمت':'گیلان'}),amount_toman:20000,photo_paths:[id(90)+'/one.jpg',id(90)+'/two.jpg'],published_at:'2026-12-24T00:00:00Z',expires_at:'2099-01-01T00:00:00Z',storefront_id:null};
const cars=Array.from({length:72},(_,i)=>car(i+1));
let variant='candidate';
const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'),relative=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;let f=path.resolve(root,'.'+relative);
 if(!f.startsWith(root+'/'))throw Error();
 const old=base&&path.resolve(base,'.'+relative);if(variant==='baseline'&&old&&fs.existsSync(old))f=old;
 const type={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream';let bytes=fs.readFileSync(f);await wait(relative==='/index.html'?180:100);const compress=/text\/|javascript|json/.test(type);if(compress)bytes=zlib.gzipSync(bytes);res.writeHead(200,{'content-type':type,'cache-control':'max-age=120',...(compress?{'content-encoding':'gzip'}:{})});res.end(bytes);
}catch{res.writeHead(404);res.end()}});
const profile={normal:{sign:110,image:250,feed:300},weak:{sign:260,image:880,feed:500}};
function photo(n){const k=n.includes(id(90))?'product1':n.includes(id(2))?'vehicle2':'vehicle1',frame=n.includes('two.jpg')?2:n.includes('three.jpg')?3:1;
 if(fixture){for(const ext of ['webp','jpg','png']){const f=path.join(fixture,k+'-frame'+frame+'.'+ext);if(fs.existsSync(f))return {body:fs.readFileSync(f),contentType:ext==='webp'?'image/webp':ext==='png'?'image/png':'image/jpeg'};}}
 return {body:'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640"><rect width="480" height="640" fill="'+(['#127567','#b48324','#526197'][frame-1])+'"/><text x="50" y="130" font-size="65" fill="white">'+k+' '+frame+'</text></svg>',contentType:'image/svg+xml'};
}
async function run(browser,origin,label,net,{video=false,standalone=false,record=false}={}){
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true,deviceScaleFactor:1});
 const p=await ctx.newPage(),cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'},errors=[],calls=[],imageReceived=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(25000);
 await p.addInitScript(standalone=>{if(standalone)Object.defineProperty(navigator,'standalone',{value:true});window.qa={lcp:0,cls:0,frames:[],feed:0};window.addEventListener('pelak:public-loaded',()=>qa.feed=performance.now());try{new PerformanceObserver(l=>l.getEntries().forEach(e=>qa.lcp=e.startTime)).observe({type:'largest-contentful-paint',buffered:true})}catch{}try{new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput)qa.cls+=e.value})).observe({type:'layout-shift',buffered:true})}catch{}},standalone);
 await p.route('**/*',async r=>{const req=r.request(),u=new URL(req.url()),n=u.pathname;let b;try{b=req.postDataJSON?.()}catch{};try{
  if(n==='/api/public-feed'){await wait(net.feed);return r.fulfill({json:{v:1,snapshot:date,rows:cars.slice(0,9),hasMore:true}});}
  if(u.origin===origin)return r.continue();if(!u.hostname.endsWith('supabase.co'))return r.abort();if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  if(n.startsWith('/storage/v1/object/sign/')&&req.method()==='POST'){calls.push({kind:'sign',path:n,at:Date.now()});await wait(net.sign);return r.fulfill({json:{signedURL:n.replace('/storage/v1','').replace('/object/sign/',b?.transform?'/render/image/sign/':'/object/sign/')+'?token=qa'},headers:cors});}
  if(n.startsWith('/storage/v1/')&&req.method()==='GET'){calls.push({kind:'image',path:n,at:Date.now()});const img=photo(n);await wait(net.image);imageReceived.push({path:n,at:Date.now()});return r.fulfill({...img,headers:{...cors,'cache-control':'max-age=120'}});}
  let json=[];if(n==='/rest/v1/listings'||n.endsWith('/pelak_search_public_v1')){const filter=u.searchParams.get('id');json=filter?.startsWith('eq.')?cars.filter(x=>x.id===filter.slice(3)):filter?.startsWith('in.')?cars.filter(x=>filter.includes(x.id)):cars.slice(0,10);if(req.headers()['accept']?.includes('vnd.pgrst.object')&&json.length===1)json=json[0];}
  else if(n.endsWith('/pelak_category_public_listings'))json=[art];else if(n.endsWith('/pelak_property_market_ready_v1')||n.endsWith('/pelak_category_safety_ready_v1'))json=true;else if(n.endsWith('/pelak_social_api_v1')||n.endsWith('/pelak_category_social_api_v1')){if(b?.p_action==='status')json={enabled:true};else if(b?.p_action==='stats')json={likes:2,dislikes:1,comments:0,my_vote:0,is_owner:false,bookmarked:false};}
  return r.fulfill({json,headers:cors});
 }catch(e){if(!String(e).includes('closed'))throw e;}});
 await p.goto(origin+'/?pelakCategory=auto',{waitUntil:'domcontentloaded'});
 const first=p.locator('#carsGrid .car-card').first();await first.waitFor();
 const frame=p.locator('#carsGrid .car-card').first().locator('.car-photo');
 await frame.scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>{const e=document.querySelector('#carsGrid .car-card .car-photo img');return e?.complete&&e.naturalWidth&&!e.hidden});
 await wait(net.sign+net.image+1600);
 const perf=await p.evaluate(()=>({...qa,lcp:qa.lcp,cls:qa.cls}));
 const startCallCount=calls.length;
 let frames=[],session=null,screenIndex=0;
 if(record&&engine==='chromium'){session=await ctx.newCDPSession(p);await session.send('Page.enable');session.on('Page.screencastFrame',async e=>{const f=path.join(out,'frame-'+String(screenIndex++).padStart(5,'0')+'.jpg');fs.writeFileSync(f,Buffer.from(e.data,'base64'));frames.push({file:f,t:e.metadata.timestamp??Date.now()/1000});await session.send('Page.screencastFrameAck',{sessionId:e.sessionId}).catch(()=>{});});await session.send('Page.startScreencast',{format:'jpeg',quality:90,maxWidth:390,maxHeight:844,everyNthFrame:1});}
 async function measure(media,dir,target){
  await media.scrollIntoViewIfNeeded();const selector=await media.evaluate(e=>{e.dataset.qaActive='1';return '[data-qa-active="1"]';});const before=await media.evaluate(e=>e.getBoundingClientRect().height);const prepared=await media.getAttribute('data-pelak-prepared-frame');
  const cdp=engine==='chromium'?await ctx.newCDPSession(p):null;
  await p.evaluate(({selector,target})=>{const el=document.querySelector(selector);window.qas={start:0,end:0,gaps:[],old:null,wrong:0};let last=performance.now();el.addEventListener('pointerup',()=>{qas.start=performance.now();},{once:true,capture:true});const loop=()=>{const t=performance.now();if(qas.start){qas.gaps.push(t-last);const img=[...el.querySelectorAll('img')].find(x=>!x.hidden&&x.complete&&x.naturalWidth);const count=el.querySelector('.pelak-photo-count,.pelak-card-count');if(img&&img.src.includes(target)&&count&&count.textContent.includes(target==='two.jpg'?'۲ از':'۱ از')){requestAnimationFrame(()=>{qas.end=performance.now()});return;}if(img&&count?.textContent.includes(target==='two.jpg'?'۲ از':'۱ از'))qas.wrong++;}last=t;if(!qas.end)requestAnimationFrame(loop);};requestAnimationFrame(loop);},{selector,target});
  const box=await media.boundingBox();if(cdp){const x=box.x+box.width*(dir>0?.15:.85),y=box.y+box.height*.45,dx=box.width*.7*(dir>0?1:-1);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=5;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/5,y}]});await wait(12);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  else await media.evaluate((e,dir)=>{const b=e.getBoundingClientRect(),data={bubbles:true,pointerType:'touch',pointerId:41,isPrimary:true,button:0,clientY:b.y+b.height*.45};e.dispatchEvent(new PointerEvent('pointerdown',{...data,clientX:b.x+b.width*(dir>0?.15:.85)}));e.dispatchEvent(new PointerEvent('pointerup',{...data,clientX:b.x+b.width*(dir>0?.85:.15)}));},dir);
  await p.waitForFunction(()=>qas.end>0,null,{timeout:15000});
  const d=await p.evaluate(()=>({latency:Math.round(qas.end-qas.start),wrongFrames:qas.wrong,frameGaps:qas.gaps,maxGap:Math.round(Math.max(...qas.gaps))}));d.preparedBefore=prepared===String(target==='two.jpg'?1:0);d.heightDelta=Math.abs(before-await media.evaluate(e=>e.getBoundingClientRect().height));await media.evaluate(e=>delete e.dataset.qaActive);return d;
 }
 await first.screenshot({path:path.join(out,label+'-car.png')});
 const forward=await measure(frame,1,'two.jpg');await wait(200);const backward=await measure(frame,-1,'one.jpg');await wait(250);
 const swipeCalls=calls.slice(startCallCount).filter(x=>x.path.includes(id(1)));
 if(record){const second=p.locator('#carsGrid .car-card').nth(1),m=second.locator('.car-photo');await m.scrollIntoViewIfNeeded();await p.waitForFunction(()=>{const e=document.querySelectorAll('#carsGrid .car-card')[1]?.querySelector('.car-photo img');return e?.complete&&e.naturalWidth&&!e.hidden});await wait(net.sign+net.image+1600);await second.screenshot({path:path.join(out,label+'-car2.png')});await measure(m,1,'two.jpg');await wait(300);await measure(m,-1,'one.jpg');}
 await p.locator('#pelakRealCategoryTabs [data-category=all]').click();
 const mixed=p.locator('.pelak-unified-ad-feed');await mixed.locator('[data-pelak-all-id]').first().waitFor();
 const painting=mixed.locator('.pelak-category-card--listing').first(),pa=painting.locator('.pelak-category-card-media');await painting.waitFor();await pa.scrollIntoViewIfNeeded();await p.waitForFunction(()=>{const e=document.querySelector('.pelak-unified-ad-feed .pelak-category-card--listing img:not([hidden])');return e?.complete&&e.naturalWidth});await wait(net.sign+net.image+1600);
 await painting.screenshot({path:path.join(out,label+'-art.png')});const catForward=await measure(pa,1,'two.jpg');await wait(200);const catBack=await measure(pa,-1,'one.jpg');await wait(250);
 if(session){await session.send('Page.stopScreencast');await session.detach();fs.writeFileSync(path.join(out,'frames.json'),JSON.stringify(frames));}
 assert.deepEqual(errors,[]);const result={label,profile:net,standalone,lcp:perf.lcp,cls:perf.cls,feed:perf.feed,forward,backward,catForward,catBack,swipeCalls:swipeCalls.map(x=>({kind:x.kind,frame:x.path.split('/').at(-1)})),images:calls.filter(x=>x.kind==='image').length,actualPhotoFixtures:!!fixture};
 console.log(JSON.stringify(result));await ctx.close();return result;
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const pw={chromium,firefox,webkit}[engine],browser=await pw.launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PELAK_CHROME||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});try{const results=[];for(const net of (process.env.PELAK_CARD_RECORD_ONLY?[]:process.env.PELAK_CARD_ONLY_WEAK?['weak']:['normal','weak']))for(const v of (base?['baseline','candidate']:['candidate'])){variant=v;results.push(await run(browser,origin,v+'-'+net,profile[net],{}));}if(process.env.PELAK_CARD_RECORD){variant='candidate';results.push(await run(browser,origin,'candidate-record',profile.normal,{record:true}));}fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
