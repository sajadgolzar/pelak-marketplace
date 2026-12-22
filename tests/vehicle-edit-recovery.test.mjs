import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=html.slice(html.indexOf('async function pelakValidateVehicleEditRecovery'),html.indexOf('async function fillForm(saved)'));
const id='89c7c065-24d4-4d7d-9f2d-ab4e52f40f27',owner='normal-user',other='another-user',rev='7414b33f-889f-4423-8db2-2fc0d901528a';
function fixture({row={id,user_id:owner,listing_status:'draft'},review='draft',revision={listing_id:id,revision_id:rev,status:'editing',fields:{title:'public'},image_paths:['private/photo.jpg']}}={}){
 let calls=[];
 const ctx={user:{id:owner},pelakReadVehicleReviewState:async(o,i)=>{calls.push(['review',o,i]);return review;},db:{
  from(table){calls.push(['from',table]);const filters={};return {select(cols){calls.push(['select',cols]);return this;},eq(col,val){filters[col]=val;return this;},async maybeSingle(){calls.push(['filters',filters]);return {data:row};}};},
  async rpc(name,payload){calls.push(['rpc',name,payload]);return {data:revision};}
 }};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 return {ctx,calls,verify:edit=>ctx.pelakValidateVehicleEditRecovery(owner,edit)};
}
test('exact owned draft recovery reads only and validates moderation state',async()=>{
 const {verify,calls}=fixture();const result=await verify({id,owner,kind:'draft'});
 assert.equal(result.row.id,id);assert.deepEqual(calls.map(c=>c[0]),['from','select','filters','review']);assert.equal(calls[2][1].user_id,owner);assert.equal(calls[2][1].id,id);
});
test('foreign local snapshot and foreign returned row both rejected',async()=>{
 const first=fixture();await assert.rejects(first.verify({id,owner:other,kind:'draft'}));assert.equal(first.calls.length,0);
 const second=fixture({row:{id,user_id:other,listing_status:'draft'}});await assert.rejects(second.verify({id,owner,kind:'draft'}));assert.ok(!second.calls.some(c=>c[0]==='rpc'||c[0]==='review'));
});
test('a published row can never be restored as a draft or to direct update',async()=>{
 const {verify,calls}=fixture({row:{id,user_id:owner,listing_status:'published'}});
 await assert.rejects(verify({id,owner,kind:'draft'}));assert.ok(!calls.some(c=>c[0]==='rpc'||c[0]==='review'));
});
test('submitted draft blocks restore and never re-submits',async()=>{
 const {verify,calls}=fixture({review:'pending'});await assert.rejects(verify({id,owner,kind:'draft'}));assert.ok(!calls.some(c=>c[0]==='rpc'));
});
test('published recovery requires same private revision; RPC open only, no submit',async()=>{
 const {verify,calls}=fixture({row:{id,user_id:owner,listing_status:'published'}});
 const result=await verify({id,owner,kind:'revision',revision:rev});assert.equal(result.revision.revision_id,rev);
 assert.deepEqual(calls.filter(c=>c[0]==='rpc').map(c=>c[1]),['pelak_open_published_listing_revision']);
});
test('new revision or pending revision cannot be overwritten by saved edit',async()=>{
 for(const data of [{listing_id:id,revision_id:id,status:'editing',fields:{},image_paths:[]},{listing_id:id,revision_id:rev,status:'pending',fields:{},image_paths:[]}]){
  const {verify}=fixture({row:{id,user_id:owner,listing_status:'published'},revision:data});
  await assert.rejects(verify({id,owner,kind:'revision',revision:rev}));
 }
});
