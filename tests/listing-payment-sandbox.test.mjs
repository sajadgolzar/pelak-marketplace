import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createHandler, createSandboxGateway } from '../supabase/functions/pelak-listing-payment/core.mjs';

const OWNER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const LISTING = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ANOTHER = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const KEY = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const KEY2 = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const AUTH = 'S' + '1'.repeat(35);
const AUTH2 = 'S' + '2'.repeat(35);
const HOOK = 'https://fixture.invalid/functions/v1/pelak-listing-payment/callback';

async function fixture() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.listings (id uuid primary key, user_id uuid not null, listing_status text not null);
    insert into public.listings values ('${LISTING}','${OWNER}','draft'), ('${ANOTHER}','${OTHER}','draft');`);
  await db.exec(await readFile(new URL('../supabase/migrations/20261209114120_pelak_listing_payment_foundation.sql', import.meta.url), 'utf8'));
  return db;
}

test('SQL: defaults off, free drafts unchanged, anon/authenticated cannot mutate or read orders', async () => {
  const db = await fixture();
  try {
    await assert.rejects(db.query('select public.pelak_sandbox_checkout_start($1,$2,$3,$4)',[OWNER,LISTING,'vip',KEY]), /sandbox_disabled/);
    const disabled = await db.query('select code,enabled,amount_irr from pelak_payment.sandbox_plans order by code');
    assert.deepEqual(disabled.rows.map(r => [r.enabled,r.amount_irr]), [[false,null],[false,null]]);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select public.pelak_sandbox_checkout_lookup($1)',[AUTH]), /permission denied/);
    await assert.rejects(db.query('select * from pelak_payment.sandbox_orders'), /permission denied/);
    await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int as n from public.listings')).rows[0].n,2);
  } finally { await db.close(); }
});

test('SQL: owner/plan binding, server price, no duplicate active orders, mismatches refused, repeat verification safe', async () => {
  const db = await fixture();
  try {
    await db.exec("update pelak_payment.sandbox_settings set checkout_enabled=true; update pelak_payment.sandbox_plans set enabled=true,amount_irr=15000 where code='vip'; set role service_role;");
    const call = async (method, args) => (await db.query(`select public.pelak_sandbox_checkout_${method}(${args.map((_,i)=>'$'+(i+1)).join(',')}) as value`, args)).rows[0].value;
    await assert.rejects(call('start',[OTHER,LISTING,'vip',KEY]), /listing_unavailable/);
    await assert.rejects(call('start',[OWNER,LISTING,'pro',KEY]), /plan_unavailable/);
    await assert.rejects(call('start',[OWNER,LISTING,'normal',KEY]), /plan_unavailable/);
    const order = await call('start',[OWNER,LISTING,'vip',KEY]);
    assert.equal(order.amount_irr,15000);
    assert.equal(order.created,true);
    assert.equal((await call('start',[OWNER,LISTING,'vip',KEY2])).id,order.id);
    assert.equal((await call('start',[OWNER,LISTING,'vip',KEY])).created,false);
    assert.equal(await call('bind',[order.id,AUTH]),true);
    assert.equal(await call('bind',[order.id,AUTH2]),false);
    assert.equal(await call('record_verification',[order.id,AUTH2,15000,'1234']),false);
    assert.equal(await call('record_verification',[order.id,AUTH,1500,'1234']),false);
    assert.equal(await call('record_verification',[order.id,AUTH,15000,'1234']),true);
    assert.equal(await call('record_verification',[order.id,AUTH,15000,'1234']),true);
    assert.equal(await call('record_verification',[order.id,AUTH,15000,'9999']),false);
  } finally { await db.close(); }
});

test('gateway sends exact IRR and a sandbox-only HTTPS endpoint, requires a valid verification receipt', async () => {
  const calls = [];
  let verifyResult = { code: 100, ref_id: '4567' };
  const gateway = createSandboxGateway({ merchantId: OWNER, callback: HOOK, fetcher: async (url, opts) => {
    calls.push([url, JSON.parse(opts.body),opts.redirect]);
    return Response.json({ data: url.endsWith('/request.json') ? { code:100,authority:AUTH } : verifyResult });
  } });
  assert.equal(await gateway.start(15000),AUTH);
  assert.equal(await gateway.verify(AUTH,15000),'4567');
  assert.equal(calls[0][0],'https://sandbox.zarinpal.com/pg/v4/payment/request.json');
  assert.deepEqual([calls[0][1].amount,calls[0][1].currency,calls[0][2]],[15000,'IRR','error']);
  assert.deepEqual(calls[1][1],{merchant_id:OWNER,amount:15000,authority:AUTH});
  verifyResult={code:101};
  assert.equal(await gateway.verify(AUTH,15000),null);
  await assert.rejects(gateway.verify('A'+'4'.repeat(35),15000), /invalid_authority/);
});

test('handler refuses anonymous start, uses server price, and never trusts a bare callback status', async () => {
  let gatewayChecks=0, creates=0, records=0, valid=false, authority=null, state='creating';
  const handler = createHandler({ enabled:true, identify:async (header)=>header==='Bearer demo'?OWNER:null,
    rpc:async (method, data) => {
      if(method==='start') {
        assert.equal(data.p_owner,OWNER); assert.equal(Object.values(data).includes(1),false);
        return {id:LISTING,created:authority===null,state,authority,amount_irr:15000};
      }
      if(method==='bind') {authority=data.p_authority;state='checkout_ready';return true;}
      if(method==='lookup') return data.p_authority===authority?{id:LISTING,state,amount_irr:15000}:null;
      if(method==='record_verification') {records++;state='verified';return true;}
      return false;
    },
    gateway:{start:async (amount)=>{creates++;assert.equal(amount,15000);return AUTH;},verify:async (a,v)=>{gatewayChecks++;assert.equal(a,AUTH);assert.equal(v,15000);return valid?'123':null;}}
  });
  const start = opts => handler(new Request('https://fixture.test/start',{method:'POST',headers:opts,body:JSON.stringify({listing_id:LISTING,request_id:KEY,plan:'vip',amount:1,owner_id:OTHER})}));
  const callback = (a,status) => handler(new Request('https://fixture.test/callback?Authority='+a+'&Status='+status));
  assert.equal((await start()).status,401);
  assert.equal((await start({authorization:'Bearer demo'})).status,200);
  assert.equal((await start({authorization:'Bearer demo'})).status,200);
  assert.equal(creates,1);
  assert.equal((await (await callback(AUTH2,'OK')).json()).state,'not_verified');
  assert.equal((await (await callback(AUTH,'NOK')).json()).state,'not_verified');
  assert.equal(gatewayChecks,0);
  assert.equal((await (await callback(AUTH,'OK')).json()).state,'not_verified');
  assert.equal(records,0);
  valid=true;
  assert.equal((await (await callback(AUTH,'OK')).json()).state,'verified');
  assert.equal((await (await callback(AUTH,'OK')).json()).state,'verified');
  assert.equal(records,1);
  assert.equal((await createHandler({enabled:false})(new Request('https://fixture.test/start'))).status,503);
});
