import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseSharedFocus,fetchSharedFocus} from '../staging/category-listings/pelak-all-category-search.mjs';
import {storefrontPublicCategory,storefrontPublicScope} from '../staging/category-listings/pelak-storefront-routing.mjs';
import {relayPublicListingPhoto} from '../pelak-listing-preview.mjs';
const id='12345678-1234-1234-1234-123456789abc';
test('focus accepts exact typed UUID, not arbitrary paths or additional filters',()=>{
 assert.deepEqual(parseSharedFocus('car:'+id),{kind:'car',id});
 assert.deepEqual(parseSharedFocus('ad:'+id),{kind:'ad',id});
 for(const input of ['//example.com','ad:'+id+'&city=X','shop:bad','property:'+id])assert.equal(parseSharedFocus(input),null);
});
test('shared car is obtained by exact active ID without a city or category filter',async()=>{
 const calls=[];let row={id,listing_status:'published',expires_at:null};
 const q={select(...a){calls.push(['select',...a]);return this},eq(...a){calls.push(['eq',...a]);return this},or(...a){calls.push(['or',...a]);return this},maybeSingle(){return {data:row}}};
 const db={from(table){calls.push(['from',table]);return q}};
 assert.deepEqual(await fetchSharedFocus(db,parseSharedFocus('car:'+id)),{key:'auto',row});
 assert.deepEqual(calls.filter(x=>x[0]==='eq'),[['eq','listing_status','published'],['eq','id',id]]);
 row={...row,expires_at:'2000-01-01T00:00:00Z'};
 assert.equal(await fetchSharedFocus(db,parseSharedFocus('car:'+id)),null);
 row={...row,expires_at:null,listing_status:'draft'};
 assert.equal(await fetchSharedFocus(db,parseSharedFocus('car:'+id)),null);
});
test('real estate broker is projected into property only, preserving original record',()=>{
 const row={category:'business',trade_key:'realestate'};
 assert.equal(storefrontPublicCategory(row),'property');assert.equal(row.category,'business');
 assert.equal(storefrontPublicCategory({category:'business',trade_key:'mechanic'}),'business');
 const calls=[];const q={eq(...a){calls.push(['eq',...a]);return this},or(...a){calls.push(['or',...a]);return this}};
 storefrontPublicScope(q,'property');assert.match(calls[0][1],/category.eq.business,trade_key.eq.realestate/);
 calls.length=0;storefrontPublicScope(q,'business');assert.deepEqual(calls,[['eq','category','business'],['or','trade_key.is.null,trade_key.neq.realestate']]);
});
test('image relay rejects unknown origin, nonimage response and oversized content',async()=>{
 let called=0;const bad=await relayPublicListingPhoto('https://example.com/image?token=x',async()=>{called++;});assert.equal(bad.status,503);assert.equal(called,0);
 const url='https://wzhnkciopeqdbnbknwun.supabase.co/storage/v1/object/sign/car-images/example?token=x';
 let r=await relayPublicListingPhoto(url,async()=>new Response('not image',{headers:{'Content-Type':'text/html'}}));assert.equal(r.status,503);
 r=await relayPublicListingPhoto(url,async()=>new Response(new Uint8Array([1]),{headers:{'Content-Type':'image/png','Content-Length':'7000000'}}));assert.equal(r.status,503);
 r=await relayPublicListingPhoto(url,async()=>new Response(new Uint8Array([1,2]),{headers:{'Content-Type':'image/png'}}));assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal((await r.arrayBuffer()).byteLength,2);
});

// Public relay is a rescue path, not a second download for background photo preparation.
test('relay fallback is limited to one attempt for the current high-priority frame',()=>{
 const core=readFileSync('pelak-public-card-core.js','utf8');
 assert.match(core,/relayAttempted:false/);
 assert.match(core,/!useRelay&&!e\.relayAttempted&&e\.priority==='high'&&i===current&&signer\.relay/);
 assert.match(core,/e\.relayAttempted=true;try\{return await fetchImage\(original,true\)/);
});

test('rescue failures reveal only bounded generic result, never forward an upstream redirect',async()=>{
 const url='https://wzhnkciopeqdbnbknwun.supabase.co/storage/v1/object/sign/car-images/example?token=x';let calls=0;
 const r=await relayPublicListingPhoto(url,async(u,opts)=>{calls++;assert.equal(opts.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://example.com/secret'}});});
 assert.equal(r.status,503);assert.equal(r.headers.get('X-Pelak-Photo-Result'),'upstream-redirect');assert.equal(r.headers.get('Location'),null);assert.equal(calls,1);
 for(const [status,label] of [[403,'upstream-4xx'],[503,'upstream-5xx']]){
  const out=await relayPublicListingPhoto(url,async()=>new Response(null,{status}));assert.equal(out.headers.get('X-Pelak-Photo-Result'),label);
 }
 const err=await relayPublicListingPhoto(url,async()=>{throw new Error('private upstream token not to be returned')});
 assert.equal(err.headers.get('X-Pelak-Photo-Result'),'fetch-error');assert.equal(await err.text(),'');
});
