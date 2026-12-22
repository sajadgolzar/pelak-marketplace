import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('async function pelakReadOwnedVehicleDraft'),html.indexOf('async function saveListing(e)'));
function fixture(){
 const rows=new Map(), state={inserts:0,drop:false,offline:false,denied:false};
 const owner='ordinary-user',context={user:{id:owner},crypto:webcrypto,window:{},pelakNewDraftAttempt:null};
 context.db={from(table){
  let mode='read', data, filters={};
  const query={insert(v){mode='insert';data=v;return this;},update(v){mode='update';data=v;return this;},select(){return this;},eq(k,v){filters[k]=v;return this;},async single(){return this.maybeSingle();},async maybeSingle(){
   if(mode==='insert'){state.inserts++;if(state.offline)return {error:Error('network')};if(rows.has(data.id))return {error:Error('duplicate')};rows.set(data.id,data);return state.drop?{error:Error('lost ACK')}:{data:{id:data.id}};}
   if(state.offline)return {error:Error('network')};
   const row=rows.get(filters.id);
   if(!row||Object.entries(filters).some(([k,v])=>row[k]!==v)||state.denied)return {data:null};
   if(mode==='update'){Object.assign(row,data);return{data:{id:row.id}};}
   return{data:row};
  }};return query;
 }};
 vm.createContext(context);vm.runInContext(source,context);return {context,owner,rows,state};
}
test('first insert response lost; recover exact same row and never duplicate on retry',async()=>{
 const {context,owner,rows,state}=fixture();state.drop=true;
 const one=await context.pelakWriteNewVehicleDraft(owner,{title:'one'});
 const two=await context.pelakWriteNewVehicleDraft(owner,{title:'two'});
 assert.equal(one.id,two.id);assert.equal(rows.size,1);assert.equal(state.inserts,1);
});
test('offline first attempt keeps stable id; later reconnect creates only that id',async()=>{
 const {context,owner,rows,state}=fixture();state.offline=true;
 await assert.rejects(context.pelakWriteNewVehicleDraft(owner,{title:'one'}));
 const id=context.pelakNewDraftAttempt.id;
 state.offline=false;const row=await context.pelakWriteNewVehicleDraft(owner,{title:'two'});
 assert.equal(row.id,id);assert.equal(rows.size,1);
});
test('owner-scoped update verifies actual returned row; zero affected rows cannot pass',async()=>{
 const {context,owner,state}=fixture();const row=await context.pelakWriteNewVehicleDraft(owner,{title:'one'});
 await context.pelakWriteOwnedVehicleDraft(owner,row.id,{title:'two'});
 state.denied=true;await assert.rejects(context.pelakWriteOwnedVehicleDraft(owner,row.id,{title:'three'}));
});
test('account changes never implicitly reuse an attempt from another account',async()=>{
 const {context,owner}=fixture();const row=await context.pelakWriteNewVehicleDraft(owner,{title:'one'});
 context.user={id:'other'};const newRow=await context.pelakWriteNewVehicleDraft('other',{title:'other'});
 assert.notEqual(newRow.id,row.id);await assert.rejects(context.pelakReadOwnedVehicleDraft(owner,row.id));
});
