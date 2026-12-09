import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const slug of ['send-sms','send-sms-smsir']) {
  const root = new URL(`../supabase/functions/${slug}/`, import.meta.url);
  const { signedSmsDestination: destination } = await import(new URL('destination.mjs', root));
  test(`${slug}: chooses signed destination without guessing when changing phone`, () => {
    const phone = '+989120000001', next = '+989120000002';
    assert.equal(destination({user:{phone},sms:{otp:'123456'}}), phone);
    assert.equal(destination({user:{phone,new_phone:next},sms:{phone:next}}), next);
    assert.equal(destination({user:{phone:'',new_phone:next},sms:{phone:next}}), next);
    assert.equal(destination({user:{phone,new_phone:next},sms:{phone}}), phone);
    assert.equal(destination({user:{phone,new_phone:next},sms:{otp:'123456'}}), '');
    assert.equal(destination({user:{phone},sms:{phone:null}}), '');
    assert.equal(destination({user:{phone},sms:{phone:''}}), '');
  });
  test(`${slug}: call remains after signature verification and before SMS reserve`, () => {
    const handler = readFileSync(new URL('index.ts', root), 'utf8');
    const verify = handler.indexOf('.verify(');
    const choose = handler.indexOf('signedSmsDestination(event)');
    const reserve = handler.indexOf('reserveSms(');
    assert.ok(verify >= 0 && verify < choose && choose < reserve);
  });
}
