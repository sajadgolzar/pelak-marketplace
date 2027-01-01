import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync('pelak-admin-sections.js','utf8');
const code=source.slice(source.indexOf('  let countActor='),source.indexOf('  // Existing list refresh'));
function fixture({role='super_admin',matching=2,category=[{category:'property',pending_count:3},{category:'motor',pending_count:0}],delay=false}={}){
 const badge=()=>({textContent:'',hidden:true,dataset:{},setAttribute(){}});
 const calls=[];
 const x=vm.createContext({listingBadge:badge(),pendingBadge:badge(),root:{hidden:false,classList:{contains:()=>false}},document:{hidden:false,getElementById:()=>({value:'pending'})},categoryTabs:{hidden:true,children:[],replaceChildren(){}},filter:{querySelector:()=>null},active:null,user:{id:'fixture'},window:{PelakCategories:{adminQueue:{queueLabels:{property:'املاک',motor:'موتورسیکلت'}}}}});
 x.adminUser=()=>x.user?.id;
 let release;
 x.db={rpc:async(name,args)=>{
  calls.push({name,args});
  if(name==='pelak_my_admin_role')return {data:role};
  if(name==='pelak_admin_review_page_v1'){if(delay)await new Promise(r=>release=r);return {data:{matching}};}
  if(name==='pelak_category_review_counts')return Array.isArray(category)?{data:category}:{error:{message:'unavailable'}};
  throw Error('unexpected');
 }};
 vm.runInContext(code,x);
 return {x,calls,release:()=>release(),state:()=>vm.runInContext('countState',x)};
}
test('exact pending counts: car 2 + property 3 + motor 0, not generic drafts',async()=>{
 const f=fixture();await f.x.loadListingCounts();
 assert.equal(f.state().total,5);assert.equal(f.state().byCategory.property,3);
 assert.equal(f.state().byCategory.motor,0);
 assert.equal(f.x.listingBadge.textContent,'۵');assert.equal(f.x.pendingBadge.textContent,'۵');
 assert.equal(f.calls[1].args.p_status,'pending');assert.equal(f.calls[1].args.p_limit,1);
});
test('failed or incomplete category counts never display a false zero or partial total',async()=>{
 for(const category of [null,[{category:'property',pending_count:3}],[{category:'property',pending_count:3},{category:'property',pending_count:3}]]){
  const f=fixture({category});await f.x.loadListingCounts();
  assert.equal(f.state().total,null);assert.equal(f.x.listingBadge.textContent,'—');
 }
});
test('non-owner reviewer gets only permitted car queue, ordinary user gets no count',async()=>{
 const f=fixture({role:'moderator'});await f.x.loadListingCounts();assert.equal(f.state().total,2);
 assert.equal(f.calls.length,2);
 const denied=fixture({role:'member'});await denied.x.loadListingCounts();assert.equal(denied.calls.length,1);assert.equal(denied.x.listingBadge.hidden,true);
});
test('hidden admin panel and logout do not leak stale counts',async()=>{
 const f=fixture({delay:true});const task=f.x.loadListingCounts();
 await new Promise(r=>setImmediate(r));f.x.user=null;f.x.clearListingCounts();f.release();await task;
 assert.equal(f.state(),null);assert.equal(f.x.listingBadge.hidden,true);
 f.x.user={id:'fixture'};f.x.root.hidden=true;const n=f.calls.length;await f.x.loadListingCounts();assert.equal(f.calls.length,n);
});
test('existing moderation refresh triggers pending-count update; lazy script is versioned',()=>{
 const html=readFileSync('index.html','utf8');
 assert.match(readFileSync('pelak-admin-review-core.js','utf8'),/renderAdmin\(\);reviewControls\(\);window\.pelakRefreshAdminPendingCounts\?\.\(\)/);
 assert.match(html,/pelak-admin-sections\.js\?v=18/);
});
