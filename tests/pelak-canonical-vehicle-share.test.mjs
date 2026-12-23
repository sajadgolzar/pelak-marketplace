import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {vehicleSharedDetail} from '../pelak-car-share-response.mjs';
const id='11111111-2222-4333-8444-555555555555',origin='https://pelakauto.ir',now=Date.parse('2026-12-23T12:00:00Z');
const row={id,make:'پژو',model:'۲۰۷',city:'رشت',title:'تست & <script>bad</script>',listing_status:'published',expires_at:'2026-12-24T12:00:00Z',image_paths:['demo/cover.jpg']};
const req=new Request(origin+'/ads/'+id+'/?listing=wrong');
const source=await fs.readFile(new URL('../index.html',import.meta.url),'utf8');
test('canonical vehicle adapter serves actual app at exact old URL with unchanged listing metadata',async()=>{
 const paths=[];const assets={fetch:async r=>{paths.push(new URL(r.url).pathname);return new Response(source,{headers:{'Content-Type':'text/html'}})}};
 const response=await vehicleSharedDetail(req,id,assets,async()=>Response.json([row]),now);
 const html=await response.text();
 assert.equal(response.status,200);assert.deepEqual(paths,['/index.html']);assert.equal(response.headers.get('Cache-Control'),'no-store');
 assert.match(html,/<base href="\/">/);assert.match(html,new RegExp('window.pelakCanonicalListingId='+JSON.stringify(id)));
 assert.equal((html.match(/<link\s+rel="canonical"/g)||[]).length,1);assert.ok(html.includes('href="'+origin+'/ads/'+id+'/"'));
 assert.ok(html.includes('content="'+origin+'/ads/'+id+'/cover"'));assert.ok(html.includes('&lt;script&gt;bad&lt;/script&gt;'));
 assert.ok(html.includes('id="pelak-canonical-noscript"'));assert.match(html,/window\.pelakCanonicalListingId\|\|new URLSearchParams/);
});
test('unpublished, expired and wrong IDs never request an app shell, and unavailable adapter keeps SSR fallback',async()=>{
 let count=0;const assets={fetch:async()=>{count++;throw Error('offline')}};
 for(const changed of [{listing_status:'draft'},{expires_at:'2020-01-01'},{id:'22222222-2222-4333-8444-555555555555'}]){
  const res=await vehicleSharedDetail(req,id,assets,async()=>Response.json([{...row,...changed}]),now);assert.equal(res.status,404);
 }
 assert.equal(count,0);
 const fallback=await vehicleSharedDetail(req,id,assets,async()=>Response.json([row]),now);
 assert.equal(fallback.status,200);assert.equal(count,1);assert.match(await fallback.text(),/جزئیات کامل و تماس با فروشنده/);
});
