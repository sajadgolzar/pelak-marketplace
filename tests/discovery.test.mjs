import test from 'node:test';import assert from 'node:assert/strict';import {modelRows,budgetRows,renderMarket,usable,matchesQuery} from '../pelak-market-view.mjs';import {marketPage} from '../pelak-market-response.mjs';
const now=Date.parse('2026-11-21T00:00:00Z');const row={id:'1-1405',brand:'ایران خودرو',model:'پژو 207',trim:'TU5P',year:1405,price:3000000000,updatedAt:'2026-11-20T22:00:00+03:30'};const d=rows=>({schema:1,currency:'TOMAN',rows});
test('exact model mapping and no stale/future prices',()=>{assert.equal(modelRows(d([row]),'peugeot-207',now).length,1);assert.equal(modelRows(d([row]),'tara',now).length,0);assert.equal(usable(d([{...row,updatedAt:'2026-11-01'}]),now).length,0);assert.equal(usable({...d([row]),currency:'IRR'},now).length,0);assert.equal(usable(d([{...row,updatedAt:'2027-01-01'}]),now).length,0);});
test('budget uses newest year per exact trim before price filter',()=>{const data=d([row,{...row,id:'1-1404',year:1404,price:2000000000}]);assert.equal(budgetRows(data,2500000000,now).length,0);assert.equal(budgetRows(data,3000000000,now).length,1);});
test('invalid and commercial prices excluded from passenger budget',()=>{assert.equal(budgetRows(d([{...row,model:'وانت',price:1},{...row,model:'پراید ۱۵۱',price:1},{...row,model:'پراید 151',price:1},{...row,price:-1}]),1e9,now).length,0);});
test('escape upstream values and preserve encoded calculator ref',()=>{const html=renderMarket(d([{...row,trim:'<img src=x onerror=alert(1)>',id:'" onclick="x'}]),'price','peugeot-207',now);assert.ok(!html.includes('<img'));assert.ok(html.includes('&lt;img'));assert.ok(html.includes('ref=%22%20onclick%3D%22x'));});
test('no invented budget choices or freshness',()=>{const html=renderMarket(d([row]),'budget','budget-1-billion',now);assert.ok(html.includes('پیدا نشد'));assert.ok(!html.includes('آخرین به‌روزرسانی'));});
test('Persian and Latin digits work in model search',()=>{assert.ok(matchesQuery('قیمت پژو ۲۰۷','207'));assert.ok(matchesQuery('قیمت پژو 207','۲۰۷'));});
test('Pages server render preserves static article and injects valid prices',async()=>{const oldFetch=globalThis.fetch,oldCaches=globalThis.caches;const date=new Date().toISOString();globalThis.caches={default:{match:async()=>new Response(JSON.stringify(d([{...row,updatedAt:date}]))),put:async()=>{}}};const ctx={request:new Request('https://pelakauto.ir/prices/peugeot-207/'),env:{ASSETS:{fetch:async()=>new Response('<html>guide<!--MARKET_START-->loading<!--MARKET_END--></html>',{headers:{'Content-Type':'text/html'}})}},waitUntil(){},next(){throw Error('Unexpected next')}};try{const r=await marketPage(ctx,'price');const html=await r.text();assert.ok(html.includes('guide'));assert.ok(html.includes('<table'));assert.ok(!html.includes('loading'));assert.ok(r.headers.get('cache-control').includes('300'));}finally{globalThis.fetch=oldFetch;globalThis.caches=oldCaches;}});
test('unknown slug passes through without using upstream',async()=>{assert.equal(await marketPage({request:new Request('https://pelakauto.ir/prices/not-a-model/'),next:()=>Promise.resolve('next')},'price'),'next');});

test('market tables display ungrouped Latin years and retain all price and action cells',()=>{const imported={...row,brand:'هیوندای',model:'توسان',trim:'توربو',year:2025,id:'x-2025',price:13300000000};const html=renderMarket(d([imported]),'price','hyundai-tucson',now);assert.ok(html.includes('<bdi dir="ltr">2025</bdi> میلادی'));assert.ok(html.includes('۱۳٬۳۰۰٬۰۰۰٬۰۰۰'));assert.ok(html.includes('class="market-table"'));assert.ok(html.includes('ref=x-2025'));assert.ok(html.includes('/?q='+encodeURIComponent(imported.model)));assert.equal((html.match(/role="cell"/g)||[]).length,5);const domestic=renderMarket(d([row]),'price','peugeot-207',now);assert.ok(domestic.includes('<bdi dir="ltr">1405</bdi> شمسی'));const budget=renderMarket(d([row]),'budget','budget-3-billion',now);assert.equal((budget.match(/role="cell"/g)||[]).length,6);assert.ok(budget.includes('class="market-model"'));});

test('price landing and generated model pages expose clear estimator links',async()=>{
 const {readFile}=await import('node:fs/promises');
 const read=(path)=>readFile(new URL('../'+path,import.meta.url),'utf8');
 const daily=await read('prices/index.html');
 const callout=daily.indexOf('<a class="button" href="/car-price">تخمین قیمت خودرو کارکرده</a>');
 assert.ok(callout>daily.indexOf('<main>') && callout<daily.indexOf('<section id="daily-prices">'));
 const directory=JSON.parse(await read('discovery-content.json'));
 for(const {slug,query} of directory.models){
  const html=await read('prices/'+slug+'/index.html');
  assert.ok(html.includes('<a href="/car-price?model='+encodeURIComponent(query)+'" class="button">تخمین قیمت کارکردهٔ همین مدل</a>'),slug);
 }
});

test('refreshed 207 and Dena price pages keep one live price table, the source, and canonical URLs',async()=>{
 const {readFile}=await import('node:fs/promises');
 const read=(path)=>readFile(new URL('../'+path,import.meta.url),'utf8');
 const sitemap=await read('sitemap.xml');
 for(const [slug,trim] of [['peugeot-207','TU3 یا TU5P'],['dena-plus','توربو اتوماتیک آپشنال']]){
  const html=await read('prices/'+slug+'/index.html');
  if(slug==='peugeot-207')assert.match(html,/<title>قیمت روز.*صفر و کارکرده/);
  else assert.match(html,/<title>قیمت دنا پلاس ۱۴۰۴ و ۱۴۰۵؛ دنده‌ای و توربو اتوماتیک \| پلاک<\/title>/);
  const canonical='https://pelakauto.ir/prices/'+slug+'/';
  assert.ok(html.includes('rel="canonical" href="'+canonical+'"'));
  assert.ok(html.includes(trim));
  assert.ok(html.includes('id="price-model-notes"'));
  assert.ok(html.includes('https://www.hamrah-mechanic.com/carprice/'));
  assert.equal((html.match(/<!--MARKET_START-->/g)||[]).length,1);
  assert.match(sitemap.split('<loc>'+canonical+'</loc>')[1]||'',/^<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
 }
 assert.ok(!(await read('prices/tara/index.html')).includes('id="price-model-notes"'));
});

test('seller-intent links use one canonical destination before the actual registration flow',async()=>{
 const {readFile}=await import('node:fs/promises');
 const files=await Promise.all(['guides/sell-car-checklist/index.html','car-guide/index.html','sell-car/index.html','sitemap.xml'].map(p=>readFile(new URL('../'+p,import.meta.url),'utf8')));
 const [guide,hub,sell,sitemap]=files;
 for(const html of [guide,hub])assert.match(html,/href="\/sell-car\/"[^>]*>(?:<h3>)?ثبت رایگان آگهی فروش خودرو/);
 assert.doesNotMatch(guide,/href="\/"[^>]*>ورود به پلاک و ثبت آگهی/);
 assert.match(sell,/<h1>ثبت رایگان آگهی فروش خودرو<\/h1>/);
 assert.match(sell,/rel="canonical" href="https:\/\/pelakauto\.ir\/sell-car\/"/);
 assert.match(sell,/href="\/\?pelakView=sell">شروع ثبت رایگان آگهی/);
 assert.match(sell,/id="seller-example"/);
 assert.match(sell,/pelak-google-sale-funnel\.js/);
 assert.equal((sitemap.match(/<loc>https:\/\/pelakauto\.ir\/sell-car\/<\/loc>/g)||[]).length,1);
});


test('price guides disclose source, offer authentic listing entry and do not deny existing history',async()=>{
 const {readFile}=await import('node:fs/promises');
 const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
 const {MODELS}=await import('../pelak-market-view.mjs');
 const manifest=JSON.parse(await read('discovery-content.json'));
 const sitemap=await read('sitemap.xml');
 for(const [slug] of MODELS){
  const html=await read('prices/'+slug+'/index.html');
  const canonical='https://pelakauto.ir/prices/'+slug+'/';
  assert.ok(html.includes('rel="canonical" href="'+canonical+'"'),slug);
  assert.ok(html.includes('https://www.hamrah-mechanic.com/carprice/'),slug);
  assert.ok(html.includes('href="/sell-car/"'),slug);
  assert.ok(html.includes('href="/prices/history/?q='),slug);
  assert.ok(!html.includes('در این بخش پیش‌بینی قیمت یا نمودار تاریخی ارائه نمی‌شود.'),slug);
  assert.ok(sitemap.includes('<loc>'+canonical+'</loc>'),slug);
  assert.equal((html.match(/<!--MARKET_START-->/g)||[]).length,1,slug);
  const model=manifest.models.find(m=>m.slug===slug);
  if(model) assert.ok(html.includes('href="/prices/history/?q='+encodeURIComponent(model.query)+'">نمودار تاریخچه همین مدل</a>'),slug);
 }
});
