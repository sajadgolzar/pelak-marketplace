import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const migration=readFileSync('supabase/migrations/20261219180000_pelak_published_revision_push.sql','utf8');
const sw=readFileSync('pelak-sw.js','utf8');
const android=readFileSync('supabase/functions/pelak-android-dispatch/index.ts','utf8');
const native=readFileSync('android/app/src/main/java/com/pelakauto/app/MainActivity.java','utf8');

test('only a new pending published-listing revision creates a deduplicated staff push event',()=>{
 assert.match(migration,/after update of status on pelak_operations\.published_listing_revisions/i);
 assert.match(migration,/new\.status\s*=\s*'pending'\s+and\s+old\.status\s+is\s+distinct\s+from\s+new\.status/i);
 assert.match(migration,/a\.role\s+in\s*\('super_admin',\s*'admin'\)/i);
 assert.match(migration,/'listing_revision_request',\s*new\.review_token/i);
 assert.match(migration,/on conflict \(recipient_id, kind, source_id\) do nothing/i);
 assert.match(migration,/exception when others then[\s\S]*must not block/i);
});

test('web and Android clients render revision-request notifications and route to admin',()=>{
 assert.match(sw,/'listing_revision_request'/);
 assert.match(sw,/درخواست ویرایش آگهی/);
 assert.match(sw,/listing_revision_request'\)\s*\? 'admin'/);
 assert.match(android,/listing_revision_request:/);
 assert.match(native,/case "listing_revision_request":[\s\S]*case "admin": return "admin"/);
});
