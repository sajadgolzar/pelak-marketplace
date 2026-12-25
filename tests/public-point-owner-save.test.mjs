import test from 'node:test';
import assert from 'node:assert/strict';
import {draftPublicPointFields} from '../pelak-public-point.mjs';
function fake(cap,city='رشت'){
 const filters=[];let reads=0;
 const db={from(table){let columns; const q={select(c){columns=c;return q;},limit(){return Promise.resolve(cap);},eq(k,v){filters.push([k,v]);return q;},in(k,v){filters.push([k,v]);return q;},maybeSingle(){assert.equal(columns,'city');reads++;return Promise.resolve({data:city===null?null:{city},error:null});}};return q;}};
 return {db,filters,reads:()=>reads};
}
const ready={status:200,error:null}, unknown={status:503,error:{code:'NETWORK'}}, absent={status:400,error:{code:'42703'}};
const nullPair={public_latitude:null,public_longitude:null};
for(const table of ['pelak_category_listing_drafts','pelak_storefront_drafts']){
 const args={id:'row',owner:'owner',category:'test',city:'رشت',fields:{}};
 test(table+' unchanged preserves point under temporary capability failure',async()=>{const f=fake(unknown);assert.deepEqual(await draftPublicPointFields(f.db,table,args),{});assert.deepEqual(f.filters,[['id','row'],['owner_id','owner'],['category','test'],['status',['draft','returned']]]);});
 test(table+' city change with unknown schema blocks stale point',async()=>{const f=fake(unknown);await assert.rejects(draftPublicPointFields(f.db,table,{...args,city:'فومن'}),/تغییر شهر/);});
 test(table+' city change clears old point when ready',async()=>{const f=fake(ready);assert.deepEqual(await draftPublicPointFields(f.db,table,{...args,city:'فومن'}),nullPair);});
 test(table+' known absent schema preserves legacy save',async()=>{const f=fake(absent);assert.deepEqual(await draftPublicPointFields(f.db,table,{...args,city:'فومن'}),{});assert.equal(f.reads(),0);});
 test(table+' new row has no stale point',async()=>{const f=fake(unknown);assert.deepEqual(await draftPublicPointFields(f.db,table,{...args,id:null}),{});assert.equal(f.reads(),0);});
 test(table+' explicit selected or removed point requires known ready',async()=>{const f=fake(unknown);await assert.rejects(draftPublicPointFields(f.db,table,{...args,fields:nullPair}));const g=fake(ready);assert.deepEqual(await draftPublicPointFields(g.db,table,{...args,fields:{public_latitude:37.123456,public_longitude:49.213456}}),{public_latitude:37.12346,public_longitude:49.21346});});
}