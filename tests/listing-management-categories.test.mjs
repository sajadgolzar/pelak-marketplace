import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const sql=readFileSync('supabase/migrations/20261212220000_pelak_owner_listing_categories.sql','utf8');
test('owner-only category RPC uses deterministic keys and folds review status without disturbing published listings',()=>{
 assert.match(sql,/declare owner uuid:=auth.uid\(\)/);
 assert.match(sql,/where l.user_id=owner/);
 assert.match(sql,/\(l.created_at,l.id\)<\(p_before_at,p_before_id\)/);
 assert.match(sql,/order by l.created_at desc,l.id desc/);
 assert.ok(sql.indexOf("rejection.review_state='needs_revision'")<sql.indexOf("rejection.review_state='resubmitted'"));
 assert.ok(sql.indexOf("when l.listing_status='published'")<sql.indexOf("rejection.review_state='needs_revision'"));
 assert.match(sql,/l.listing_status='published' and exists/);
 assert.match(sql,/from public,anon,authenticated/);
 assert.match(sql,/grant execute .* to authenticated/);
});
test('existing owner navigation displays six mutually exclusive buckets and asks for an additional real server page',()=>{
 for(const category of ['همه','پیش‌نویس','در انتظار بررسی','نیازمند اصلاح','منتشرشده','بایگانی‌شده'])assert.ok(html.includes(category));
 assert.match(html,/await db\.rpc\('pelak_my_listing_management_page'/);
 assert.match(html,/owned\.length>limit/);
 assert.match(html,/state\.cursors\[state\.page\]=\{created_at:last\.created_at,id:last\.id\}/);
 assert.match(html,/ویرایش در انتظار بررسی؛ نسخهٔ فعلی همچنان منتشر است/);
 assert.match(html,/pelak_resubmit_rejected_listing/);
 assert.match(html,/if\(!db\|\|!owner\)return/);
});
