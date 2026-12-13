import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from './handler.mjs';
import {reserveSms} from './rate-guard.mjs';

const env={PELAK_SMSIR_HOOK_SECRET:'same-as-existing-quota',IPPANEL_FROM_NUMBER:'+983000505',IPPANEL_PATTERN_CODE:'fixture_PATTERN',IPPANEL_API_KEY:'synthetic-only',IPPANEL_SEND_ENABLED:'true',SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'never-a-real-key'};
const valid={user:{phone:'00989120000000'},sms:{otp:'012345'}};
function req(data=valid,add={},method='POST',asRaw=false){
 return new Request('https://fixture.invalid/functions/v1/send-sms-ippanel',{method,headers:{'webhook-id':'event-fixture','webhook-timestamp':'1700000000','webhook-signature':'fixture-good',...add},...(method==='POST'?{body:asRaw?data:JSON.stringify(data)}:{})});
}
function fixture(opts={}){
 const calls=[];
 const handler=createHandler({getEnv:k=>({...env,...opts.env})[k],
  verify:(secret,raw,headers)=>{calls.push('verify');assert.equal(secret,env.PELAK_SMSIR_HOOK_SECRET);if(headers.get('webhook-signature')!=='fixture-good')throw Error('rejected');return JSON.parse(raw)},
  report:opts.report,
  reserve:async p=>{calls.push(p);if(opts.failure)throw Error('RPC unavailable');return !opts.limited;},
  fetcher:async (...args)=>{calls.push(args);if(opts.timeout)throw Error('timeout unknown acceptance');return opts.reply?.()??Response.json({meta:{status:true},data:{message_outbox_ids:[1234]}})}
 });
 return {handler,calls};
}
test('exact verified payload preserves leading zero and uses top-level 1 recipient',async()=>{
 const {handler,calls}=fixture();assert.equal((await handler(req())).status,200);
 assert.equal(calls[0],'verify');assert.deepEqual(calls[1],{phone:'+989120000000',eventId:'event-fixture',provider:'ippanel',hashSecret:env.PELAK_SMSIR_HOOK_SECRET,url:env.SUPABASE_URL,serviceKey:env.SUPABASE_SERVICE_ROLE_KEY});
 const [url,o]=calls[2];assert.equal(url,'https://edge.ippanel.com/v1/api/send');assert.equal(o.method,'POST');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,env.IPPANEL_API_KEY);
 assert.deepEqual(JSON.parse(o.body),{sending_type:'pattern',from_number:'+983000505',code:'fixture_PATTERN',recipients:['+989120000000'],params:{CODE:'012345'}});
});
test('unsigned, invalid signature and wrong method never reserve or send',async()=>{
 const {handler,calls}=fixture();
 assert.equal((await handler(req(valid,{},'GET'))).status,405);
 assert.equal((await handler(req(valid,{'webhook-signature':''}))).status,401);
 assert.equal((await handler(req(valid,{'webhook-signature':'bad'}))).status,401);
 assert.deepEqual(calls,['verify']);
});
test('disabled, missing shared quota key, malformed sender or pattern never dispatch',async()=>{
 for(const env of [{IPPANEL_SEND_ENABLED:'false'},{PELAK_SMSIR_HOOK_SECRET:''},{IPPANEL_FROM_NUMBER:'example'},{IPPANEL_PATTERN_CODE:'/bad'}]){
  const {handler,calls}=fixture({env});assert.equal((await handler(req())).status,503);assert.ok(calls.length<=1);
 }
});
test('only Iranian numbers and six-digit string OTP; malformed or oversized body is rejected',async()=>{
 const {handler,calls}=fixture();
 assert.equal((await handler(req({user:{phone:'+12025550107'},sms:valid.sms}))).status,400);
 assert.equal((await handler(req({user:valid.user,sms:{otp:123456}}))).status,400);
 assert.equal((await handler(req('x'.repeat(65537),{},'POST',true))).status,400);
 assert.deepEqual(calls,['verify','verify']);
});
test('quota denial and guard failures never call the provider',async()=>{
 for(const [opt,code] of [[{limited:true},429],[{failure:true},503]]) {
  const {handler,calls}=fixture(opt);assert.equal((await handler(req())).status,code);assert.equal(calls.length,2);
 }
});
test('HTTP errors, missing outbox ID, wrong format and timeout all fail without retry',async()=>{
 for(const opt of [{reply:()=>Response.json({meta:{status:false}})},{reply:()=>Response.json({meta:{status:true},data:{message_outbox_ids:[]}})},{reply:()=>Response.json({meta:{status:true},data:{message_outbox_ids:[0]}})},{reply:()=>Response.json({meta:{status:true},data:{message_outbox_ids:[100]}},{status:403})},{timeout:true}]){
  const {handler,calls}=fixture(opt);const res=await handler(req());assert.equal(res.status,502);assert.equal(calls.length,3);assert.ok(!(await res.text()).includes('012345'));
 }
});
test('both providers reserve against the same phone quota without storing the phone',async()=>{
 const B=[];const args={phone:'+989120000000',eventId:'fixture-event',url:env.SUPABASE_URL,serviceKey:env.SUPABASE_SERVICE_ROLE_KEY,hashSecret:env.PELAK_SMSIR_HOOK_SECRET,fetcher:async(u,o)=>{B.push(JSON.parse(o.body));return Response.json(true);}};
 assert.equal(await reserveSms({...args,provider:'smsir'}),true);
 assert.equal(await reserveSms({...args,provider:'ippanel'}),true);
 assert.equal(B[0].p_phone_key,B[1].p_phone_key);assert.notEqual(B[0].p_event_key,B[1].p_event_key);assert.ok(!JSON.stringify(B).includes(args.phone));
});

test('only unambiguous sign-in is allowed',async()=>{
 const {handler,calls}=fixture();
 assert.equal((await handler(req({user:{...valid.user,new_phone:'pending'},sms:valid.sms}))).status,400);
 assert.equal((await handler(req({user:valid.user,sms:{...valid.sms,phone:'invalid'}}))).status,400);
 assert.equal((await handler(req({user:valid.user,sms:{...valid.sms,phone:'+989120000000'}}))).status,200);
 assert.equal(calls.filter(x=>x==='verify').length,3);
 assert.equal(calls.filter(Array.isArray).length,1);
});

test('provider diagnostic excludes upstream contents',async()=>{
 const events=[];
 const {handler}=fixture({report:e=>events.push(e),reply:()=>Response.json({meta:{status:false,message_code:"403-7",message:"private fixture"}},{status:403})});
 assert.equal((await handler(req())).status,502);
 assert.deepEqual(events,[{kind:"rejected_or_unrecognized",status:403,code:"403-7"}]);
});
