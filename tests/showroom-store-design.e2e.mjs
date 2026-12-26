import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import path from 'node:path';import {createServer} from 'node:http';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',root=process.cwd();
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');const f=path.resolve(root,'.'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME,args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
const rows=[{slug:'fixture-one',name:'نمایشگاه نمونه اول',city:'رشت',cars:2,verified:true},{slug:'fixture-two',name:'نمایشگاه دوم',city:'کرج',cars:0,verified:false}];
try{for(const width of (process.env.QA_WIDTHS||'320,390,1365').split(',').map(Number)){
 const p=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});let directoryCalls=0;
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(u.pathname.endsWith('/rpc/pelak_public_showroom_directory')){directoryCalls++;return r.fulfill({json:rows,headers:{'access-control-allow-origin':'*'}});}return r.abort();});
 await p.goto(origin+'/showrooms/');const first=p.locator('.pelak-vehicle-store-card').first();await first.waitFor();
 assert.equal(await p.locator('.pelak-vehicle-store-card').count(),2);assert.equal(directoryCalls,1);assert.match(await first.innerText(),/نمایشگاه خودرو/);
 const geometry=await first.evaluate(e=>{const media=e.querySelector('.pelak-vehicle-store-media'),share=e.querySelector('.pelak-store-share');return {card:e.getBoundingClientRect().width,media:media.getBoundingClientRect().width,share:share.getBoundingClientRect().width,radius:getComputedStyle(e).borderRadius,overflow:document.documentElement.scrollWidth>innerWidth};});
 assert.ok(Math.abs(geometry.media/geometry.card-.4)<.02);assert.ok(geometry.share>=44);assert.equal(geometry.radius,'16px');assert.equal(geometry.overflow,false);
 if(width===390)assert.ok(Math.abs(geometry.card-374)<=3,JSON.stringify(geometry));
 await p.getByLabel('جستجوی نمایشگاه به نام یا شهر').fill('کرج');assert.equal(await p.locator('.pelak-vehicle-store-card:visible').count(),1);await p.getByLabel('جستجوی نمایشگاه به نام یا شهر').fill('');
 const href=await first.locator('.pelak-vehicle-store-open').getAttribute('href');assert.equal(href,'/?showroom=fixture-one');await first.locator('.pelak-vehicle-store-open').click();
 await p.waitForFunction(()=>typeof window.pelakShowFreeShowroom==='function');
 await p.evaluate(()=>{const ok=data=>({data,error:null});const profile={slug:'fixture-one',name:'نمایشگاه نمونه اول',city:'رشت',cars:2,verified:true,phone:'09120000000',bio:'معرفی نمایشگاه آزمایشی '.repeat(18),address:'رشت، نمونه',map:'https://example.invalid/map',listings:[]};const calls=[];db={rpc:async(name,params)=>{calls.push(name);if(name==='pelak_free_showroom_public')return ok(profile);if(name==='pelak_showroom_listings_v1')return ok({total:2,items:[{id:'00000000-0000-4000-8000-000000000001',title:'خودرو نمونه',created_at:'2026-01-01',price:1234,currency:'IRR',city:'رشت'}]});return ok([]);},auth:{getUser:async()=>ok({user:null}),getSession:async()=>ok({session:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:()=>{const q=new Proxy({then:(a,b)=>Promise.resolve(ok([])).then(a,b)},{get(t,k){return k==='then'?t.then:()=>q}});return q;},storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:'https://example.invalid/picture.jpg'}})})}};window.fixtureShowroomCalls=calls;});
 await p.evaluate(()=>window.pelakShowFreeShowroom('fixture-one'));const profile=p.locator('.pelak-showroom-profile');await profile.waitFor();
 assert.match(await profile.innerText(),/نمایشگاه خودرو/);assert.match(await profile.innerText(),/رشت/);assert.match(await profile.innerText(),/تأییدشده/);
 assert.equal(await profile.locator('a[href="tel:09120000000"]').count(),1);assert.equal(await profile.locator('.pelak-store-profile-actions').locator('a,button').count(),3);
 const avatar=await profile.locator('.pelak-store-profile-avatar').evaluate(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,r:getComputedStyle(e).borderRadius}));assert.deepEqual(avatar,{w:76,h:76,r:'50%'});
 await p.locator('.psr-inventory').waitFor();assert.equal(await p.locator('.psr-inventory .psr-card').count(),1);assert.match(await profile.locator('.pelak-store-count').innerText(),/۲ آگهی فعال/);
 assert.equal(await p.evaluate(()=>fixtureShowroomCalls.includes('pelak_showroom_listings_v1')),true);
 if(process.env.PELAK_PREVIEW_DIR)await p.screenshot({path:path.join(process.env.PELAK_PREVIEW_DIR,'showroom-profile-'+engine+'-'+width+'.png')});
 await p.close();console.log(engine,width,'directory geometry/search, public navigation/profile/real actions/verified/count & inventory fixture PASS');
}}finally{await browser.close();server.close();}
