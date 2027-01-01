import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import path from 'node:path';import {createServer} from 'node:http';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',root=process.cwd();
const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/sample-car.svg'){res.setHeader('content-type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="420" height="260"><rect width="420" height="260" fill="#dbe5ed"/><rect y="181" width="420" height="79" fill="#acbcc7"/><path d="M45 155L80 146 117 91Q126 80 152 80H255Q276 80 302 101L336 143 375 151Q391 156 391 180V195H31V179Q31 161 45 155" fill="#22546b" stroke="#173444" stroke-width="5"/><path d="M122 95H203V140H92ZM215 95H256Q277 99 311 140H215Z" fill="#b7d8e6"/><circle cx="104" cy="191" r="28" fill="#26333c"/><circle cx="104" cy="191" r="12" fill="#bbc7cf"/><circle cx="318" cy="191" r="28" fill="#26333c"/><circle cx="318" cy="191" r="12" fill="#bbc7cf"/></svg>');}const f=path.resolve(root,'.'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME,args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
const rows=[{slug:'fixture-one',name:'نمایشگاه نمونه اول',city:'رشت',cars:2,verified:true},{slug:'fixture-two',name:'نمایشگاه دوم',city:'کرج',cars:0,verified:false}];
try{for(const width of (process.env.QA_WIDTHS||'320,390,1365').split(',').map(Number)){
 const p=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});let directoryCalls=0;const fixtureShowroomCalls=[];
 await p.route('**/*',r=>{const u=new URL(r.request().url()),req=r.request(),cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
  if(u.origin===origin)return r.continue();
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  const result=json=>r.fulfill({json,headers:cors}),rpc=u.pathname.split('/').at(-1);
  if(u.pathname.includes('/rest/v1/rpc/'))fixtureShowroomCalls.push(rpc);
  if(rpc==='pelak_free_showroom_public')return result({slug:'fixture-one',name:'نمایشگاه نمونه اول',city:'رشت',cars:2,verified:true,phone:'09120000000',bio:'فروش خودروهای داخلی و وارداتی؛ برای مشاهده مشخصات و قیمت، آگهی‌های نمایشگاه را ببینید.',address:'رشت، نمونه',map:'https://example.invalid/map',listings:[]});
  if(rpc==='pelak_showroom_listings_v1')return result({total:1,items:[{cover_path:'fixture-car.jpg',published_at:'2026-12-25T00:00:00Z',image_paths:['fixture-car.jpg'],id:'00000000-0000-4000-8000-000000000001',title:'خودرو نمونه',created_at:'2026-12-25T00:00:00Z',price:8750000000,currency:'IRR',city:'رشت'}]});
  if(rpc==='pelak_social_api_v1'||rpc==='pelak_storefront_social_api_v1'){const action=req.postDataJSON()?.p_action;if(action==='status')return result({enabled:true});if(action==='stats')return result({likes:0,dislikes:0,comments:0,my_vote:0,bookmarked:false,is_owner:false});return result({'fixture-one':1,'fixture-two':0});}
  if(rpc==='pelak_public_showroom_directory'){directoryCalls++;return result(rows);}
  if(u.pathname==='/rest/v1/listings')return result([{id:'00000000-0000-4000-8000-000000000001',expires_at:null,image_paths:['fixture-car.jpg']}]);
  if(u.pathname.startsWith('/storage/v1/')&&req.method()==='POST')return result({signedURL:'/object/sign/listing-photos/fixture-car.jpg?token=fixture'});
  if(u.pathname.startsWith('/storage/v1/')&&req.method()==='GET')return r.fulfill({body:'<svg xmlns="http://www.w3.org/2000/svg" width="420" height="260"><rect width="420" height="260" fill="#dbe5ed"/></svg>',contentType:'image/svg+xml',headers:cors});
  if(u.pathname.startsWith('/rest/v1/'))return result(u.pathname.endsWith('_ready_v1')?true:[]);
  return r.abort();
 });
 await p.goto(origin+'/showrooms/');await p.waitForURL('**/businesses/?kind=showroom');const first=p.locator('.pelak-vehicle-store-card').first();await first.waitFor();
 assert.equal(await p.locator('.pelak-vehicle-store-card').count(),2);assert.equal(directoryCalls,1);assert.match(await first.innerText(),/نمایشگاه خودرو/);await first.getByText('۱ آگهی فعال',{exact:true}).waitFor();
 const geometry=await first.evaluate(e=>{const media=e.querySelector('.pelak-vehicle-store-media'),share=e.querySelector('.pelak-store-share');return {card:e.getBoundingClientRect().width,media:media.getBoundingClientRect().width,share:share.getBoundingClientRect().width,radius:getComputedStyle(e).borderRadius,overflow:document.documentElement.scrollWidth>innerWidth};});
 assert.ok(Math.abs(geometry.media/geometry.card-.4)<.02);assert.ok(geometry.share>=44);assert.equal(geometry.radius,'16px');assert.equal(geometry.overflow,false);
 if(width===390)assert.ok(Math.abs(geometry.card-370)<=3,JSON.stringify(geometry));
 const search=p.locator('#pelakStandaloneToolbar input[type=search]');await search.fill('کرج');await p.locator('.pelak-vehicle-store-card').filter({hasText:'نمایشگاه دوم'}).waitFor();await p.locator('.pelak-vehicle-store-card').filter({hasText:'نمایشگاه نمونه اول'}).waitFor({state:'detached'});assert.equal(await p.locator('.pelak-vehicle-store-card:visible').count(),1);await search.fill('');await p.getByText('نمایشگاه نمونه اول',{exact:true}).waitFor();
 const href=await first.locator('.pelak-vehicle-store-open').getAttribute('href');assert.equal(href,'/?showroom=fixture-one');await first.locator('.pelak-vehicle-store-open').click();
 await p.waitForFunction(()=>typeof window.pelakShowFreeShowroom==='function');
 const profile=p.locator('.pelak-store-profile.pelak-showroom-profile');await profile.waitFor();
 // The route shows a placeholder while the mocked profile finishes hydration.
 await profile.locator('a[href="tel:09120000000"]').waitFor({state:'visible'});
 assert.match(await profile.innerText(),/نمایشگاه خودرو/);assert.match(await profile.innerText(),/رشت/);assert.match(await profile.innerText(),/تأییدشده/);
 assert.equal(await profile.locator('a[href="tel:09120000000"]').count(),1);assert.equal(await profile.locator('a[href="sms:09120000000"]').count(),1);await profile.locator('.pelak-store-socialbar').waitFor({state:'visible'});assert.equal(await profile.locator('.pelak-store-profile-actions').locator('a:visible,button:visible').count(),3);assert.equal(await profile.locator('.pelak-store-profile-actions').evaluate(n=>new Set([...n.children].filter(c=>c.getClientRects().length).map(c=>Math.round(c.getBoundingClientRect().top))).size),1);
 const avatar=await profile.locator('.pelak-store-profile-avatar').evaluate(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,r:getComputedStyle(e).borderRadius}));assert.deepEqual(avatar,{w:76,h:76,r:'50%'});
 await p.locator('.psr-inventory').waitFor();assert.equal(await p.locator('.psr-inventory .psr-card').count(),1);assert.match(await profile.locator('.pelak-store-count').innerText(),/۱ آگهی فعال/);
 assert.equal(fixtureShowroomCalls.includes('pelak_showroom_listings_v1'),true);await p.locator('.psr-card.has-photo').waitFor();const footer=p.locator('.psr-card .pelak-shared-card-social');await footer.locator('[data-action=like]').waitFor();assert.equal(await footer.locator('button').count(),5);if(width>=390)assert.equal(await p.locator('.psr-card .pelak-shared-card-footer').evaluate(n=>new Set([...n.children].map(c=>Math.round(c.getBoundingClientRect().top))).size),1);assert.equal(await p.locator('.psr-card .pelak-card-open').innerText(),'مشاهده آگهی');
 if(process.env.PELAK_PREVIEW_DIR)await p.screenshot({path:path.join(process.env.PELAK_PREVIEW_DIR,'showroom-profile-'+engine+'-'+width+'.png')});
 await p.close();console.log(engine,width,'directory geometry/search, public navigation/profile/real actions/verified/count & inventory fixture PASS');
}}finally{await browser.close();server.close();}
