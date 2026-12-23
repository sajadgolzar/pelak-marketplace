import test from 'node:test';
import assert from 'node:assert/strict';
import {categoryReviewCount,categoryReviewRows,partitionReviewPage} from '../staging/category-listings/pelak-category-admin-queue.mjs';
function mock(response, calls){
 return {from(table){calls.push(['from',table]);const q={then(resolve){resolve(response)}};for(const m of ['select','in','eq','order','range'])q[m]=(...args)=>{calls.push([m,...args]);return q;};return q;}};
}
test('published count covers the RLS-protected active public listing set',async()=>{
 const calls=[];assert.equal(await categoryReviewCount(mock({count:3,error:null},calls),{status:'published',category:'property'}),3);
 assert.deepEqual(calls,[['from','pelak_category_public_listings'],['select','id',{head:true,count:'exact'}],['eq','category','property']]);
});
test('published art is available in administrative listing with no private contact field',async()=>{
 const calls=[],row={id:'art',category:'services',title:'نقاشی'};
 const res=await categoryReviewRows(mock({data:[row],error:null},calls),{status:'published',category:'all',offset:0,limit:30});
 assert.equal(res[0].status,'published');assert.equal(res[0]._pelakCategoryReview,true);
 assert.equal(calls[0][1],'pelak_category_public_listings');assert.ok(!calls.find(x=>x[0]==='select')[1].includes('contact_phone'));
 assert.ok(calls.some(x=>x[0]==='order'&&x[1]==='published_at'&&x[2].ascending===false));
});
test('draft and returned rows are counted with one private RLS protected query',async()=>{
 const calls=[];assert.equal(await categoryReviewCount(mock({count:0,error:null},calls),{status:'draft',category:'all'}),0);
 assert.deepEqual(calls.find(x=>x[0]==='in'),['in','status',['draft','returned']]);
});
test('query errors never become false zero counts; archived is not silently mapped to active ads',async()=>{
 await assert.rejects(categoryReviewCount(mock({count:null,error:{message:'unavailable'}},[]),{status:'draft'}));
 await assert.rejects(categoryReviewCount(mock({count:10},[]),{status:'archived'}));
});
test('mixed admin pagination preserves existing vehicle page and fills category listings',()=>{
 assert.deepEqual(partitionReviewPage({offset:0,limit:30,carCount:15,carRows:15,includeCars:true,includeCategories:true}),{offset:0,limit:15});
});

import {adminControlsReady,categoryInventoryCounts,inventoryCount,categoryAdminAction,categoryReviewCard} from '../staging/category-listings/pelak-category-admin-queue.mjs';
function rpcMock(response,calls=[]){return {rpc:async(name,args)=>{calls.push([name,args]);return response;}};}
test('readiness fails closed on older schema or role rejection',async()=>{
 assert.equal(await adminControlsReady(rpcMock({data:true})),true);
 assert.equal(await adminControlsReady(rpcMock({error:{code:'PGRST202'}})),false);
 assert.equal(await adminControlsReady(rpcMock({data:false})),false);
});
test('inventory groups every category and status with honest zeros, includes sold/expired archive',async()=>{
 const counts=await categoryInventoryCounts(rpcMock({data:[
  {category:'property',status:'draft',total:1},
  {category:'property',status:'archived',total:3},
  {category:'services',status:'published',total:7},
 ]}));
 assert.equal(inventoryCount(counts,'draft','property'),1);
 assert.equal(inventoryCount(counts,'archived'),3);
 assert.equal(inventoryCount(counts,'published'),7);
 assert.equal(inventoryCount(counts,'draft','motor'),0);
 assert.equal(inventoryCount(counts,'pending'),0);
});
test('inventory rejects errors, duplicate groups, unknown categories or invalid counts',async()=>{
 for(const data of [null,[{category:'bad',status:'draft',total:0}],[{category:'property',status:'draft',total:-1}],Array(2).fill({category:'property',status:'draft',total:1})])
  await assert.rejects(categoryInventoryCounts(rpcMock({data})));
 await assert.rejects(categoryInventoryCounts(rpcMock({error:{code:'42501'}})));
});
test('archived page uses protected RPC, bounds pagination and verifies category and status',async()=>{
 let calls=[];
 const res=await categoryReviewRows(rpcMock({data:[{id:'one',status:'admin_removed',category:'property'}]},calls),{status:'archived',category:'property',offset:30,limit:10});
 assert.equal(res[0]._pelakCategoryReview,true);
 assert.deepEqual(calls,[['pelak_category_admin_archived_page_v1',{p_category:'property',p_offset:30,p_limit:10}]]);
 await assert.rejects(categoryReviewRows(rpcMock({data:[{id:'one',status:'published',category:'property'}]}),{status:'archived',category:'all',offset:0,limit:10}));
 await assert.rejects(categoryReviewRows(rpcMock({data:[{id:'one',status:'sold',category:'motor'}]}),{status:'archived',category:'property',offset:0,limit:10}));
});
test('moderation sends exact target category and expected state, and requires positive confirmation',async()=>{
 const calls=[],db=rpcMock({data:true},calls),item={id:'one',category:'property',status:'draft'};
 await categoryAdminAction(db,item,'remove');
 assert.deepEqual(calls,[['pelak_category_admin_listing_action_v1',{p_id:'one',p_category:'property',p_action:'remove',p_expected:'draft'}]]);
 await assert.rejects(categoryAdminAction(db,item,'restore'));
 await assert.rejects(categoryAdminAction(db,{...item,category:'car'},'remove'));
 await assert.rejects(categoryAdminAction(rpcMock({data:false}),item,'remove'));
 await categoryAdminAction(db,{...item,status:'admin_removed'},'restore');
});
function fakeDoc(confirmed){
 return {defaultView:{confirm:()=>confirmed},createElement(tag){return {tag,children:[],dataset:{},isConnected:true,append(...nodes){this.children.push(...nodes)},addEventListener(){},removeEventListener(){}};}};
}
test('draft removal is unavailable before backend verification and canceled confirmation never mutates',async()=>{
 const item={id:'one',category:'property',status:'draft',title:'تست',photo_paths:[]},calls=[];
 const db={...rpcMock({data:true},calls),storage:{from:()=>({})}};
 let refreshed=0,notices=[];
 const opts={active:()=>true,refresh:()=>refreshed++,notice:x=>notices.push(x)};
 try{
  globalThis.PelakCategoryAdminControlsReady=false;
  assert.equal(categoryReviewCard(fakeDoc(true),db,item,opts).children.find(x=>x.tag==='button'),undefined);
  globalThis.PelakCategoryAdminControlsReady=true;
  const cancel=categoryReviewCard(fakeDoc(false),db,item,opts).children.find(x=>x.tag==='button');
  await cancel.onclick();assert.equal(calls.length,0);assert.equal(cancel.disabled,false);assert.equal(refreshed,0);
  const apply=categoryReviewCard(fakeDoc(true),db,item,opts).children.find(x=>x.tag==='button');
  await apply.onclick();assert.equal(calls.length,1);assert.equal(refreshed,1);assert.equal(notices.length,1);
 }finally{delete globalThis.PelakCategoryAdminControlsReady;}
});
