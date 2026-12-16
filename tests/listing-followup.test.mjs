import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const js=readFileSync('pelak-listing-followup.js','utf8');
const sql=readFileSync('supabase/staged/listing-followup.sql','utf8');
function fixture(){
 const ctx=vm.createContext({});vm.runInContext(js,ctx);
 let uid=null,time=0;const calls=[];
 const tracker=ctx.pelakListingHelp.makeTracker({account:()=>uid,now:()=>time,call:async(name,payload)=>{calls.push(JSON.parse(JSON.stringify([name,payload])));return 'test-attempt';}});
 return {tracker,calls,owner:v=>uid=v,tick:(ms=0)=>{time+=ms;return new Promise(r=>setImmediate(r));}};
}
test('real web entry hook never records guests, edits or another route; repeated routes reuse one open',async()=>{
 const x=fixture();x.tracker.enter('sell',false);await x.tick();assert.equal(x.calls.length,0);
 x.owner('signed-in');x.tracker.enter('mine',false);x.tracker.enter('sell',true);await x.tick();assert.equal(x.calls.length,0);
 x.tracker.enter('sell',false);x.tracker.enter('sell',false);await x.tick();
 assert.deepEqual(x.calls,[['pelak_listing_help_open',null]]);
});
test('input signal is coarse, contains no form field, and saved draft attaches once',async()=>{
 const x=fixture();x.owner('signed-in');x.tracker.enter('sell',false);await x.tick();
 await x.tracker.activity(false);assert.equal(x.calls.length,1);
 await x.tick(61000);await x.tracker.activity(false);await x.tracker.activity(false);
 await x.tracker.saved('draft-id');await x.tracker.saved('draft-id');
 assert.deepEqual(x.calls,[['pelak_listing_help_open',null],['pelak_listing_help_touch',{p_attempt:'test-attempt'}],['pelak_listing_help_touch',{p_attempt:'test-attempt',p_saved_draft:'draft-id'}]]);
});
test('account changes and exits cannot carry the prior attempt to another account',async()=>{
 const x=fixture();x.owner('original');x.tracker.enter('sell',false);await x.tick();
 x.owner('different');x.tracker.accountChanged();await x.tick(61000);await x.tracker.activity(false);await x.tracker.saved('draft');
 assert.equal(x.calls.length,1);
 x.tracker.enter('sell',false);await x.tick();x.tracker.enter('mine',false);
 await x.tick(61000);await x.tracker.activity(false);assert.equal(x.calls.length,2);
});
test('database role, quiet window, account deletion, expiry and verified-contact boundaries are explicit',()=>{
 assert.equal([...sql.matchAll(/is distinct from 'super_admin'/g)].length,3);
 assert.match(sql,/references auth.users\(id\) on delete cascade/);
 assert.match(sql,/interval '1 hour'/);assert.match(sql,/interval '7 days'/);
 assert.match(sql,/cron\.schedule/);assert.match(sql,/from public\.pelak_listing_submissions/);assert.doesNotMatch(sql,/create trigger/);
 assert.match(sql,/returns table\(attempt_id uuid,last_active_at timestamptz,has_draft boolean,can_contact boolean\)/);
 assert.match(sql,/u\.email_confirmed_at is not null/);
 assert.doesNotMatch(sql,/u\.phone|form_contents|ip_address|device_id/);
 assert.match(js,/mailto:/);assert.doesNotMatch(js,/sendEmail|sendMessage|\.fetch/);
});
test('manual SMS is explicitly selected and uses the local composer, not a send endpoint',()=>{
 assert.match(js,/call\('pelak_listing_help_queue_v2'\)/);
 assert.match(js,/else if\(item.can_sms\).*showSms/);
 assert.match(js,/pelak_listing_help_sms_contact/);
 assert.match(js,/link.href='sms:'\+phone/);
 assert.match(js,/navigator.clipboard.writeText\(txt.value\)/);
 assert.match(js,/!active\(seq\)\|\|selected!==ticket/);
 assert.doesNotMatch(js,/sms:.*[?&]body|sendSms|sendMessage|\.fetch/);
});
