import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {gzipSync} from 'node:zlib';import {test} from 'node:test';
const file=p=>readFileSync(p,'utf8');
test('homepage omits exactly the duplicate card core; standalone keeps self-contained bundle',()=>{
 const html=file('index.html'),core=file('pelak-public-card-core.js'),home=file('pelak-category-home.js'),standalone=file('pelak-category-live.js');
 assert.ok(html.includes('<script id="pelak-public-card-core">\n'+core+'</script>'),'canonical inline core must exist before home bundle');
 const h=html.match(/<script src="\/pelak-category-home\.js\?v=(\d+)" defer/);assert.ok(h);
 assert.ok(html.includes("pelakLoadScreenScript('/pelak-category-live.js?v="+h[1]+"')"),'full entry fallback must be version-aligned');
 assert.match(html,/addEventListener\('pelak:category-admin-ready',boot\)/);
 assert.ok(!home.includes('One public listing shell')&&!home.includes('PelakPublicCard=Object.freeze('));
 assert.ok(standalone.includes('PelakPublicCard=Object.freeze('));
 assert.ok(home.includes('PelakCategories=Object.freeze('));
 assert.ok(gzipSync(home).length<gzipSync(standalone).length-12000,'duplicate removal must reduce actual compressed transfer');
 assert.ok(file('pelak-sw.js').includes("'/pelak-category-home.js'"));
 for(const p of ['all/index.html','businesses/index.html','services/index.html','property/index.html','parts/index.html','newspaper/index.html','motorcycles/index.html','wanted-cars/index.html']){
  const s=file(p);assert.ok(s.includes('pelak-category-live.js?v='+h[1]));assert.ok(!s.includes('pelak-category-home.js'));
 }
});
