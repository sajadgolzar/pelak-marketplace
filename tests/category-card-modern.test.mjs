import test from 'node:test';
import assert from 'node:assert/strict';
import {categoryDetailFacts,publicAdURL} from '../staging/category-listings/pelak-category-card.mjs';
import {createCategoryPhotoSigner,categoryPhotoOptions} from '../staging/category-listings/pelak-category-photo.mjs';
const id='11111111-2222-3333-4444-555555555555',paths=[id+'/1.jpg',id+'/2.jpg',id+'/3.jpg'];
const row={id,category:'services',published_at:'2026-01-01',listing_status:'published',expires_at:'2027-01-01'};
function fixture({batchError=false,partial=false,deferred=false}={}){
 let cb,resolve,counts={batch:0,single:0};const db={auth:{onAuthStateChange(fn){cb=fn;}},storage:{from(){return {createSignedUrl(path){counts.single++;return {data:{signedUrl:'https://example.test/one/'+path}};},createSignedUrls(ps){counts.batch++;if(deferred)return new Promise(r=>resolve=()=>r({data:ps.map(path=>({path,signedUrl:'https://example.test/b/'+path}))}));if(batchError)return {error:'failed'};return {data:ps.filter((p,i)=>!partial||i===0).map(path=>({path,signedUrl:'https://example.test/b/'+path}))};}};}}};
 return {db,counts,change:()=>cb('SIGNED_OUT'),resolve:()=>resolve?.()};
}
test('trade name displayed in Persian; unknown internal codes do not leak; descriptions unchanged',()=>{
 assert.deepEqual(categoryDetailFacts({...row,details:JSON.stringify({'رستهٔ شغلی':'craftshop','شرح خدمات':'سایز A3'})}),[['رستهٔ شغلی','فروشگاه محصولات هنری'],['شرح خدمات','سایز A3']]);
 assert.equal(categoryDetailFacts({details:'{"trade_key":"unknown_123"}'})[0][1],'رسته مشخص نشده');
 assert.deepEqual(categoryDetailFacts({details:'not json'}),[]);
});
test('one batch signs multiple original gallery paths, without individual calls',async()=>{
 const f=fixture(),s=createCategoryPhotoSigner(f.db,row,{category:'services',now:()=>Date.parse('2026-04-01')});
 s.primeOriginals(paths);
 const urls=await Promise.all(paths.map(p=>s.sign(p)));
 assert.equal(f.counts.batch,1);assert.equal(f.counts.single,0);assert.ok(urls.every(u=>u.includes('/b/')));
 assert.equal(await s.sign(paths[1]),urls[1]);
});
test('partial batch falls back individually; original retry invalidates cached URL',async()=>{
 const f=fixture({partial:true}),s=createCategoryPhotoSigner(f.db,row,{category:'services',now:()=>Date.parse('2026-04-01')});
 s.primeOriginals(paths);
 const a=s.sign(paths[0]);assert.match(await a,/\/b\//);s.invalidate(paths[0],undefined,a);assert.match(await s.sign(paths[0]),/\/one\//);
 assert.match(await s.sign(paths[1]),/\/one\//);assert.equal(f.counts.single,2);
});
test('batch from previous auth generation is not reused or re-signed',async()=>{
 const f=fixture({deferred:true}),s=createCategoryPhotoSigner(f.db,row,{category:'services',now:()=>Date.parse('2026-04-01')});
 s.primeOriginals(paths);const pending=s.sign(paths[0]);await Promise.resolve();f.change();f.resolve();await assert.rejects(pending,/session changed/);assert.equal(f.counts.single,0);
 assert.match(await s.sign(paths[0]),/\/one\//);
});
test('batch cache is limited to eligible public listings, first-party paths, and originals remain untouched',async()=>{
 const f=fixture(),now=()=>Date.parse('2026-04-01');
 const s=createCategoryPhotoSigner(f.db,{...row,listing_status:'draft'},{category:'services',now});s.primeOriginals(paths);await s.sign(paths[0]);assert.equal(f.counts.batch,0);
 const p=createCategoryPhotoSigner(f.db,row,{category:'services',now});p.primeOriginals(['foreign/photo.jpg']);await Promise.resolve();assert.equal(f.counts.batch,0);
 assert.equal(categoryPhotoOptions({full:true}),undefined);
 assert.ok(categoryPhotoOptions({narrow:true}).transform.width<=640);
});
test('existing public links for all categories preserved',()=>{
 for(const category of ['auto','car_wanted','motor','parts','services','newspaper','jobs','lost_items','lost_documents','roommates','property','business'])assert.ok(publicAdURL({...row,category}));
});
