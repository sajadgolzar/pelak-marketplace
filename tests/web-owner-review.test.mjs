import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync('pelak-listing-review.js','utf8');
test('script parses and reads both authoritative review sources',()=>{
 new vm.Script(code);
 for(const expected of ["from('pelak_listing_rejections')","from('pelak_listing_submissions')","in('listing_id', draftIds)","reviews.error || submissions.error","submitted.has(String(item.id))","در انتظار بررسی مجدد","وضعیت بررسی نامشخص"])assert.ok(code.includes(expected));
});
