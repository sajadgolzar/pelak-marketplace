import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import {createServer} from 'node:http';import {createRequire} from 'node:module';
const PW=createRequire(import.meta.url)('playwright'),engine=process.env.PELAK_ENGINE||'chromium',root=process.cwd();
const src=await fs.readFile('index.html','utf8'),mime={'.html':'text/html;charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/early-menu'){res.setHeader('content-type',mime['.html']);return res.end(src.slice(0,src.indexOf('<main id="home">'))+'</body></html>');}const f=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({headless:true,...(engine==='chromium'&&process.env.PELAK_CHROME?{executablePath:process.env.PELAK_CHROME,args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
try{for(const width of [320,390,1280]){
 const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'}),p=await ctx.newPage();
 await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await p.goto(origin+'/early-menu',{waitUntil:'domcontentloaded'});
 await p.locator('#pelakMenuTrigger').click();
 const fallback=p.locator('#pelakMenuFallback a[href="/about/"]');await fallback.waitFor();assert.equal(await fallback.count(),1);assert.equal(await p.locator('#pelakMenuFallback').getByText('جست‌وجوی پیشرفته',{exact:true}).count(),0);
 await fallback.click();await p.waitForURL('**/about/');
 assert.equal(await p.locator('h1').innerText(),'پلاک چیست؟');
 await p.locator('.service-grid').scrollIntoViewIfNeeded();
 const layout=await p.evaluate(()=>{const header=document.querySelector('.intro-header'),box=header.getBoundingClientRect(),cards=[...document.querySelectorAll('.service-grid .feature-tile')];return {headerHeight:box.height,headerColor:getComputedStyle(header).backgroundColor,overflow:document.documentElement.scrollWidth>innerWidth,services:cards.map(c=>({name:c.querySelector('h3').innerText,state:c.querySelector('.service-state').innerText,overflow:c.scrollWidth>c.clientWidth+1}))};});
 assert.equal(layout.headerColor,'rgb(255, 255, 255)');assert.ok(layout.headerHeight<=52&&layout.headerHeight>=44,JSON.stringify(layout));assert.equal(layout.overflow,false);assert.equal(layout.services.length,3);assert.ok(layout.services.every(s=>!s.overflow));assert.deepEqual(layout.services.map(s=>s.state),['نسخه وب در دسترس','آزمایشی','آزمایشی']);
 assert.ok(await p.locator('[data-feature="pelak-map"]').innerText().then(s=>s.includes('نسخه وب پلاک‌مپ برای جستجوی مقصد و انتخاب مبدأ و مقصد')));
 if(process.env.PELAK_PREVIEW_DIR)await p.screenshot({path:process.env.PELAK_PREVIEW_DIR+'/about-services-'+width+'.png'});
 await p.locator('.services-home').click();await p.waitForURL('**/#pelakStage9Tabs');
 await p.locator('#pelakMenuItems a[data-target=about]').waitFor({state:'attached'});
 assert.equal(await p.locator('#pelakIntroLink').count(),0);
 await p.locator('#pelakMenuTrigger').click();const about=p.locator('#pelakMenuItems a[data-target=about]');if(!await about.isVisible())await p.locator('#pelakMenuItems > .pelak-menu-group-title[data-pelak-menu-group=services]').click();await about.waitFor();
 assert.equal(await about.getAttribute('href'),'/about/');assert.equal(await p.locator('#pelakMenuItems a[href="/about/"]').count(),1);assert.equal(await p.locator('#pelakMenuItems').getByText('جست‌وجوی پیشرفته',{exact:true}).count(),0);assert.equal(await p.locator('#searchBtn').count(),1);assert.equal(await p.locator('#engineSearchUnit').count(),1);
 if(process.env.PELAK_PREVIEW_DIR)await p.screenshot({path:process.env.PELAK_PREVIEW_DIR+'/about-menu-'+width+'.png'});
 await about.click();await p.waitForURL('**/about/');
 console.log(JSON.stringify({engine,width,earlyMenu:true,hydratedMenu:true,...layout}));await ctx.close();
}}finally{await browser.close();server.close()}
