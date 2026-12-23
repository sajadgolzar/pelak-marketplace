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
