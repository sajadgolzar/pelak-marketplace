import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const staff=readFileSync('pelak-published-revision-review.js','utf8');
const source=html.slice(html.indexOf('function pelakPlanRevisionPhotos'),html.indexOf('function openQuickSaleEditor(id)'));
const initial=['owner/live/front.jpg','owner/live/back.jpg'];
test('ordered revision photos retain originals and replace one slot without changing the live list',()=>{
 const plan=Function(source+';return pelakPlanRevisionPhotos;')();
 assert.deepEqual(plan(initial,[{path:'owner/revision/new.jpg',replace:initial[1]}]),[initial[0],'owner/revision/new.jpg']);
 assert.deepEqual(initial,['owner/live/front.jpg','owner/live/back.jpg']);
 assert.throws(()=>plan([],[]));assert.throws(()=>plan(initial,[{path:'x',replace:'not-attached'}]));
 assert.throws(()=>plan(initial,[{path:initial[0]}]));
});
test('existing published Edit opens the shared form and uses the revision UUID for private uploads and RPC only',async()=>{
 assert.match(html,/b\.onclick=\(\)=>void pelakOpenPublishedRevision\(row\.id,b\)/);
 assert.match(html,/pelakPopulateSellerEditor\(\{\.\.\.data\.fields,id,image_paths:pelakPublishedRevision\.paths\}\)/);
 assert.match(html,/pelakShowListingStep\?\.\(1\)/);
 const calls=[],file={},rev={owner:'owner',id:'live',revision:'revision',paths:initial.slice(),uploads:new WeakMap()};
 const db={storage:{from:()=>({upload:async(path,blob,options)=>{calls.push(['upload',path,options]);return {};}})},rpc:async(name,body)=>{calls.push(['rpc',name,body]);return {data:{status:'pending'}};}};
 const fn=Function('user','$','db','crypto','window','pelakPrepareDraftImage','pelakPhotoStored',source+';return pelakSubmitPublishedRevision;')({id:'owner'},()=>({value:'live'}),db,{randomUUID:()=> 'fresh'},{pelakDraftPhotoReplacement:()=>initial[1]},async()=>({size:12}),async()=>false);
 await fn(rev,{description:'ویرایش محفوظ'},[file]);await fn(rev,{description:'ویرایش محفوظ'},[file]);
 assert.deepEqual(calls[0],['upload','owner/revision/fresh.jpg',{contentType:'image/jpeg',upsert:false}]);
 assert.equal(calls.filter(c=>c[0]==='upload').length,1);
 assert.deepEqual(calls[1],['rpc','pelak_submit_published_listing_revision',{p_revision_id:'revision',p_fields:{description:'ویرایش محفوظ'},p_image_paths:[initial[0],'owner/revision/fresh.jpg']}]);
 assert.doesNotMatch(source,/\.from\('listings'\)|seller_phone/);
});
test('separate staff review shows unapproved images privately and uses source-bound corrected paths',()=>{
 assert.match(staff,/createSignedUrl\(path,180\)/);
 assert.match(staff,/\[owner,row\.listing_id,row\.review_token,source,crypto\.randomUUID\(\)\+'\.jpg'\]/);
 assert.match(staff,/canvas\.toBlob/);
 assert.match(staff,/p_reviewed_image_paths:accepted\?final:null/);
 assert.match(staff,/approve\.disabled=!final\.every\(Boolean\)/);
 assert.doesNotMatch(staff,/getPublicUrl|seller_phone/);
});

test('undefined published endpoint or revoked execute is detected without treating general denials as missing',()=>{
 const source=html.slice(html.indexOf('function pelakRevisionRouteUnavailable'),html.indexOf('function pelakDisablePublishedEdit'));
 const fn=Function(source+';return pelakRevisionRouteUnavailable;')();
 assert.equal(fn({code:'PGRST202'}),true);
 assert.equal(fn({code:'42501',message:'permission denied for function pelak_open_published_listing_revision'}),true);
 assert.equal(fn({code:'42501',message:'not the listing owner'}),false);
 assert.equal(fn(new Error('offline')),false);
});
test('published edits appear in the pending listings queue only with the edited badge',()=>{
 const admin=readFileSync('pelak-admin-sections.js','utf8');
 assert.match(admin,/const sections=\['listings','stats'/);
 assert.doesNotMatch(admin,/revisions:/);
 assert.match(admin,/panes\.listings\.append\(listingTabs,draftArea,stats,pendingEdits,filter,listing\)/);
 assert.match(staff,/getElementById\('pelakAdminPendingRevisions'\)/);
 assert.match(staff,/section==='listings'&&document\.getElementById\('adminStatusFilter'\)\?\.value==='pending'/);
 assert.match(staff,/el\('span','ویرایش‌شده'\)/);
 assert.match(staff,/!box\.hidden/);
 assert.match(staff,/pelak_my_admin_role/);
});
test('admin queue displays 50 rows and consumes the lookahead without overlapping the next page',()=>{
 assert.match(staff,/rows\.slice\(0,50\)/);
 assert.match(staff,/offset-50/);
 assert.match(staff,/rows\.length>50[\s\S]{1,60}offset\+50/);
});
