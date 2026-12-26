import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// ONLY a fresh, memory-backed PGlite instance. No connection string or live database.
const {PGlite}=await import(process.env.PELAK_PGLITE_MODULE||'@electric-sql/pglite');
const fixture=await readFile(new URL('./other-category-local-fixture.sql',import.meta.url),'utf8');
const migration=await readFile(new URL('../staging/category-listings/draft-other-category-20261226.sql',import.meta.url),'utf8');
const tableNames=['public.pelak_category_listing_drafts','public.pelak_category_public_listings','pelak_category_private.draft_reservations_v2'];
const funNames=['pelak_category_private.approve(uuid)','pelak_category_private.reserve_draft_v2(text,uuid)','pelak_category_private.submit(uuid)','public.pelak_category_review_counts()'];
const affected=new Set(['pelak_category_listing_drafts_category_check','pelak_category_public_listings_category_check','draft_reservations_v2_category_check']);
async function fingerprint(db){
 const c=await db.query("SELECT conrelid::regclass::text relation,conname,pg_get_constraintdef(oid) definition,convalidated FROM pg_constraint WHERE conrelid=ANY(ARRAY["+tableNames.map(t=>"'"+t+"'::regclass").join(',')+"]) AND contype='c' ORDER BY 1,2");
 const f=await db.query("SELECT oid::regprocedure::text signature,pg_get_functiondef(oid) definition,md5(pg_get_functiondef(oid)) fingerprint,proacl::text acl,proowner,prosecdef,proconfig FROM pg_proc WHERE oid=ANY(ARRAY["+funNames.map(t=>"'"+t+"'::regprocedure").join(',')+"]) ORDER BY 1");
 const t=await db.query("SELECT oid::regclass::text relation,relacl::text acl,relowner,relrowsecurity,relforcerowsecurity FROM pg_class WHERE oid=ANY(ARRAY["+tableNames.map(t=>"'"+t+"'::regclass").join(',')+"]) ORDER BY 1");
 const p=await db.query("SELECT schemaname,tablename,policyname,cmd,roles::text,qual,with_check FROM pg_policies ORDER BY 1,2,3");
 return {checks:c.rows,functions:f.rows,tables:t.rows,policies:p.rows};
}
function restoreFrom(old){
 return "BEGIN; SET LOCAL lock_timeout='3s'; SET LOCAL statement_timeout='30s'; LOCK TABLE "+tableNames.join(',')+" IN ACCESS EXCLUSIVE MODE; DO $guard$ BEGIN IF "+tableNames.map(t=>"EXISTS(SELECT 1 FROM "+t+" WHERE category='other')").join(" OR ")+" THEN RAISE EXCEPTION 'General category has records; do not narrow or restore older functions'; END IF; END $guard$;\n"
 +old.checks.filter(c=>affected.has(c.conname)).map(c=>"ALTER TABLE "+c.relation+" DROP CONSTRAINT "+c.conname+", ADD CONSTRAINT "+c.conname+" "+c.definition+";").join('\n')
 +"\n"+old.functions.map(f=>f.definition+";").join('\n')+"\nCOMMIT;";
}
async function run(withRecord=''){
 const db=new PGlite();
 try{
  await db.exec(fixture);const old=await fingerprint(db);
  assert.equal(old.checks.filter(c=>affected.has(c.conname)).length,3);assert.equal(old.functions.length,4);
  await db.exec(migration);const next=await fingerprint(db);
  assert.equal(next.checks.filter(c=>affected.has(c.conname)&&c.definition.includes("'other'")).length,3);
  assert.notDeepEqual(next.functions.map(f=>f.fingerprint),old.functions.map(f=>f.fingerprint));
  assert.deepEqual(next.functions.map(f=>f.acl),old.functions.map(f=>f.acl));assert.deepEqual(next.policies,old.policies);assert.deepEqual(next.tables,old.tables);
  if(!withRecord){await db.exec(restoreFrom(old));assert.deepEqual(await fingerprint(db),old,'exact old checks/functions/ACL/RLS after zero-record restore');console.log('PASS rollback with zero Other reconstitutes original metadata');}
  else{
   const id='00000000-0000-4000-8000-000000000033',owner='00000000-0000-4000-8000-000000000001',details=JSON.stringify({'متن آگهی':'توضیحات واقعی آزمایشی'});
   if(withRecord==='draft')await db.query("INSERT INTO public.pelak_category_listing_drafts(id,owner_id,category,title,city,details,intent,photo_paths,share_verified_phone) VALUES($1,$2,'other','Synthetic','رشت',$3,'offer',ARRAY['synthetic.jpg'],true)",[id,owner,details]);
   else if(withRecord==='published')await db.query("INSERT INTO public.pelak_category_public_listings(id,category,title,city,details,intent,photo_paths,contact_phone) VALUES($1,'other','Synthetic','رشت',$2,'offer',ARRAY['synthetic.jpg'],'+989000000001')",[id,details]);
   else if(withRecord==='reservation')await db.query("INSERT INTO pelak_category_private.draft_reservations_v2(id,owner_id,attempt_id,category) VALUES($1,$2,$1,'other')",[id,owner]);
   else throw Error('invalid fixture kind');
   try{await db.exec(restoreFrom(old));assert.fail('restoration incorrectly proceeded');}catch(e){assert.match(String(e.message),/General category has records/);await db.exec('ROLLBACK');}
   assert.deepEqual(await fingerprint(db),next,'rollback refused, new compatible metadata remains unchanged');
   const table=tableNames[['draft','published','reservation'].indexOf(withRecord)];const {rows}=await db.query("SELECT count(*) n FROM "+table+" WHERE category='other'");assert.equal(Number(rows[0].n),1);
   console.log('PASS refusal to narrow with one existing Other '+withRecord+'; row and metadata preserved');
  }
 }finally{await db.close();}
}
await run();await run('draft');await run('published');await run('reservation');
