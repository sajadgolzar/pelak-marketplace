import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=html.slice(html.indexOf('let pelakAutoPointEditor=null;'),html.indexOf('function clearForm()'))
 .replace("import('/pelak-public-point.mjs?v=2')","Promise.resolve(widget)");
const fields=(x)=>typeof x.public_latitude==='number'&&typeof x.public_longitude==='number'?x:{public_latitude:null,public_longitude:null};
function fixture({ready=true,id='draft-id',readError=null}={}){
 const nodes={country:{value:'ایران'},city:{value:'رشت'},cityProvince:{value:'گیلان'},editingId:{value:id},pelakAutoPublicPoint:{replaceChildren(){}}};
 const owner={id:'fixture-owner'},requests=[];let control;
 const db={from(table){assert.equal(table,'listings');return {select(cols){assert.equal(cols,'public_latitude,public_longitude');return this;},eq(col,val){requests.push([col,val]);return this;},async maybeSingle(){return {data:readError?null:{public_latitude:37.28,public_longitude:49.58},error:readError};}}}};
 const widget={publicPointFields:fields,publicPointReady:async()=>ready,mountPublicPointPicker(host,options){control=options;return {clear(){},dispose(){}};}};
 const ctx=vm.createContext({widget,db,user:owner,$:k=>nodes[k],pelakPublishedRevision:null,document:{addEventListener(){}},window:{},queueMicrotask});
 vm.runInContext(code,ctx);
 return {ctx,nodes,requests,control:()=>control};
}
test('legacy schema omits both keys and does not query the owner row',async()=>{
 const {ctx,requests}=fixture({ready:false});ctx.pelakAutoPointOpen({id:'draft-id'});
 const payload={};await ctx.pelakApplyAutoPoint(payload,'fixture-owner','draft-id');assert.deepEqual(payload,{});
 assert.deepEqual(requests,[]);
});
test('editing preloads only the owned draft; explicit selection persists and changing city clears both',async()=>{
 const {ctx,nodes,requests,control}=fixture();ctx.pelakAutoPointOpen({id:'draft-id'});
 const untouched={};await ctx.pelakApplyAutoPoint(untouched,'fixture-owner','draft-id');
 assert.deepEqual(requests,[['id','draft-id'],['user_id','fixture-owner'],['listing_status','draft']]);
 assert.equal(control().value.public_latitude,37.28);assert.deepEqual(untouched,{});
 const selected={public_latitude:37.3,public_longitude:49.6};control().onChange(selected);
 const payload={};await ctx.pelakApplyAutoPoint(payload,'fixture-owner','draft-id');assert.deepEqual(payload,selected);
 nodes.city.value='لاهیجان';
 const moved={};await ctx.pelakApplyAutoPoint(moved,'fixture-owner','draft-id');assert.deepEqual(moved,{public_latitude:null,public_longitude:null});
});
test('published revision uses its own snapshot and sends only private proposal payload',async()=>{
 const {ctx,requests,control}=fixture({id:'published-id'});
 ctx.pelakPublishedRevision={id:'published-id'};
 const old={id:'published-id',public_latitude:37.25,public_longitude:49.6};
 ctx.pelakAutoPointOpen(old);const payload={};await ctx.pelakApplyAutoPoint(payload,'fixture-owner','published-id');
 assert.deepEqual(requests,[]);assert.equal(control().value.public_latitude,37.25);
 assert.match(html,/await pelakApplyAutoPoint\(payload,owner,id\);\s*if\(revision\)/);
 assert.match(html,/p_fields:payload,p_image_paths:paths/);
 assert.match(html,/if\(publicGallery\)\{\s*const pointHost/);
});
test('a failed readiness probe cannot leave a stale point after a location change',async()=>{
 for(const error of [null,{code:'42703'},new Error('transient transport outage')]){
  const {ctx,nodes,requests}=fixture({ready:false,readError:error});
  ctx.pelakAutoPointOpen({id:'draft-id'});
  const untouched={};await ctx.pelakApplyAutoPoint(untouched,'fixture-owner','draft-id');
  assert.deepEqual(untouched,{});assert.deepEqual(requests,[]);
  nodes.city.value='لاهیجان';
  const changed={},save=ctx.pelakApplyAutoPoint(changed,'fixture-owner','draft-id');
  if(error&&!error.code)await assert.rejects(save,/ذخیره نشد/);
  else {await save;assert.deepEqual(changed,error?{}:{public_latitude:null,public_longitude:null});}
 }
});
