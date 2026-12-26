import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// Requires PGlite 0.3.15 (PG17) in an isolated disposable in-memory instance.
// No connection URL, credentials, or live writes accepted.
const {PGlite}=await import(process.env.PELAK_PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',M='00000000-0000-4000-8000-000000000003',id='00000000-0000-4000-8000-000000000010',id2='00000000-0000-4000-8000-000000000011';
const run=(s,p=[])=>db.query(s,p);
const role=async name=>{await db.exec('RESET ROLE');await run("SELECT set_config('request.jwt.claim.sub',$1,false)",[name||'']);await db.exec('SET ROLE '+(name?'authenticated':'anon'));};
const privileged=async()=>{await db.exec('RESET ROLE');await run("SELECT set_config('request.jwt.claim.sub','',false)");};
const reject=(s,p,regex)=>assert.rejects(run(s,p),regex);
const counts=async()=>{await privileged();const r=await run("SELECT (SELECT count(*) FROM public.pelak_category_listing_drafts WHERE category='other') drafts,(SELECT count(*) FROM public.pelak_category_public_listings WHERE category='other') public,(SELECT count(*) FROM pelak_category_private.draft_reservations_v2 WHERE category='other') reservations");return Object.fromEntries(Object.entries(r.rows[0]).map(([k,v])=>[k,Number(v)]));};
try{
 await db.exec(await readFile(new URL('./other-category-local-fixture.sql',import.meta.url),'utf8'));
 const sql=await readFile(new URL('../staging/category-listings/draft-other-category-20261226.sql',import.meta.url),'utf8');
 await role(A);await reject("SELECT pelak_category_private.reserve_draft_v2('other',$1)",[id],/PELAK_RESERVATION_INVALID/);
 await privileged();
 const policy=await run("SELECT schemaname,tablename,policyname,cmd,qual,with_check FROM pg_policies ORDER BY 1,2,3");
 const grants=await run("SELECT proname,proacl::text acl FROM pg_proc WHERE proname IN ('reserve_draft_v2','submit','approve','pelak_category_review_counts') ORDER BY proname");
 await db.exec(sql);assert.deepEqual(await counts(),{drafts:0,public:0,reservations:0});
 assert.deepEqual((await run("SELECT schemaname,tablename,policyname,cmd,qual,with_check FROM pg_policies ORDER BY 1,2,3")).rows,policy.rows);
 assert.deepEqual((await run("SELECT proname,proacl::text acl FROM pg_proc WHERE proname IN ('reserve_draft_v2','submit','approve','pelak_category_review_counts') ORDER BY proname")).rows,grants.rows);
 // owner reservation + idempotency, exact category
 await role(A);const r1=await run("SELECT pelak_category_private.reserve_draft_v2('other',$1) r",[id]);const r2=await run("SELECT pelak_category_private.reserve_draft_v2('other',$1) r",[id]);assert.deepEqual(r1.rows,r2.rows);assert.equal(r1.rows[0].r.category,'other');await reject("SELECT pelak_category_private.reserve_draft_v2('newspaper',$1)",[id],/PELAK_RESERVATION_INVALID/);
 await role(B);const rB=await run("SELECT pelak_category_private.reserve_draft_v2('other',$1) r",[id]);assert.notEqual(rB.rows[0].r.id,r1.rows[0].r.id);
 // normal owner draft insert through RLS, not testing storage itself in this harness
 await role(A);const base=[id,A,'آگهی عمومی','رشت',JSON.stringify({'متن آگهی':'توضیحات واقعی یک آگهی عمومی'}),[id+'/photo.jpg']];
 const ins="INSERT INTO public.pelak_category_listing_drafts(id,owner_id,category,title,city,details,intent,photo_paths,share_verified_phone) VALUES($1,$2,'other',$3,$4,$5,'offer',$6,true)";
 await run(ins,base);await reject(ins,[id2,B,...base.slice(2)],/row-level security/);
 await reject(ins.replace("'offer'","'wanted'"),[id2,A,...base.slice(2)],/check constraint/);
 // Defence-in-depth: deliberately remove the existing intent check in this disposable fixture.
 // Production still retains both original intent CHECKs; this simulates a malformed pending row.
 await privileged();await db.exec('ALTER TABLE public.pelak_category_listing_drafts DROP CONSTRAINT pelak_category_listing_drafts_check');
 await run("UPDATE public.pelak_category_listing_drafts SET intent='wanted',photo_paths='{}' WHERE id=$1",[id]);
 await role(A);await reject('SELECT pelak_category_private.submit($1)',[id],/General listings must be offers/);
 await privileged();await run("UPDATE public.pelak_category_listing_drafts SET status='pending' WHERE id=$1",[id]);
 await role(M);await reject('SELECT pelak_category_private.approve($1)',[id],/General listings must be offers/);
 await privileged();await run("UPDATE public.pelak_category_listing_drafts SET intent='offer',status='draft',photo_paths=$2 WHERE id=$1",[id,base[5]]);
 await db.exec("ALTER TABLE public.pelak_category_listing_drafts ADD CONSTRAINT pelak_category_listing_drafts_check CHECK(intent IN('offer','wanted') AND (intent='offer' OR category IN('services','car_wanted','motor','parts','property','stay')) AND (category<>'car_wanted' OR intent='wanted'))");
 await role(B);assert.equal((await run("SELECT id FROM public.pelak_category_listing_drafts WHERE id=$1",[id])).rows.length,0);await reject('SELECT pelak_category_private.submit($1)',[id],/Draft is unavailable/);await reject('SELECT pelak_category_private.approve($1)',[id],/insufficient[ _]privilege|42501|permission denied/i);
 await role(A);
 const extra=JSON.stringify({'متن آگهی':'توضیحات واقعی یک آگهی عمومی','private':'fixture-only'});
 await run("UPDATE public.pelak_category_listing_drafts SET details=$2 WHERE id=$1",[id,extra]);await reject('SELECT pelak_category_private.submit($1)',[id],/Unexpected general listing detail/);
 await privileged();await run("UPDATE public.pelak_category_listing_drafts SET status='pending' WHERE id=$1",[id]);await role(M);await reject('SELECT pelak_category_private.approve($1)',[id],/Unexpected general listing detail/);
 await privileged();await run("UPDATE public.pelak_category_listing_drafts SET status='draft' WHERE id=$1",[id]);await role(A);
 await run("UPDATE public.pelak_category_listing_drafts SET details='{}' WHERE id=$1",[id]);await reject('SELECT pelak_category_private.submit($1)',[id],/A valid body is required/);
 await run("UPDATE public.pelak_category_listing_drafts SET details=$2,photo_paths='{}' WHERE id=$1",[id,base[4]]);await reject('SELECT pelak_category_private.submit($1)',[id],/fixture invalid photos/);
 await run("UPDATE public.pelak_category_listing_drafts SET photo_paths=$2,share_verified_phone=false WHERE id=$1",[id,base[5]]);await reject('SELECT pelak_category_private.submit($1)',[id],/Contact consent is required/);
 await run("UPDATE public.pelak_category_listing_drafts SET share_verified_phone=true WHERE id=$1",[id]);await run('SELECT pelak_category_private.submit($1)',[id]);await reject('SELECT pelak_category_private.approve($1)',[id],/insufficient[ _]privilege|42501|permission denied/i);
 await role(null);assert.equal((await run('SELECT id FROM public.pelak_category_listing_drafts')).rows.length,0);assert.equal((await run('SELECT id FROM public.pelak_category_public_listings')).rows.length,0);
 await role(M);const pending=await run("SELECT pending_count FROM public.pelak_category_review_counts() WHERE category='other'");assert.equal(Number(pending.rows[0].pending_count),1);await run('SELECT pelak_category_private.approve($1)',[id]);const after=await run("SELECT pending_count FROM public.pelak_category_review_counts() WHERE category='other'");assert.equal(Number(after.rows[0].pending_count),0);
 await role(null);const pub=await run('SELECT category,title,contact_phone FROM public.pelak_category_public_listings WHERE id=$1',[id]);assert.equal(pub.rows[0].category,'other');assert.equal(pub.rows[0].contact_phone,'+989000000001');assert.equal((await run('SELECT id FROM public.pelak_category_listing_drafts')).rows.length,0);
 const final=await counts();assert.deepEqual(final,{drafts:1,public:1,reservations:2});
 console.log('PASS isolated Other exact guarded migration, unchanged privileges/RLS, two-owner reservation + draft, invalid offer rejection, moderation, anonymous projection');
}finally{await db.close();}
