import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reserveSms} from '../supabase/functions/send-sms-smsir/rate-guard.mjs';
const input={phone:'+989000000001',eventId:'synthetic-event',provider:'smsir',url:'https://example.invalid',serviceKey:'synthetic-key',hashSecret:'synthetic-secret'};
test('private reservation payload and explicit approval',async()=>{
 let body;
 assert.equal(await reserveSms({...input,fetcher:async(url,opt)=>{assert.equal(url.pathname,'/rest/v1/rpc/pelak_reserve_sms_send');body=JSON.parse(opt.body);assert.equal(opt.headers.Authorization,'Bearer synthetic-key');return new Response('true')}}),true);
 assert.match(body.p_phone_key,/^[a-f0-9]{64}$/);assert.match(body.p_event_key,/^[a-f0-9]{64}$/);assert.ok(!JSON.stringify(body).includes(input.phone));assert.ok(!JSON.stringify(body).includes(input.eventId));
});
test('quota denial and fail closed',async()=>{
 assert.equal(await reserveSms({...input,fetcher:async()=>new Response('false')}),false);
 await assert.rejects(reserveSms({...input,fetcher:async()=>new Response('{}')}));
 await assert.rejects(reserveSms({...input,fetcher:async()=>new Response('false',{status:503})}));
 await assert.rejects(reserveSms({...input,eventId:'',fetcher:async()=>{throw Error('must not fetch')}}));
});
test('both hooks use identical guard after signature verification and before provider',()=>{
 const p='supabase/functions/';
 assert.equal(readFileSync(p+'send-sms/rate-guard.mjs','utf8'),readFileSync(p+'send-sms-smsir/rate-guard.mjs','utf8'));
 for(const [name,provider] of [['send-sms','api.kavenegar.com'],['send-sms-smsir','api.sms.ir']]){
 const s=readFileSync(p+name+'/index.ts','utf8');const i=s.indexOf('await reserveSms(');assert.ok(i>s.indexOf('.verify('));assert.ok(i<s.indexOf(provider));assert.ok(s.includes('if(!allowed)return reply('));
 }
});
