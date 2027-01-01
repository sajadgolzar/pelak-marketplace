import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const env=JSON.parse(readFileSync(process.env.QA_LOCAL_STATUS,'utf8'));
const api=new URL(env.API_URL),db=new URL(env.DB_URL);
assert.equal(api.origin,'http://127.0.0.1:54321');assert.equal(db.hostname,'127.0.0.1');assert.equal(db.port,'54322');
const key=env.ANON_KEY,service=env.SERVICE_ROLE_KEY;assert.ok(key?.length>30&&service?.length>30);
const bytes=readFileSync(process.env.QA_MEDIA+'/raw.jpg');
async function req(path,{method='GET',token=key,apikey=key,body,contentType='application/json'}={}){
 const full=new URL(path,api);assert.equal(full.origin,api.origin);
 return fetch(full,{method,headers:{apikey,Authorization:'Bearer '+token,'Content-Type':contentType},body:body==null?undefined:contentType==='application/json'?JSON.stringify(body):body});
}
async function ok(r,op){r=await r;if(!r.ok)throw Error(op+' returned '+r.status+' '+(await r.text()).slice(0,200));return r}
async function json(r,op){return (await ok(r,op)).json()}
async function account(n,phone=true){
 const password=randomUUID()+'A!9',number='+9891200000'+String(n).padStart(2,'0'),email=randomUUID()+'@example.invalid';
 const identity=phone?{phone:number}:{email};
 const created=await json(await req('/auth/v1/admin/users',{method:'POST',token:service,apikey:service,body:{...identity,password,...(phone?{phone_confirm:true}:{email_confirm:true})}}),'create local account');
 const signed=await json(await req('/auth/v1/token?grant_type=password',{method:'POST',body:{...identity,password}}),'ordinary sign-in');
 assert.equal(signed.user.id,created.id);
 return {id:created.id,token:signed.access_token}
}
function sql(text){execFileSync('psql',[env.DB_URL,'-v','ON_ERROR_STOP=1','-c',text],{stdio:['ignore','ignore','pipe']})}
const [owner,other,staff,unverified]=await Promise.all([account(11),account(12),account(13),account(14,false)]);
sql("INSERT INTO public.stage1_test_admin_roles(user_id,role) VALUES ('"+staff.id+"','super_admin');");
const rpc=(n,body,token)=>req('/rest/v1/rpc/'+n,{method:'POST',body,token});
const reserve=(a,cat,attempt)=>json(rpc('pelak_category_reserve_draft_v2',{p_category:cat,p_attempt_id:attempt},a.token),'reserve');
const encode=p=>p.split('/').map(encodeURIComponent).join('/');
const upload=(path,a)=>req('/storage/v1/object/pelak-category-photos/'+encode(path),{method:'POST',body:bytes,token:a.token,contentType:'image/jpeg'});
const sign=(path,token=key)=>req('/storage/v1/object/sign/pelak-category-photos/'+encode(path),{method:'POST',body:{expiresIn:60},token});
const ownRows=a=>json(req('/rest/v1/pelak_category_listing_drafts?select=id,status,title,photo_paths',{token:a.token}),'own drafts');
const publicRows=id=>json(req('/rest/v1/pelak_category_public_listings?select=id,photo_paths&id=eq.'+id),'public rows');
assert(!(await rpc('pelak_category_reservation_ready_v2',{},key)).ok,'anon capability denied');
assert.equal(await json(rpc('pelak_category_reservation_ready_v2',{},owner.token),'capability'),true);
const idempotency=randomUUID();
const all=await Promise.all(Array.from({length:5},()=>reserve(owner,'motor',idempotency)));
const rid=all[0].id;assert(all.every(x=>x.id===rid&&x.state==='reserved'),'concurrent reservation must be same row');
assert.deepEqual(await ownRows(owner),[],'no phantom draft before fields');
const candidates=Array.from({length:9},()=>rid+'/'+randomUUID()+'.jpg');
const results=await Promise.all(candidates.map(async path=>({path,ok:(await upload(path,owner)).ok})));
const uploaded=results.filter(x=>x.ok).map(x=>x.path);
assert.equal(uploaded.length,8,'8 image cap under concurrent requests');
assert.deepEqual(await ownRows(owner),[],'early uploads must not create real draft');
assert(!(await upload(rid+'/'+randomUUID()+'.jpg',other)).ok,'other owner cannot upload to reservation');
assert(!(await sign(uploaded[0],other.token)).ok,'other owner cannot read reservation photo');
assert(!(await sign(uploaded[0],staff.token)).ok,'staff cannot read abandoned preupload');
assert(!(await sign(uploaded[0])).ok,'anonymous preupload hidden');
const s=await json(sign(uploaded[0],owner.token),'owner signed preupload');
const signedPath=s.signedURL.replace(/^\/storage\/v1/,'');
assert.deepEqual(Buffer.from(await (await ok(await req('/storage/v1'+signedPath),'owner private preupload bytes')).arrayBuffer()),bytes);
const mat={p_reservation_id:rid,p_category:'motor',p_title:'موتور آزمایشی',p_city:'رشت',p_details:'{}',p_intent:'offer',p_amount_toman:1000,p_share_verified_phone:true,p_photo_paths:uploaded};
assert(!(await rpc('pelak_category_materialize_draft_v2',mat,other.token)).ok,'cross owner materialize denied');
const mats=await Promise.all(Array.from({length:3},()=>json(rpc('pelak_category_materialize_draft_v2',mat,owner.token),'materialize')));
assert(mats.every(m=>m.id===rid&&m.status==='draft'));assert.equal((await ownRows(owner)).length,1,'duplicate materialization prevented');
const replay=await json(rpc('pelak_category_materialize_draft_v2',{...mat,p_title:'نباید تغییر کند'},owner.token),'replay');
assert.equal(replay.title,mat.p_title,'replay never mutates prior draft');assert.deepEqual(await publicRows(rid),[]);
await ok(await rpc('pelak_category_draft_submit',{p_id:rid},owner.token),'ordinary submit');
assert.equal((await ownRows(owner))[0].status,'pending');
assert.deepEqual(await publicRows(rid),[]);assert(!(await rpc('pelak_category_approve',{p_id:rid},other.token)).ok);
await ok(await rpc('pelak_category_draft_return',{p_id:rid},staff.token),'manager return');
assert.equal((await ownRows(owner))[0].status,'returned');
await ok(await req('/rest/v1/pelak_category_listing_drafts?id=eq.'+rid,{method:'PATCH',token:owner.token,body:{title:'آگهی ویرایش شده'}}),'owner edit');
await ok(await rpc('pelak_category_draft_submit',{p_id:rid},owner.token),'owner resubmit');
await ok(await rpc('pelak_category_approve',{p_id:rid},staff.token),'manager approve');
assert.equal((await publicRows(rid)).length,1);await ok(await sign(uploaded[0]),'public only after approval');
// This row and the database are synthetic: force the expiration to test the existing
// owner withdrawal -> edit -> moderation -> publication path, without a new renewal API.
sql("UPDATE public.pelak_category_public_listings SET expires_at=now()-interval '1 minute' WHERE id='"+rid+"'");
assert.deepEqual(await publicRows(rid),[],'expired catalog ad is no longer public');
assert(!(await sign(uploaded[0])).ok,'expired photos cannot be signed by anonymous users');
assert(!(await rpc('pelak_category_withdraw',{p_id:rid},other.token)).ok,'another user cannot withdraw the expired ad');
await ok(await rpc('pelak_category_withdraw',{p_id:rid},owner.token),'owner withdraws expired ad for editing');
assert.equal((await ownRows(owner))[0].status,'returned');
await ok(await req('/rest/v1/pelak_category_listing_drafts?id=eq.'+rid,{method:'PATCH',token:owner.token,body:{title:'موتور بازنشانی شده'}}),'owner edits expired ad');
await ok(await rpc('pelak_category_draft_submit',{p_id:rid},owner.token),'owner resubmits expired ad');
assert.deepEqual(await publicRows(rid),[],'resubmission remains private until management approval');
await ok(await rpc('pelak_category_approve',{p_id:rid},staff.token),'manager republishes expired ad');
const republished=await json(req('/rest/v1/pelak_category_public_listings?select=id,expires_at,photo_paths&id=eq.'+rid),'republished ad');
assert.equal(republished.length,1);assert.equal(republished[0].id,rid);assert.ok(Date.parse(republished[0].expires_at)>Date.now());
assert.deepEqual(republished[0].photo_paths,uploaded);assert.equal((await ownRows(owner)).length,1);await ok(await sign(uploaded[0]),'public photo restored after approval');

const doc=await reserve(other,'lost_documents',randomUUID());assert(!(await upload(doc.id+'/'+randomUUID()+'.jpg',other)).ok,'lost documents cannot accept image');
const u=await reserve(unverified,'services',randomUUID());
const uPhoto=u.id+'/'+randomUUID()+'.jpg';await ok(await upload(uPhoto,unverified),'email-only owner may upload a private draft photo before phone verification');
const ud={p_reservation_id:u.id,p_category:'services',p_title:'درخواست تعمیر',p_city:'رشت',p_details:JSON.stringify({'رستهٔ شغلی':'electrician','شرح خدمات':'درخواست تعمیر سیم‌کشی'}),p_intent:'wanted',p_amount_toman:null,p_share_verified_phone:true,p_photo_paths:[uPhoto]};
await ok(await rpc('pelak_category_materialize_draft_v2',ud,unverified.token),'unverified draft materialization');
assert(!(await rpc('pelak_category_draft_submit',{p_id:u.id},unverified.token)).ok,'account phone verification remains required');
const abandoned=await reserve(other,'parts',randomUUID()),abPath=abandoned.id+'/'+randomUUID()+'.jpg';
await ok(await upload(abPath,other),'abandoned reservation upload');
assert.equal(await json(rpc('pelak_category_reservation_cancel_v2',{p_reservation_id:abandoned.id},owner.token),'other owner cancel'),false);
assert.equal(await json(rpc('pelak_category_reservation_cancel_v2',{p_reservation_id:abandoned.id},other.token),'owner cancel'),true);
const abandonList=await json(rpc('pelak_category_abandoned_photos_v2',{},other.token),'owner abandoned list');
assert(abandonList.some(x=>x.path===abPath));assert(!(await json(rpc('pelak_category_abandoned_photos_v2',{},owner.token),'other abandoned list')).some(x=>x.path===abPath));
await ok(await req('/storage/v1/object/pelak-category-photos',{method:'DELETE',token:other.token,body:{prefixes:[abPath]}}),'owner explicitly deletes abandoned upload');
assert(!(await json(rpc('pelak_category_abandoned_photos_v2',{},other.token),'owner abandoned list after cleanup')).some(x=>x.path===abPath));
console.log('PASS isolated real Supabase Auth + PostgreSQL concurrency + PostgREST + Storage: reservation, 8 upload cap, privacy, same-row review and expired republish, phone guard, abandoned owner cleanup.');
