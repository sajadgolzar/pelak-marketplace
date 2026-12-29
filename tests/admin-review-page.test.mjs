import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const controls=html.slice(html.indexOf(' function syncCategoryReviewControls()'),html.indexOf(' const escapeHTML=',html.indexOf(' function syncCategoryReviewControls()')));
const code=controls+html.slice(html.indexOf(' function reviewControls(busy=false)'),html.indexOf(' function adminPhotoOnDemand('));
function fixture({rpc,rejections=[]}={}){
 const nodes=new Map();
 const get=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',value:'draft',disabled:false,replaceChildren(){},classList:{add(){}}});return nodes.get(id)};
 let rendered=0;const calls=[];const notices=[];
 const sample={matching:61,counts:{total:150,draft:61,published:80},rows:[{id:'one',listing_status:'draft',risk_score:70}]};
 const ctx=vm.createContext({get,role:'admin',user:{id:'u'},reviewRequest:0,reviewOffset:0,reviewMatching:0,reviewPageSize:30,adminRows:[],adminPhotoObserver:null,reviewCategory:'all',categoryReviewControls:null,window:{},rpc:async(name,args)=>{calls.push(args);return rpc?rpc(name,args):sample},db:{from:table=>({select:()=>({in:async()=>({data:table==='pelak_listing_rejections'?rejections:[{id:'one',title:'test'}],error:null})})})},notice:(s)=>notices.push(s),renderAdmin:()=>rendered++});
 vm.runInContext(code,ctx);
 return {ctx,get,calls,notices,rendered:()=>rendered};
}
test('administrator receives a bounded page with server totals',async()=>{
 const f=fixture();await f.ctx.refreshAdmin();
 assert.equal(f.calls[0].p_risk,'all');assert.equal(f.calls[0].p_limit,30);assert.equal(f.calls[0].p_status,'draft');
 assert.equal(f.ctx.adminRows.length,1);assert.equal(f.ctx.adminRows[0]._fullReviewAllowed,true);
 assert.equal(f.get('adminPagePrev').disabled,true);assert.equal(f.get('adminPageNext').disabled,false);
 assert.equal(f.get('adminTotal').textContent,'کل آگهی‌ها: '+(150).toLocaleString('fa-IR'));
});
test('risk labels do not imply verified fraud or approval',()=>{
 const f=fixture();assert.equal(f.ctx.adminRiskLabel({listing_status:'draft',risk_score:null}),'هنوز امتیازدهی نشده');
 assert.equal(f.ctx.adminRiskLabel({listing_status:'draft',risk_score:70}),'اولویت بررسی بالا');
 assert.equal(f.ctx.adminRiskLabel({listing_status:'published',risk_score:100}),'');
 assert.match(f.ctx.adminRiskReasons({shared_photo_path:true,similar_listing:true}),/مسیر عکس تکراری/);
});
test('old response is ignored after account switch',async()=>{
 let resolve;const f=fixture({rpc:()=>new Promise(r=>{resolve=r})});
 const task=f.ctx.refreshAdmin();f.ctx.user={id:'different'};
 resolve({matching:1,rows:[{id:'private'}]});await task;
 assert.equal(f.ctx.adminRows.length,0);assert.equal(f.rendered(),0);
});
test('oversized response is rejected',async()=>{
 const f=fixture({rpc:()=>({matching:31,rows:Array.from({length:31},(_,i)=>({id:String(i)}))})});
 await f.ctx.refreshAdmin();assert.equal(f.ctx.adminRows.length,0);assert.equal(f.notices.length,1);
});
test('no full-list RPC and thumbnail loading is viewport driven',()=>{
 const admin=html.slice(html.indexOf('/* PELAK admin extension.'),html.indexOf('<!--',html.indexOf('/* PELAK admin extension.'))>0?html.indexOf('<!--',html.indexOf('/* PELAK admin extension.')):html.indexOf('</script>',html.indexOf('/* PELAK admin extension.')));
 assert.ok(admin.includes("rpc('pelak_admin_review_page_v1'"));assert.ok(!admin.includes("rpc('pelak_admin_list_listings'"));
 assert.ok(admin.includes('adminPhotoObserver.observe(el)'));assert.ok(admin.includes('if(entry.isIntersecting)'));
});test('pending is the selected status; reopening Listings resets the view',()=>{
 assert.match(html,/<input type="hidden" id="adminStatusFilter" value="pending">/);
 assert.doesNotMatch(html,/id="adminRiskFilter"|for="adminStatusFilter"/);
 assert.match(html,/pelak:admin-section.*section!=='listings'.*value='pending'/);
});
test('pending requests keep published listings out even after a concurrent status change',async()=>{
 const f=fixture({rpc:()=>({matching:1,rows:[{id:'one',listing_status:'published'}]})});
 f.get('adminStatusFilter').value='pending';await f.ctx.refreshAdmin();
 assert.equal(f.calls[0].p_status,'pending');assert.equal(f.ctx.adminRows.length,0);
});
test('only public published details omit the redundant listing status',()=>{
 assert.match(html,/const publicGallery=!opts\.admin&&r\.listing_status==='published';/);
 assert.match(html,/if\(publicGallery&&key==='وضعیت آگهی'\)return;/);
 assert.match(html,/if\(opts\.admin\?value!==undefined:pelakListingHasValue\(value\)\)/);
});

test('resubmitted listings keep their edited badge in the pending queue',async()=>{
 const f=fixture({rejections:[{listing_id:'one',review_state:'resubmitted'}]});f.get('adminStatusFilter').value='pending';await f.ctx.refreshAdmin();assert.equal(f.ctx.adminRows[0]._edited,true);assert.equal(f.ctx.adminRows[0].listing_status,'draft');
});
