import test from 'node:test';
import assert from 'node:assert/strict';
import {categoryPhotoOptions,createCategoryPhotoSigner} from '../staging/category-listings/pelak-category-photo.mjs';
const row={id:'11111111-2222-4333-8444-555555555555',published_at:'2026-01-01T00:00:00Z',expires_at:'2026-01-02T00:00:00Z'};
const thumb=categoryPhotoOptions({narrow:true}),desktop=categoryPhotoOptions();
function fixture(){let t=Date.parse('2026-01-01T05:00:00Z'),calls=[],change,fail=false;
 const db={auth:{onAuthStateChange(cb){change=cb;}},storage:{from(bucket){return {async createSignedUrl(path,ttl,opts){calls.push({path,ttl,opts,bucket});if(fail)throw Error('offline');return {data:{signedUrl:'fixture-'+calls.length}};}};}}};
 return {db,calls,now:()=>t,advance:n=>t+=n,change:e=>change(e),fail:v=>fail=v};
}
test('mobile/data-saver category previews use fewer pixels with unchanged quality, full originals unmodified',()=>{
 assert.deepEqual(thumb,{transform:{width:480,quality:68,resize:'contain'}});
 assert.equal(desktop.transform.width,640);assert.equal(categoryPhotoOptions({connection:{effectiveType:'3g'}}).transform.width,480);
 assert.equal(categoryPhotoOptions({connection:{saveData:true}}).transform.width,480);
 assert.equal(categoryPhotoOptions({full:true,narrow:true}),undefined);
});
test('public-card repeat swipe deduplicates pending and successful URLs, never mixes original and variants',async()=>{
 const f=fixture(),s=createCategoryPhotoSigner(f.db,row,{category:'motor',now:f.now});
 const first=s.sign('a',thumb);assert.equal(s.sign('a',thumb),first);
 await first;await s.sign('b',thumb);await s.sign('a',thumb);assert.equal(f.calls.length,2);
 await s.sign('a',desktop);await s.sign('a');assert.equal(f.calls.length,4);assert.equal(f.calls.at(-1).opts,undefined);
 const otherCard=createCategoryPhotoSigner(f.db,row,{category:'motor',now:f.now});await otherCard.sign('a',thumb);assert.equal(f.calls.length,5,'URLs are not shared across cards');
});
test('auth change and TTL invalidate; private rows, expired rows, stores and lost documents never reuse',async()=>{
 const f=fixture(),s=createCategoryPhotoSigner(f.db,row,{category:'motor',now:f.now});
 await s.sign('a',thumb);f.change('SIGNED_OUT');await s.sign('a',thumb);assert.equal(f.calls.length,2);
 f.advance(120001);await s.sign('a',thumb);assert.equal(f.calls.length,3);
 for(const [r,opts] of [[{...row,published_at:null},{category:'motor'}],[{...row,listing_status:'draft'},{category:'auto'}],[{...row,expires_at:'2025-01-01'},{category:'motor'}],[row,{category:'motor',store:true}],[row,{category:'lost_documents'}]]){
  const local=createCategoryPhotoSigner(f.db,r,{...opts,now:f.now}),before=f.calls.length;await local.sign('a',thumb);await local.sign('a',thumb);assert.equal(local.scope(),null);assert.equal(f.calls.length-before,2);
 }
});
test('failed signature and failed image downloads permit retry; session race rejects old signature',async()=>{
 const f=fixture(),s=createCategoryPhotoSigner(f.db,row,{category:'motor',now:f.now});
 f.fail(true);await assert.rejects(s.sign('a',thumb),/offline/);f.fail(false);
 const task=s.sign('a',thumb);await task;s.invalidate('a',thumb,task);await s.sign('a',thumb);assert.equal(f.calls.length,3);
 const stale=s.sign('b',thumb);f.change('SIGNED_IN');await assert.rejects(stale,/session changed/);await s.sign('b',thumb);assert.equal(f.calls.length,5);
});
