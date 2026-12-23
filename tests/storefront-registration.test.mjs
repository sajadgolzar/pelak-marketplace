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
test('send uses existing RPC; phone refusal is explicit, never bypassed',async()=>{
 const calls=[];const db={auth:{getUser:async()=>({data:{user:{id:'fixture'}}})},rpc:async(name,args)=>{calls.push([name,args]);return {error:{message:'PELAK_VERIFIED_IR_PHONE_REQUIRED'}};}};
 await assert.rejects(storefrontAPI(db).send('test-id'),/PELAK_VERIFIED_IR_PHONE_REQUIRED/);
 assert.deepEqual(calls,[['pelak_storefront_review',{p_id:'test-id',p_return:false}]]);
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
