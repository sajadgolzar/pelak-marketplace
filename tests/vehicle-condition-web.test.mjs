import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync('index.html','utf8');
const review=readFileSync('pelak-listing-review.js','utf8');
test('four controls exist once and are wired for save, edit, and detail display',()=>{
 for(const key of ['body_condition','technical_condition','comprehensive_insurance','third_party_insurance']){
  assert.equal(html.split('id="pelak_'+key+'"').length,2);
  assert.ok(html.includes('r.'+key));
  assert.ok(html.includes('payload[key]'));
  assert.ok(html.includes("value=r[key]??''"));
 }
 assert.ok(review.includes('در انتظار ارسال مجدد فروشنده'));
});
test('classic inline scripts and review script parse',()=>{
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(/\bsrc\s*=|\btype\s*=\s*["'](?:application\/ld\+json|application\/json|module)/i.test(m[1]))continue;
  new vm.Script(m[2]);
 }
 new vm.Script(review);
});
