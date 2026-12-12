import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const env=JSON.parse(readFileSync(process.env.QA_LOCAL_STATUS,'utf8'));
const api=new URL(env.API_URL),db=new URL(env.DB_URL);
assert.equal(api.origin,'http://127.0.0.1:54321');
assert.equal(db.hostname,'127.0.0.1');
assert.equal(db.port,'54322');
const key=env.ANON_KEY, service=env.SERVICE_ROLE_KEY;
assert.ok(typeof key==='string' && key.length>30 && typeof service==='string' && service.length>30);
const bytes=readFileSync(process.env.QA_MEDIA+'/raw.jpg'), masked=readFileSync(process.env.QA_MEDIA+'/masked.jpg');
assert.notDeepEqual(bytes,masked);
async function request(path,{method='GET',token=key,apikey=key,body,contentType='application/json'}={}){
 const full=new URL(path,api);
 assert.equal(full.origin,api.origin);
 return fetch(full,{method,headers:{apikey,Authorization:'Bearer '+token,'Content-Type':contentType},body:body==null?undefined:contentType==='application/json'?JSON.stringify(body):body});
}
async function good(res,operation){
 if(!res.ok) throw Error(operation+' returned '+res.status+' '+(await res.text()).slice(0,200));
 return res;
}
async function account(){
 const email=randomUUID()+'@example.com',password=randomUUID()+'A!9';
 const created=await good(await request('/auth/v1/admin/users',{method:'POST',token:service,apikey:service,body:{email,password,email_confirm:true}}),'create synthetic account');
 const {id}=await created.json();
 const authed=await good(await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}),'synthetic sign-in');
 const {access_token,user}=await authed.json();assert.equal(user.id,id);assert.match(id,/^[a-f0-9-]{36}$/);
 return {id,token:access_token};
}
function sql(text){execFileSync('psql',[env.DB_URL,'-v','ON_ERROR_STOP=1','-c',text],{stdio:['ignore','ignore','pipe']});}
const rpc=(name,body,token)=>request('/rest/v1/rpc/'+name,{method:'POST',body,token});
const objectPath=p=>p.split('/').map(encodeURIComponent).join('/');
const upload=(p,body,token)=>request('/storage/v1/object/car-images/'+objectPath(p),{method:'POST',body,token,contentType:'image/jpeg'});
const sign=(p,token)=>request('/storage/v1/object/sign/car-images/'+objectPath(p),{method:'POST',body:{expiresIn:120},token});
const [seller,reviewer,other]=await Promise.all([account(),account(),account()]);
const listing=randomUUID();
sql(`INSERT INTO public.admin_roles(user_id,role) VALUES ('${reviewer.id}','admin');`);
const old=reviewer.id+'/'+listing+'/'+randomUUID()+'.jpg';
await good(await upload(old,masked,reviewer.token),'upload older staff-reviewed photo');
sql(`BEGIN; ALTER TABLE public.listings DISABLE TRIGGER synthetic_photo_guard;
 INSERT INTO public.listings(id,user_id,description,make,year,currency,engine_cc,image_paths) VALUES ('${listing}','${seller.id}','متن قبلی','سایپا',2022,'AED',13000,ARRAY['${old}']);
 ALTER TABLE public.listings ENABLE TRIGGER synthetic_photo_guard; COMMIT;`);
await good(await sign(old),'anonymous old photo');
const denied=await rpc('pelak_open_published_listing_revision',{p_listing_id:listing},other.token);
assert.equal(denied.status,403);
const revision=await (await good(await rpc('pelak_open_published_listing_revision',{p_listing_id:listing},seller.token),'open')).json();
assert.deepEqual(revision.image_paths,[old]);
assert.equal(revision.fields.description,'متن قبلی');
assert.equal(revision.fields.make,'سایپا');
assert.equal(revision.fields.year-621,1401);
assert.equal(revision.fields.currency,'AED');
assert.equal(revision.fields.engine_cc,13000);
const sourceName=randomUUID();
const raw=seller.id+'/'+revision.revision_id+'/'+sourceName+'.jpg';
await good(await upload(raw,bytes,seller.token),'private owner raw upload');
const rawSigned=await (await good(await sign(raw,seller.token),'owner private read')).json();
const signedRawPath=rawSigned.signedURL.replace(/^\/storage\/v1/,'');
assert.deepEqual(Buffer.from(await (await good(await request('/storage/v1'+signedRawPath),'owner raw bytes')).arrayBuffer()),bytes);
assert.ok(!(await sign(raw)).ok,'anonymous raw access');
assert.ok(!(await sign(raw,other.token)).ok,'unrelated account raw access');
const pending=await (await good(await rpc('pelak_submit_published_listing_revision',{p_revision_id:revision.revision_id,
 p_fields:{description:'س'.repeat(5000),title:'عنوان تازه',make:'هوندا',year:2024},p_image_paths:[old,raw]},seller.token),'submit')).json();
assert.equal(pending.status,'pending');
const view=async()=>await (await good(await request('/rest/v1/listings?id=eq.'+listing+'&select=id,description,image_paths,listing_status,make,year,currency,engine_cc'),'anonymous listing')).json();
assert.deepEqual((await view())[0].image_paths,[old]);
assert.equal((await view())[0].description,'متن قبلی');
const reopened=async()=>await (await good(await rpc('pelak_open_published_listing_revision',{p_listing_id:listing},seller.token),'reopen')).json();
const pendingAgain=await reopened();
assert.equal(pendingAgain.status,'pending');
assert.deepEqual(pendingAgain.fields,pending.fields);
assert.deepEqual(pendingAgain.image_paths,[old,raw]);
const getQueue=async()=>await (await good(await rpc('pelak_admin_published_listing_revisions',{p_offset:0},reviewer.token),'staff queue')).json();
const firstQueue=await getQueue();
assert.equal(firstQueue.length,1);
assert.equal(await (await good(await rpc('pelak_admin_review_published_listing_revision',{p_revision_id:revision.revision_id,
 p_review_token:firstQueue[0].review_token,p_approve:false,p_reviewed_image_paths:null,p_reason:'اصلاح پلاک'},reviewer.token),'reject')).json(),true);
const rejected=await reopened();
assert.equal(rejected.status,'rejected');assert.equal(rejected.rejection_reason,'اصلاح پلاک');
assert.deepEqual(rejected.fields,pending.fields);assert.deepEqual(rejected.image_paths,[old,raw]);
assert.deepEqual((await view())[0].image_paths,[old]);
await good(await rpc('pelak_submit_published_listing_revision',{p_revision_id:revision.revision_id,
 p_fields:rejected.fields,p_image_paths:rejected.image_paths},seller.token),'resubmit');
const queue=await getQueue();assert.equal(queue.length,1);const item=queue[0];
assert.equal(item.revision_id,revision.revision_id);assert.notEqual(item.review_token,firstQueue[0].review_token);
await good(await sign(raw,reviewer.token),'staff signing raw for inspection');
const corrected=reviewer.id+'/'+listing+'/'+item.review_token+'/'+sourceName+'/'+randomUUID()+'.jpg';
await good(await upload(corrected,masked,reviewer.token),'staff prepared copy upload');
assert.ok(!(await sign(corrected)).ok,'staff copy visible before approval');
const review={p_revision_id:revision.revision_id,p_review_token:item.review_token,p_approve:true,p_reviewed_image_paths:[old,corrected],p_reason:null};
const approved=await (await good(await rpc('pelak_admin_review_published_listing_revision',review,reviewer.token),'approve prepared copy')).json();
assert.equal(approved,true);
assert.deepEqual(await view(),[{id:listing,description:'س'.repeat(5000),image_paths:[old,corrected],listing_status:'published',make:'هوندا',year:2024,currency:'AED',engine_cc:13000}]);
await good(await sign(old),'retained old photo after approve');
const final=await (await good(await sign(corrected),'anonymous final photo')).json();
const signedPath=final.signedURL.replace(/^\/storage\/v1/,'');
const actual=Buffer.from(await (await good(await request('/storage/v1'+signedPath),'public masked file content')).arrayBuffer());
assert.deepEqual(actual,masked);
assert.ok(!(await sign(raw)).ok,'raw still private after approval');
console.log('PASS: isolated real Supabase Auth + PostgREST + Storage; raw/old/staff-approved bytes and anonymous visibility');
