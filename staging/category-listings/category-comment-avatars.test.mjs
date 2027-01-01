// Run from repository root: node --test staging/category-listings/category-comment-avatars.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync('pelak-listing-social.js','utf8');
const candidate=readFileSync('staging/category-listings/pelak-category-comment-avatars-STAGING.sql','utf8');
const functions=[...source.matchAll(/ function photoUrl\(path,version\)\{[^\n]+\}/g)].map(m=>m[0].trim());
test('existing shared comment/profile URL helpers constrain bucket and path',()=>{
 assert.equal(functions.length,2);
 const id='11111111-1111-4111-8111-111111111111';
 for(const src of functions){
  const photoUrl=new Function('avatarBucket',src+';return photoUrl')(()=>({getPublicUrl:path=>({data:{publicUrl:'https://example.test/public/pelak-social-avatars/'+path}})}));
  assert.ok(photoUrl(id+'/avatar.jpg','2026-01-01').includes('/pelak-social-avatars/'+id+'/avatar.jpg?v='));
  for(const path of [null,'foreign/'+id+'/avatar.jpg','private/'+id+'/avatar.jpg','https://example.test/private/avatar.jpg',id+'/cover.jpg'])assert.equal(photoUrl(path,''),'');
 }
});
test('migration has only existing public avatar projection, exact guard, and no broad privilege/schema changes',()=>{
 assert.ok(candidate.includes("md5(d)<>'ba80c8f5bf45ee7c3edfb3f25e16509f'"));
 assert.ok(candidate.includes("o.name AS avatar_path,o.updated_at AS avatar_version"));
 assert.ok(candidate.includes("o.bucket_id='pelak-social-avatars' AND o.name=pr.public_id::text||'/avatar.jpg'"));
 assert.ok(candidate.includes('EXECUTE n;'));
 assert.ok(!/CREATE TABLE|ALTER TABLE|ALTER POLICY|GRANT |REVOKE |DELETE FROM|INSERT INTO|UPDATE storage/i.test(candidate));
 assert.ok(!candidate.includes('pelak-storefront-avatars'));
});
