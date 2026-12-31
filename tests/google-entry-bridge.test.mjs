import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {ENTRY_STYLE,ENTRY_BRIDGE} from '../pelak-entry-bridge.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('bridge is real visible same-origin navigation, no redirect, tracking or injected content',()=>{
 assert.match(ENTRY_BRIDGE,/<a href="\/">/);
 assert.match(ENTRY_BRIDGE,/<a href="\/all\/">/);
 assert.doesNotMatch(ENTRY_BRIDGE,/<script|<iframe|onclick|target=|https?:|\?/i);
 assert.match(ENTRY_BRIDGE,/ورود به صفحه اصلی/);
 assert.match(ENTRY_BRIDGE,/همه آگهی‌ها/);
 assert.doesNotMatch(read('pelak-entry-bridge.css'),/@import|position\s*:\s*(fixed|sticky)|url\(/i);
});
test('all generated and separately curated discovery content includes exactly one shared bridge before main',()=>{
 const sitemap=read('sitemap.xml');
 const entries=[...sitemap.matchAll(/<loc>https:\/\/pelakauto\.ir([^<]+)<\/loc>/g)].map(m=>m[1]);
 const staticPages=entries.map(p=>p==='/'?'index.html':p.endsWith('/')?p.slice(1)+'index.html':p.endsWith('.html')?p.slice(1):p.slice(1)+'.html');
 const extra=new Set(['news/index.html','registration/index.html','prices/history/index.html','brands/index.html','car-price.html','legal/index.html']);
 let examined=0;
 for(const file of staticPages){
  const page=read(file);
  if(!page.includes('/discovery.css')&&!extra.has(file))continue;
  examined++;
  assert.equal(page.split(ENTRY_BRIDGE).length,2,file);
  assert.equal(page.split(ENTRY_STYLE).length,2,file);
  assert.ok(page.indexOf(ENTRY_STYLE)<page.indexOf('</head>'),file);
  assert.ok(page.indexOf(ENTRY_BRIDGE)<page.indexOf('<main'),file);
 }
 assert.ok(examined>=55);
 assert.ok(!read('index.html').includes(ENTRY_BRIDGE),'main app must not become cluttered');
});
test('daily regeneration and dynamic public listing shells keep the identical entry bridge',()=>{
 const python=read('scripts/pelak_entry_bridge.py');
 assert.ok(python.includes(ENTRY_BRIDGE));
 assert.ok(python.includes(ENTRY_STYLE));
 for(const p of ['scripts/build_discovery.py','scripts/build_news.py','scripts/build_registration.py','scripts/build_weekly_prices.py','scripts/add_seo_models_20261203.py','pelak-public-ads.mjs','pelak-market-public.mjs']){
  const s=read(p);
  assert.ok(s.includes('ENTRY_BRIDGE')&&s.includes('ENTRY_STYLE'),p);
 }
 assert.ok(read('scripts/price-history-template.html').includes(ENTRY_BRIDGE));
});

test('brand discovery prioritizes the main site and the reachable iOS guide',()=>{
 const home=read('index.html'),android=read('android.html'),ios=read('ios.html'),sitemap=read('sitemap.xml'),generator=read('scripts/build_discovery.py');
 assert.ok(home.includes('<title>پلاک (PELAK) | پلتفرم ثبت رایگان آگهی و خدمات آنلاین</title>'));
 assert.ok(home.includes('"name":"پلاک","alternateName":["PELAK","Pelak Auto"]'));
 assert.ok(android.includes('<meta name="robots" content="noindex, follow">'));
 assert.ok(android.includes('href="/ios.html"') && android.includes('id="pelakAndroidDownload"'));
 assert.ok(ios.includes('rel="canonical" href="https://pelakauto.ir/ios.html"') && !ios.includes('noindex') && ios.includes('href="/android.html"'));
 assert.ok(sitemap.includes('<loc>https://pelakauto.ir/ios.html</loc>') && !sitemap.includes('<loc>https://pelakauto.ir/android</loc>'));
 assert.ok(generator.includes("'/ios.html'") && !generator.includes("'/android'"));
});

test('Persian and English brand identity connects homepage and About without conflicting entities',()=>{
 const home=read('index.html'),about=read('about/index.html');
 const graph=html=>JSON.parse(html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/i)[1])['@graph'];
 const website=graph(home).find(x=>x['@type']==='WebSite');
 const organization=graph(home).find(x=>x['@type']==='Organization');
 const page=graph(about).find(x=>x['@type']==='AboutPage');
 assert.equal(website.name,'پلاک');
 assert.deepEqual(website.alternateName,['PELAK','Pelak Auto']);
 assert.equal(organization['@id'],website.publisher['@id']);
 assert.equal(page.isPartOf['@id'],website['@id']);
 assert.equal(page.mainEntity['@id'],organization['@id']);
 assert.deepEqual(page.mainEntity.alternateName,organization.alternateName);
 assert.match(home,/<h1[^>]*>پلاک \(PELAK\)؛ ثبت رایگان آگهی و خدمات آنلاین<\/h1>/);
 assert.match(home,/<img src="\/pelak-wordmark-original-turquoise-20261231\.png" alt="پلاک \(PELAK\)"/);
});
