import test from 'node:test';import assert from 'node:assert/strict';
import {categoryUploadFailure,createCategoryMediaAPI} from '../staging/category-listings/pelak-category-media.mjs';
import {confirmedCategoryReviewPhone,normalizeCategoryReviewPhone,createCategoryReviewEnrollment} from '../staging/category-listings/pelak-category-review-phone.mjs';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',P='33333333-3333-4333-8333-333333333333',PHONE='+989110000000';
test('phone requirement matches review trigger, with no reliance on email, unconfirmed phone or non-Iran number',()=>{
 for(const u of [null,{}, {email_confirmed_at:'now'},{phone:PHONE},{phone:'+905551234567',phone_confirmed_at:'now'},{phone:'09110000000',phone_confirmed_at:'now'}])assert.equal(confirmedCategoryReviewPhone(u),false);
 for(const phone of [PHONE,PHONE.slice(1)])assert.equal(confirmedCategoryReviewPhone({phone,phone_confirmed_at:'now'}),true);
 for(const p of ['۰۹۱۱۰۰۰۰۰۰۰','00989110000000','989110000000','+98 (911) 000-0000'])assert.equal(normalizeCategoryReviewPhone(p),PHONE);
 assert.equal(normalizeCategoryReviewPhone('+905551234567'),'');
});
test('same owner enrollment is explicitly requested, validates digits and verifies target number, rejects foreign account before OTP',async()=>{
 let uid=A,verified=false,calls=[];const auth={getUser:async()=>({data:{user:{id:uid,...(verified?{phone:PHONE,phone_confirmed_at:'now'}:{email_confirmed_at:'now'})}}}),updateUser:async p=>{calls.push(['send',p]);return {data:{}};},verifyOtp:async p=>{calls.push(['verify',p]);if(p.token==='123456')verified=true;return p.token==='123456'?{data:{}}:{error:{message:'invalid'}};}};
 const flow=createCategoryReviewEnrollment(auth,A);assert.deepEqual(calls,[]);
 await assert.rejects(()=>flow.send('junk'),/درست وارد/);assert.deepEqual(calls,[]);
 await assert.rejects(()=>flow.verify('123456'),/۶ رقم/);assert.deepEqual(calls,[]);
 assert.equal(await flow.send('۰۹۱۱۰۰۰۰۰۰۰'),'sent');assert.deepEqual(calls,[['send',{phone:PHONE}]]);
 uid=B;await assert.rejects(()=>flow.verify('123456'),/حساب کاربری تغییر/);assert.equal(calls.length,1);
 uid=A;await assert.rejects(()=>flow.verify('000000'),/کد تأیید نشد/);assert.equal(await flow.verify('۱۲۳۴۵۶'),'verified');assert.deepEqual(calls.at(-1),['verify',{phone:PHONE,token:'123456',type:'phone_change'}]);
 assert.equal(await flow.send(PHONE),'verified');assert.equal(calls.length,3);
});
test('when view/account becomes stale during request no further OTP operation is possible',async()=>{
 let active=true,finish,calls=0;const auth={getUser:async()=>({data:{user:{id:A}}}),updateUser:()=>new Promise(r=>{finish=r;calls++;}),verifyOtp:async()=>{calls++;throw Error('not called');}};
 const flow=createCategoryReviewEnrollment(auth,A,()=>active);const running=flow.send(PHONE);while(!finish)await new Promise(r=>setTimeout(r,0));active=false;finish({});await assert.rejects(()=>running,/حساب کاربری تغییر/);await assert.rejects(()=>flow.verify('123456'));assert.equal(calls,1);
});
test('known upload failures expose only a user-safe class, never provider secrets or arbitrary body',()=>{
 for(const [value,key] of [[{status:401},'SESSION'],[{status:'403'},'DENIED'],[{statusCode:'413'},'SIZE'],[{status:415},'FORMAT'],[{status:429},'RATE'],[{status:409},'CONFLICT'],[{status:502},'SERVER'],[{name:'StorageUnknownError'},'NETWORK'],[{status:400},'UNKNOWN']]){
  const error=categoryUploadFailure({...value,message:'secret-account-path'});assert.equal(error.code,'PELAK_PHOTO_'+key);assert.match(error.message,/عکس محفوظ است/);assert.doesNotMatch(error.message,/secret/);
 }
});
test('reservation upload uses the original candidate once, confirms exact lost-response object only, never overwrites',async()=>{
 const jpeg=new Blob(['jpeg'],{type:'image/jpeg'});let matched=false,fail='403',uploads=0,lists=0;
 const db={auth:{getUser:async()=>({data:{user:{id:A}}})},storage:{from:(bucket)=>{assert.equal(bucket,'pelak-category-photos');return {upload:async(path,blob,opts)=>{uploads++;assert.equal(path,B+'/'+P+'.jpg');assert.equal(blob,jpeg);assert.deepEqual(opts,{contentType:'image/jpeg',cacheControl:'120',upsert:false});return fail?{error:{status:fail,message:'secret'}}:{data:{path}};},list:async(id,options)=>{lists++;assert.equal(id,B);assert.deepEqual(options,{search:P+'.jpg'});return {data:[{name:P+'.jpg',metadata:{size:matched?jpeg.size:jpeg.size+1}}]};},download:async(path)=>{assert.equal(path,B+'/'+P+'.jpg');return {data:jpeg};}};}}};
 const api=createCategoryMediaAPI(db);const call=()=>api.uploadReserved(B,jpeg,{photoId:P,jpeg,owner:A});await assert.rejects(call,e=>e.code==='PELAK_PHOTO_DENIED');assert.equal(uploads,1);assert.equal(lists,0);
 fail='409';matched=true;assert.equal(await call(),B+'/'+P+'.jpg');assert.equal(uploads,2);assert.equal(lists,1);
 fail='';assert.equal(await call(),B+'/'+P+'.jpg');assert.equal(uploads,3);assert.equal(lists,1);
 await assert.rejects(()=>api.uploadReserved(B,jpeg,{photoId:P,jpeg,owner:B}),/حساب کاربری تغییر/);assert.equal(uploads,3);
});
