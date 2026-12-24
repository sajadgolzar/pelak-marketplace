import test from 'node:test';
import assert from 'node:assert/strict';
import {initialStoreTrade,normalizeStorePhone,verifiedStorePhone,storefrontAPI,storefrontAvatarReady} from '../staging/category-listings/pelak-storefronts.mjs';
import {publicCatalogQuery} from '../staging/category-listings/pelak-category-catalog.mjs';
import {buildAllCategoryQueries} from '../staging/category-listings/pelak-all-category-search.mjs';
test('selected or unique trade transfers to form; ambiguous means choose',()=>{
 assert.equal(initialStoreTrade('craftshop',''), 'craftshop');
 assert.equal(initialStoreTrade('','محصولات هنری'),'craftshop');
 assert.equal(initialStoreTrade('','فروشگاه محصولات هنری'),'craftshop');
 assert.equal(initialStoreTrade('',''), '');
 assert.equal(initialStoreTrade('','هنر'),'');
});
test('Iran mobile confirmation must be explicit, not admin status',()=>{
 assert.equal(normalizeStorePhone('۰۹۱۲۰۰۰۰۰۰۰'),'+989120000000');
 assert.equal(normalizeStorePhone('00989120000000'),'+989120000000');
 assert.equal(normalizeStorePhone('123'),'');
 assert.equal(verifiedStorePhone({phone:'989120000000',phone_confirmed_at:null,role:'super_admin'}),false);
 assert.equal(verifiedStorePhone({phone:'989120000000',phone_confirmed_at:'confirmed'}),true);
 assert.equal(verifiedStorePhone({phone:'982120000000',phone_confirmed_at:'confirmed'}),false);
});
test('web send uses avatar-guard wrapper; phone refusal is explicit, never bypassed',async()=>{
 const calls=[];const db={auth:{getUser:async()=>({data:{user:{id:'fixture'}}})},rpc:async(name,args)=>{calls.push([name,args]);return {error:{message:'PELAK_VERIFIED_IR_PHONE_REQUIRED'}};}};
 await assert.rejects(storefrontAPI(db).send('test-id'),/PELAK_VERIFIED_IR_PHONE_REQUIRED/);
 assert.deepEqual(calls,[['pelak_storefront_submit_with_avatar_v1',{p_id:'test-id'}]]);
});
test('avatar feature disabled when backend migration is unconfirmed',async()=>{
 assert.equal(await storefrontAvatarReady({rpc:async()=>({error:{message:'missing capability'}})}),false);
 assert.equal(await storefrontAvatarReady({rpc:async()=>({data:true})}),true);
});
function mockQueries(){
 const calls=[];
 const make=(table)=>new Proxy({}, {get(_o,k){return (...args)=>{calls.push([table,k,...args]);return make(table);};}});
 return {calls,db:{from:make,rpc:make}};
}
test('independent approved service ads remain in general catalog; store inventory scoped',()=>{
 const {calls,db}=mockQueries();
 publicCatalogQuery(db,{category:'services',intent:'offer'});
 assert.equal(calls.some(c=>c[1]==='not'&&c[2]==='storefront_id'),false);
 const id='00000000-0000-0000-0000-000000000001';
 publicCatalogQuery(db,{category:'services',storefrontId:id});
 assert.ok(calls.some(c=>c[1]==='eq'&&c[2]==='storefront_id'&&c[3]===id));
});
test('all-category catalog includes service ads even without a business storefront',()=>{
 const {calls,db}=mockQueries();
 buildAllCategoryQueries(db,{capabilities:{public:['services','business']}});
 assert.ok(calls.some(c=>c[0]==='pelak_category_public_listings'&&c[1]==='in'&&c[2]==='category'&&c[3].includes('services')));
 assert.equal(calls.some(c=>c[0]==='pelak_category_public_listings'&&c[2]==='storefront_id'),false);
});
import {enrichStorefrontAvatars} from '../staging/category-listings/pelak-storefront-avatar.mjs';
test('avatar enrichment reads only approved IDs and rejects foreign paths',async()=>{
 const id='11111111-2222-4333-8444-555555555555',other='11111111-2222-4333-8444-666666666666',path=id+'/22222222-3333-4444-8555-666666666666.jpg';
 let calls=[];const rows=[{id,name:'A'},{id:other,name:'B'},{id:'invalid',name:'C'}];
 const db={rpc:async()=>({data:true}),from:table=>({select:fields=>({in:async(f,ids)=>{calls.push([table,fields,f,ids]);return {data:[{id,avatar_path:path},{id:other,avatar_path:path},{id:'unrequested',avatar_path:path}]};}})})};
 assert.deepEqual(await enrichStorefrontAvatars(db,rows),[{...rows[0],avatar_path:path},rows[1],rows[2]]);
 assert.deepEqual(calls,[['pelak_public_category_storefronts','id,avatar_path','id',[id,other]]]);
 calls=[];assert.deepEqual(await enrichStorefrontAvatars({...db,rpc:async()=>({error:'not deployed'})},rows),rows);assert.equal(calls.length,0);
 assert.deepEqual(await enrichStorefrontAvatars({...db,from:()=>{throw Error('offline');}},rows),rows);
});
test('avatar RLS correlates outer storage object, not inner storefront name',async()=>{
 const {readFile}=await import('node:fs/promises');
 const s=await readFile(new URL('../staging/category-listings/pelak-storefront-avatar-release.sql',import.meta.url),'utf8');
 assert.equal((s.match(/split_part\(storage\.objects\.name,'\/',1\)/g)||[]).length,3);
 assert.equal((s.match(/s\.avatar_path=storage\.objects\.name/g)||[]).length,2);
 assert.match(s,/s\.avatar_path IS DISTINCT FROM storage\.objects\.name/);
 assert.doesNotMatch(s,/\bs\.avatar_path\s*=\s*name\b/);
});
import {inspectAvatarJpeg} from '../staging/category-listings/pelak-storefront-avatar.mjs';
test('admin avatar inspection rejects spoofed MIME and oversized files',async()=>{
 const fetchBytes=bytes=>async()=>({ok:true,blob:async()=>new Blob([bytes],{type:'image/jpeg'})});
 await assert.rejects(inspectAvatarJpeg('fixture',fetchBytes(new Uint8Array([9,8,7,6]))),/invalid JPEG/);
 await assert.rejects(inspectAvatarJpeg('fixture',fetchBytes(new Uint8Array(1024*1024+1))),/photo size/);
 const frame=(width,height)=>new Uint8Array([255,216,255,192,0,11,8,height>>8,height&255,width>>8,width&255,1,1,17,0,255,217]);
 await assert.rejects(inspectAvatarJpeg('fixture',fetchBytes(frame(65535,65535))),/dimensions/);
 await assert.rejects(inspectAvatarJpeg('fixture',fetchBytes(new Uint8Array([255,216,255,1,255,217]))),/invalid JPEG/);
 const jpeg=await inspectAvatarJpeg('fixture',fetchBytes(frame(64,64)));
 assert.equal(jpeg.type,'image/jpeg');
});
