// Real-browser regression against checked-in pages and an offline verified fixture.
// No traffic to production, no login, no database writes or synthetic published quotes.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
import {MODELS,modelRows,BUDGETS,budgetBandRows} from '../pelak-market-view.mjs';
const PW=createRequire(import.meta.url)('playwright');
const engine=process.env.PELAK_ENGINE||'chromium',root=process.cwd();
const snapshot=JSON.parse(await readFile(path.join(root,'pelak-market-snapshot.json'),'utf8'));
const now=Date.parse(snapshot.fetchedAt)+60000;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'),relative=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname,f=path.resolve(root,'.'+relative);
 if(!f.startsWith(root+'/'))throw Error('invalid path');
 const data=await readFile(f);res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(data);
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await PW[engine].launch({...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
async function context(width,javaScriptEnabled){
 const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,javaScriptEnabled,serviceWorkers:'block'});
 await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(u.origin==='https://pelakauto.ir'&&u.pathname==='/api/car-prices')return r.fulfill({json:snapshot,headers:{'access-control-allow-origin':'*'}});return r.abort();});
 return ctx;
}
try{
 // Every multi-trim model: narrow phone viewport, initial HTML disclosure works without scripts.
 let pages=0,groups=0,prices=0;
 const narrow=await context(320,false),p=await narrow.newPage();p.setDefaultTimeout(10000);
 for(const [slug] of MODELS){
  const source=await readFile(path.join(root,'prices',slug,'index.html'),'utf8');
  if(!source.includes('class="year-trim-prices"'))continue;
  const response=await p.goto(origin+'/prices/'+slug+'/',{waitUntil:'load'});assert.equal(response.status(),200,slug);
  const summary=p.locator('#model-year-summary'),details=summary.locator('details.year-trim-prices');
  assert.ok(await summary.isVisible(),slug);assert.ok(await details.count()>0,slug);
  for(const detail of await details.all()){
   assert.equal(await detail.getAttribute('open'),null,slug);
   await detail.locator('summary').click();assert.notEqual(await detail.getAttribute('open'),null,slug);
   const rows=detail.locator('[data-price-trim]');assert.ok(await rows.count()>=2,slug);
   for(const row of await rows.all()){
    assert.ok(await row.isVisible(),slug);
    const b=await row.locator('bdi').boundingBox();assert.ok(b&&b.x>=-1&&b.x+b.width<=321,`${slug} price clipped at 320px: ${JSON.stringify(b)}`);
    prices++;
   }
   groups++;await detail.locator('summary').click();assert.equal(await detail.getAttribute('open'),null,slug);
  }
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${slug} horizontal overflow at 320px`);pages++;
 }
 assert.ok(pages>=48&&groups>=81&&prices>=228,{pages,groups,prices});
 for(const slug of ['ikco','saipa','toyota','hyundai','kia','fownix','mvm','kmc','bmw','honda']){
  await p.goto(origin+'/prices/brands/'+slug+'/',{waitUntil:'load'});
  const section=p.locator('#brand-price-summary');
  assert.ok(await section.isVisible(),slug);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),slug+' brand page overflow at 320px');
  for(const amount of await section.locator('bdi').all()){
   const b=await amount.boundingBox();assert.ok(b&&b.x>=-1&&b.x+b.width<=321,slug+' amount clipped');
  }
 }
 for(const route of ['/buying-guides/budget-4-billion/','/buying-guides/budget-5-billion/','/buying-guides/budget-7-billion/','/buying-guides/budget-10-billion/','/comparisons/207-vs-tara/','/comparisons/dena-vs-shahin/']){
  await p.goto(origin+route,{waitUntil:'load'});
  const section=p.locator('#decision-price-summary');
  assert.ok(await section.isVisible(),route);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflow at 320px');
  for(const price of await section.locator('bdi').all()){
   const b=await price.boundingBox();assert.ok(b&&b.x>=-1&&b.x+b.width<=321,route+' price clipped');
  }
 }
 await narrow.close();
 console.log(JSON.stringify({engine,width:320,javaScript:false,pages,groups,prices}));
 // Test directory filtering on the regular mobile layout and actual calculator rows on both X3 pages.
 const mobile=await context(390,true),q=await mobile.newPage();q.setDefaultTimeout(15000);await q.clock.setFixedTime(new Date(now));
 for(const route of ['/prices/','/car-guide/']){
  await q.goto(origin+route,{waitUntil:'domcontentloaded'});
  const directory=q.locator('[data-price-directory]');if(await directory.getAttribute('open')===null)await directory.locator('summary').click();
  const input=directory.locator('[data-directory-input]');await input.waitFor({state:'visible'});
  assert.equal(await directory.locator('[data-directory-item]').count(),MODELS.length);
  for(const [query,slug] of [['بی ام و X3','bmw-x3'],['بک X3','bac-x3'],['کی ام سی SR6','kmc-sr6']]){
   await input.fill(query);const found=directory.locator('[data-directory-item]:not([hidden]) a');assert.equal(await found.count(),1,query);assert.equal(await found.getAttribute('href'),'/prices/'+slug+'/',query);
  }
  await input.fill('not-a-real-model-000');assert.ok(await directory.locator('[data-directory-empty]').isVisible());await input.fill('');
  assert.equal(await directory.locator('[data-directory-item]:not([hidden])').count(),MODELS.length);
 }
 for(const slug of ['bmw-x3','bac-x3','peugeot-207','quick','kia-ev5','mazda-ez6']){
  await q.goto(origin+'/prices/'+slug+'/',{waitUntil:'domcontentloaded'});
  const table=q.locator('#market-content table');await table.waitFor({state:'visible'});
  const rows=modelRows(snapshot,slug,now);assert.equal(await table.locator('tbody tr').count(),rows.length,slug);
  for(const row of rows)assert.equal(await table.locator('a[href="/car-price.html?ref='+encodeURIComponent(row.id)+'"]').count(),1,row.id);
  const disclosures=q.locator('#model-year-summary details.year-trim-prices');if(await disclosures.count())await disclosures.first().locator('summary').click();
  assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${slug} horizontal overflow at 390px`);
 }
 // Brand comparisons contain real dated links and prices, not a second API.
 await q.goto(origin+'/prices/',{waitUntil:'domcontentloaded'});
 const brandDirectory=q.locator('#brand-price-directory');
 await brandDirectory.locator('summary').click();
 assert.equal(await brandDirectory.locator('a').count(),10);
 for(const slug of ['ikco','saipa','toyota','hyundai','kia','fownix','mvm','kmc','bmw','honda']){
  await q.goto(origin+'/prices/brands/'+slug+'/',{waitUntil:'domcontentloaded'});
  const section=q.locator('#brand-price-summary');
  assert.ok(await section.isVisible(),slug);
  assert.ok(await section.locator('li[id^="brand-model-"]').count()>=2,slug);
  assert.ok(await section.locator('time').count()>=2,slug);
  assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),slug+' brand page overflow at 390px');
 }
 for(const [key,cap,low] of BUDGETS.filter(b=>b.length===3)){
  await q.goto(origin+'/buying-guides/'+key+'/',{waitUntil:'domcontentloaded'});
  const table=q.locator('#market-content table');await table.waitFor({state:'visible'});
  const rows=budgetBandRows(snapshot,low,cap,now);
  assert.equal(await table.locator('tbody tr').count(),rows.length,key);
  for(const r of rows)assert.equal(await table.locator('a[href="/car-price.html?ref='+encodeURIComponent(r.id)+'"]').count(),1,key);
  await q.locator('#ownership-costs').fill('10000000');await q.locator('#ownership-form button').click();
  await q.locator('#ownership-result').waitFor({state:'visible'});
  assert.ok(await q.locator('#ownership-result').textContent(),key);
  assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),key+' overflow at 390px');
 }
 await mobile.close();
 console.log(JSON.stringify({engine,width:390,models:MODELS.length,directories:2,liveTables:6,brandPages:10}));
}finally{await browser.close();await new Promise(r=>server.close(r));}
