import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222',M='33333333-3333-4333-8333-333333333333',N='44444444-4444-4444-8444-444444444444';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const candidate=read('./category-listing-review-notifications.sql');
try{
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE SCHEMA storage;
CREATE TABLE auth.users(id uuid PRIMARY KEY,phone text,phone_confirmed_at timestamptz);
INSERT INTO auth.users VALUES('${A}','989121234567',now()),('${B}','989121234568',now()),('${M}','989121234569',now()),('${N}','989121234560',now());
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
CREATE FUNCTION public.pelak_my_admin_role() RETURNS text LANGUAGE sql STABLE AS $$SELECT CASE WHEN auth.uid() IN ('${M}'::uuid,'${N}'::uuid) THEN 'super_admin' ELSE NULL END$$;
CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(),bucket_id text,name text,UNIQUE(bucket_id,name));
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA public,auth,storage TO anon,authenticated; GRANT SELECT,INSERT,DELETE ON storage.objects TO authenticated; GRANT SELECT ON storage.objects TO anon;
CREATE TABLE public.admin_roles(user_id uuid PRIMARY KEY,role text);INSERT INTO public.admin_roles VALUES('${M}','super_admin'),('${N}','super_admin'),('${B}','viewer');
CREATE TABLE public.pelak_push_events(recipient_id uuid REFERENCES auth.users(id),kind text,source_id uuid,UNIQUE(recipient_id,kind,source_id),
 CONSTRAINT pelak_push_events_kind_storefront_check CHECK(kind IN('new_draft','listing_message','support_message','radar_new_listing','radar_price_drop','new_showroom_review','listing_revision_request','new_storefront_review')));
CREATE TABLE public.pelak_android_push_outbox(recipient_id uuid,kind text,source_id uuid);
CREATE FUNCTION public.pelak_android_enqueue_from_push() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN IF NEW.recipient_id IS NOT NULL AND NEW.kind IS DISTINCT FROM 'new_showroom_review' AND NEW.kind IS DISTINCT FROM 'new_storefront_review' THEN
INSERT INTO public.pelak_android_push_outbox(recipient_id,kind,source_id) VALUES(NEW.recipient_id,NEW.kind,NEW.source_id); END IF; RETURN NEW; END $$;
CREATE TRIGGER push_fixture AFTER INSERT ON public.pelak_push_events FOR EACH ROW EXECUTE FUNCTION public.pelak_android_enqueue_from_push();`);
for(const f of ['pelak-category-foundation.sql','pelak-category-safety-release.sql','pelak-property-market-release.sql'])await db.exec(read('./'+f));
const as=async(role,uid='')=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[uid]);if(role)await db.exec('SET ROLE '+role);};
const q=(sql,args=[])=>db.query(sql,args);
const v=async(sql,args=[])=>Object.values((await q(sql,args)).rows[0])[0];
const count=async()=>{await as(null);return Number(await v("select count(*) from public.pelak_push_events where kind='new_draft'"));};
const draft=async(owner,category='motor')=>{
 await as('authenticated',owner);
 return v("insert into public.pelak_category_listing_drafts(category,intent,title,city,details,amount_toman,share_verified_phone) values($1,'wanted','آگهی آزمایشی','رشت','{}',200000000,true) returning id",[category]);
};
const submit=async(owner,id)=>{await as('authenticated',owner);await q('select public.pelak_category_draft_submit($1)',[id]);};
const original=await draft(A);await submit(A,original);
assert.equal(await count(),0,'fixture models the production gap before change');
await as(null); await db.exec(candidate); await db.exec(candidate);
assert.equal(await count(),0,'applying the change is idempotent and does not backfill');
const first=await draft(A);assert.equal(await count(),0,'draft save produces no event');
await as('authenticated',B);await assert.rejects(()=>q('select public.pelak_category_draft_submit($1)',[first]));
assert.equal(await count(),0,'another account cannot submit');
await submit(A,first);assert.equal(await count(),2,'two independent administrators receive one event each');
assert.equal(Number(await v("select count(*) from public.pelak_push_events where recipient_id in ($1,$2)",[A,B])),0,'no owner/viewer notification');
assert.equal(Number(await v("select count(distinct source_id) from public.pelak_push_events")),1,'shared review request identity');
await as('authenticated',A);await assert.rejects(()=>q('select public.pelak_category_draft_submit($1)',[first]));
assert.equal(await count(),2,'duplicate submission does not notify twice');
await as('authenticated',M);await q('select public.pelak_category_draft_return($1)',[first]);assert.equal(await count(),2,'return is not a new request');
await submit(A,first);assert.equal(await count(),4,'a legitimate resubmission generates a fresh review event');
await as('authenticated',M);await q('select public.pelak_category_approve($1)',[first]);assert.equal(await count(),4,'approve does not generate a review request');
assert.equal(Number(await v("select count(distinct source_id) from public.pelak_push_events")),2);
const self=await draft(M);await submit(M,self);assert.equal(await count(),5,'administrator submitting own listing does not notify self');
assert.equal(Number(await v("select count(*) from public.pelak_push_events where recipient_id=$1",[N])),3);
assert.equal(Number(await v("select count(*) from public.pelak_android_push_outbox")),5,'existing Android queue receives the known event kind without schema changes');
assert.equal(await v("select has_function_privilege('authenticated','pelak_category_private.enqueue_review_notification()','EXECUTE')"),false);
assert.equal(await v("select has_function_privilege('anon','pelak_category_private.enqueue_review_notification()','EXECUTE')"),false);
// The trigger is generic across the category column: exercise actual valid service
// submission, with the same validated RPC used by the web/PWA category forms.
await as('authenticated',A);
const service=await v("insert into public.pelak_category_listing_drafts(category,intent,title,city,details,share_verified_phone) values('services','offer','برقکاری آزمایشی','رشت',$1,true) returning id",[JSON.stringify({'رستهٔ شغلی':'electrician','شرح خدمات':'ارائه خدمات برق ساختمان'})]);
await submit(A,service);assert.equal(await count(),7,'actual services RPC notifies both administrators');
await as('authenticated',M);await q('select public.pelak_category_approve($1)',[service]);assert.equal(await count(),7);
await as('authenticated',A);
const property=await v("insert into public.pelak_category_listing_drafts(category,intent,title,city,details,amount_toman,share_verified_phone) values('property','wanted','ملک آزمایشی','رشت',$1,500000000,true) returning id",[JSON.stringify({'نوع ملک':'آپارتمان','نوع درخواست خرید یا اجاره':'خرید'})]);
await submit(A,property);assert.equal(await count(),9,'actual property RPC notifies both administrators');
await as('authenticated',M);await q('select public.pelak_category_approve($1)',[property]);assert.equal(await count(),9);
const pending=await draft(A);
await as(null);await db.exec("ALTER TABLE public.pelak_push_events ADD CONSTRAINT fixture_outage CHECK(kind <> 'new_draft') NOT VALID");
await submit(A,pending);assert.equal(await count(),9,'queue failure does not roll back validated submission');
assert.equal(await v('select status from public.pelak_category_listing_drafts where id=$1',[pending]),'pending');
console.log('PASS isolated category review queue: no backfill, no private drafts, actual authenticated submissions, correct recipients, duplicate guard, resubmission/approval, no self-notification, no direct execute, queue outage safety');
}finally{await db.close();}
