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

test('expanded guides match exact source models and connect both directories and sitemap',async()=>{
 const {readFile}=await import('node:fs/promises');
 const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
 const config=JSON.parse(await read('price-model-expansion.json'));
 const {MODELS}=await import('../pelak-market-view.mjs');
 const snapshot=JSON.parse(await read('pelak-market-snapshot.json'));
 const at=Date.parse(snapshot.fetchedAt)+60000;
 const hub=await read('prices/index.html'),guide=await read('car-guide/index.html'),sitemap=await read('sitemap.xml');
 const manifest=JSON.parse(await read('discovery-manifest.json'));
 const titles=new Set();
 assert.equal(new Set(config.map(m=>m.slug)).size,config.length);
 for(const m of config){
  const path='/prices/'+m.slug+'/';
  const canonical='https://pelakauto.ir'+path;
  assert.deepEqual(MODELS.find(x=>x[0]===m.slug),[m.slug,m.name,m.brand,m.model]);
  const html=await read('prices/'+m.slug+'/index.html');
  assert.equal(html.split('rel="canonical" href="'+canonical+'"').length,2,m.slug);
  for(const marker of ['MARKET_START','MODEL_YEAR_SUMMARY_START']) assert.equal(html.split('<!--'+marker+'-->').length,2,m.slug);
  for(const snippet of ['discovery.mjs?v='+(m.scriptVersion??5),'href="/sell-car/"','href="/prices/history/?q=','href="/"','https://www.hamrah-mechanic.com/carprice/']) assert.ok(html.includes(snippet),m.slug+' '+snippet);
  assert.ok(!html.includes('noindex'),m.slug);
  assert.ok(hub.includes('href="'+path+'"')&&guide.includes('href="'+path+'"'),m.slug);
  assert.equal(sitemap.split('<loc>'+canonical+'</loc>').length,2,m.slug);
  assert.equal(manifest.pages.filter(p=>p===path).length,1,m.slug);
  for(const related of m.related) assert.ok(html.includes('href="/prices/'+related+'/"'),m.slug);
  titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
  const expected=usable(snapshot,at).filter(r=>r.brand===m.brand&&r.model===m.model);
  assert.deepEqual(modelRows(snapshot,m.slug,at).map(r=>r.id).sort(),expected.map(r=>r.id).sort(),m.slug);
  if(expected.length){
   const table=renderMarket(snapshot,'price',m.slug,at);
   for(const r of expected) assert.ok(table.includes('ref='+encodeURIComponent(r.id)),m.slug);
  }
 }
 assert.equal(titles.size,config.length);
});

test('same-name X5 and hybrid RAV4 guides do not mix brands or powertrains',()=>{
 const mvm={...row,brand:'ام وی ام',model:'X5',id:'mvm-x5'};
 const kmc={...mvm,brand:'کی ام سی',id:'kmc-x5'};
 const hybrid={...row,brand:'تویوتا',model:'راو4 - هیبرید',id:'rav4-hybrid'};
 assert.deepEqual(modelRows(d([mvm,kmc]),'mvm-x5',now).map(r=>r.id),['mvm-x5']);
 const html=renderMarket(d([mvm,kmc]),'price','mvm-x5',now);
 assert.ok(html.includes('/?q='+encodeURIComponent('ام وی ام X5')));
 assert.ok(!html.includes('ref=kmc-x5'));
 const conventional={...hybrid,model:'راو 4',id:'rav4-conventional'};
 assert.deepEqual(modelRows(d([hybrid,conventional]),'toyota-rav4-hybrid',now).map(r=>r.id),['rav4-hybrid']);
 assert.deepEqual(modelRows(d([hybrid,conventional]),'toyota-rav4',now).map(r=>r.id),['rav4-conventional']);
});

test('brand-specific short-code links and KMC X5 stay distinct from MVM X5',()=>{
 const kmc={...row,brand:'کی ام سی',model:'X5',id:'kmc-x5'};
 const mvm={...kmc,brand:'ام وی ام',id:'mvm-x5'};
 assert.deepEqual(modelRows(d([kmc,mvm]),'kmc-x5',now).map(r=>r.id),['kmc-x5']);
 const kmcHtml=renderMarket(d([kmc,mvm]),'price','kmc-x5',now);
 assert.ok(kmcHtml.includes('/?q='+encodeURIComponent('کی ام سی X5')));
 assert.ok(!kmcHtml.includes('ref=mvm-x5'));
 const c={...row,brand:'بنز',model:'C',trim:'200L',id:'c-200l',year:2025};
 assert.ok(renderMarket(d([c]),'price','mercedes-c-class',now).includes('/?q='+encodeURIComponent('بنز C')));
});

test('each expanded price guide preserves the common entry bridge; Lumiere stays on the canonical Camry page',async()=>{
 const {readFile}=await import('node:fs/promises');
 const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
 const {ENTRY_BRIDGE,ENTRY_STYLE}=await import('../pelak-entry-bridge.mjs');
 for(const m of JSON.parse(await read('price-model-expansion.json'))){
  const html=await read('prices/'+m.slug+'/index.html');
  assert.equal(html.split(ENTRY_BRIDGE).length,2,m.slug);
  assert.equal(html.split(ENTRY_STYLE).length,2,m.slug);
  assert.ok(html.indexOf(ENTRY_BRIDGE)<html.indexOf('<main'),m.slug);
 }
 const camry=await read('prices/toyota-camry/index.html');
 assert.match(camry,/<h2>قیمت تویوتا کمری لومیر و سایر تیپ‌ها<\/h2>/);
 assert.ok(camry.includes('rel="canonical" href="https://pelakauto.ir/prices/toyota-camry/"'));
 assert.ok(camry.includes(ENTRY_BRIDGE));
});

test('model directory matches Persian/Arabic digits, half-spaces, brand and Latin slugs',async()=>{
 const {matchesDirectory,mountDirectory}=await import('../pelak-model-directory.mjs');
 assert.ok(matchesDirectory('پژو ۲۰۷ ایران خودرو peugeot-207','پژو 207'));
 assert.ok(matchesDirectory('پژو ۲۰۷ ایران خودرو peugeot-207','پژو ٢٠٧'));
 assert.ok(matchesDirectory('کی‌ام‌سی X5 کی ام سی kmc-x5','كي ام سي x5'));
 assert.ok(matchesDirectory('کی‌ام‌سی X5 کی ام سی kmc-x5','kmc x5'));
 assert.ok(!matchesDirectory('ام‌وی‌ام X5 ام وی ام mvm-x5','kmc x5'));
 assert.ok(matchesDirectory('تویوتا لندکروزر toyota-land-cruiser','لند کروزر'));
 const elements=[{dataset:{directorySearch:'پژو ۲۰۷ Peugeot-207'}},{dataset:{directorySearch:'کی‌ام‌سی X5 KMC-X5'}}];
 let onInput;
 const input={value:'',addEventListener:(event,fn)=>{assert.equal(event,'input');onInput=fn;}};
 const controls={hidden:true},status={},empty={hidden:true};
 const map={'[data-directory-controls]':controls,'[data-directory-input]':input,'[data-directory-status]':status,'[data-directory-empty]':empty};
 mountDirectory({querySelector:key=>map[key],querySelectorAll:()=>elements});
 assert.equal(controls.hidden,false);
 assert.equal(elements.filter(e=>!e.hidden).length,2);
 input.value='207';onInput();assert.equal(elements[0].hidden,false);assert.equal(elements[1].hidden,true);
 input.value='not-a-real-model';onInput();assert.equal(empty.hidden,false);
 input.value='';onInput();assert.equal(empty.hidden,true);assert.ok(elements.every(e=>!e.hidden));
});

test('both price hubs contain a single crawlable complete model directory before long tables/cards',async()=>{
 const {readFile}=await import('node:fs/promises');
 const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
 const {MODELS}=await import('../pelak-market-view.mjs');
 const start='<!--MODEL_PRICE_DIRECTORY_START-->',end='<!--MODEL_PRICE_DIRECTORY_END-->';
 for(const path of ['prices/index.html','car-guide/index.html']){
  const html=await read(path);
  assert.equal(html.split(start).length,2,path);
  assert.equal(html.split(end).length,2,path);
  const zone=html.split(start)[1].split(end)[0];
  assert.equal((zone.match(/data-directory-item /g)||[]).length,MODELS.length,path);
  for(const [slug] of MODELS) assert.equal(zone.split('href="/prices/'+slug+'/"').length,2,slug);
  assert.equal(html.split('/pelak-model-directory.css?v=1').length,2);
  assert.equal(html.split('/pelak-model-directory.mjs?v=1').length,2);
  if(path==='prices/index.html'){
   assert.ok(html.indexOf(end)<html.indexOf('<section id="daily-prices">'));
   assert.ok(!html.includes('<!--EXPANDED_PRICE_GUIDES_START-->'));
  }else assert.ok(html.indexOf(end)<html.indexOf('class="cards"'));
 }
});

test('new X3 guides keep BMW and BAC source identities and listing queries separate',async()=>{
 const {readFile}=await import('node:fs/promises');
 const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
 const snapshot=JSON.parse(await read('pelak-market-snapshot.json'));
 const at=Date.parse(snapshot.fetchedAt)+60000;
 const bmw=modelRows(snapshot,'bmw-x3',at),bac=modelRows(snapshot,'bac-x3',at);
 assert.ok(bmw.length>0&&bac.length>0);
 assert.ok(bmw.every(r=>r.brand==='بی ام و'&&r.model==='X3'));
 assert.ok(bac.every(r=>r.brand==='بک'&&r.model==='X3'));
 for(const [slug,brand,rows,other] of [['bmw-x3','بی ام و',bmw,bac],['bac-x3','بک',bac,bmw]]){
  const html=await read('prices/'+slug+'/index.html');
  const live=renderMarket(snapshot,'price',slug,at);
  for(const output of [html,live])assert.ok(output.includes('/?q='+encodeURIComponent(brand+' X3')),slug);
  for(const r of rows)assert.ok(live.includes('ref='+encodeURIComponent(r.id)),slug);
  for(const r of other)assert.ok(!live.includes('ref='+encodeURIComponent(r.id)),slug);
 }
});

test('expanded budget bands select real registered passenger models and do not duplicate cheaper bands',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {BUDGETS,BUDGET_EXCLUDED,MODELS,budgetBandRows}=await import('../pelak-market-view.mjs');
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
 const cfg=JSON.parse(await read('discovery-content.json')),snapshot=JSON.parse(await read('pelak-market-snapshot.json'));
 const at=Date.parse(snapshot.fetchedAt)+60000;
 const eligible=new Set(MODELS.filter(m=>!BUDGET_EXCLUDED.includes(m[0])).map(m=>JSON.stringify(m.slice(2))));
 assert.deepEqual(BUDGETS,cfg.budgets.map(b=>[b.slug,b.cap,...(b.minimum?[b.minimum]:[])]));
 const all=new Set();
 for(const [key,cap,low] of BUDGETS.filter(b=>b.length===3)){
  const rows=budgetBandRows(snapshot,low,cap,at);
  assert.ok(rows.length>0&&rows.length<=30,key);
  const known=new Set(rows.map(r=>JSON.stringify([r.brand,r.model])));
  assert.ok(known.size>=5,key);
  for(const r of rows){
   assert.ok(r.price>low&&r.price<=cap&&eligible.has(JSON.stringify([r.brand,r.model])),key);
   assert.ok(!all.has(r.id),r.id);all.add(r.id);
  }
  const doc=await read('buying-guides/'+key+'/index.html');
  assert.match(doc,/id="decision-price-summary"/);assert.match(doc,/discovery.mjs\?v=10/);
  const table=renderMarket(snapshot,'budget',key,at);
  assert.equal((table.match(/role="row"/g)||[]).length,rows.length+1);
  for(const r of rows)assert.ok(table.includes('ref='+encodeURIComponent(r.id)));
 }
 // An older low-price trim must not be used to sneak under the price ceiling.
 const fixture=d([{...row,price:4200000000},{...row,id:'old',year:1404,price:3500000000}]);
 assert.equal(budgetBandRows(fixture,3000000000,4000000000,now).length,0);
 assert.equal(budgetBandRows(fixture,4000000000,5000000000,now).length,1);
});
