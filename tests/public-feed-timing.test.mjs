import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source=readFileSync('functions/api/public-feed.js','utf8');
const {publicFeed}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const NOW=new Date('2026-12-18T00:00:00Z');
const req=(method='GET')=>new Request('https://pelakauto.ir/api/public-feed',{method,headers:{Origin:'https://pelakauto.com',Cookie:'not-forwarded',Authorization:'Bearer not-forwarded'}});
test('successful feed separates coarse handler and data timing without changing JSON or cache',async()=>{
 const values=[0,5,183,187];
 const r=await publicFeed(req(),async (url,options)=>{
  assert.equal(new URL(url).pathname,'/rest/v1/listings');
  assert.equal(options.headers.Authorization,undefined);assert.equal(options.headers.Cookie,undefined);
  return new Response('[]');
 },NOW,()=>values.shift());
 assert.equal(r.status,200);
 assert.equal(r.headers.get('server-timing'),'pelak_feed;dur=190, pelak_data;dur=180');
 assert.equal(r.headers.get('cache-control'),'no-store');
 assert.equal(r.headers.get('access-control-allow-origin'),'https://pelakauto.com');
 assert.equal(r.headers.get('vary'),'Origin');
 assert.deepEqual(await r.json(),{v:1,snapshot:NOW.toISOString(),hasMore:false,rows:[]});
});
test('failed upstream still yields safe timing, but rejected method never starts I/O',async()=>{
 const values=[0,1,123,128];
 const r=await publicFeed(req(),async()=>{throw new Error('not emitted');},NOW,()=>values.shift());
 assert.equal(r.status,503);assert.equal(r.headers.get('server-timing'),'pelak_feed;dur=130, pelak_data;dur=120');
 assert.deepEqual(await r.json(),{error:'unavailable',reason:'network'});
 const rejected=await publicFeed(req('HEAD'),()=>assert.fail('network I/O'),NOW,()=>0);
 assert.equal(rejected.status,405);assert.equal(rejected.headers.get('server-timing'),null);
});
