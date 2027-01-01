
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();let n=0;
try {
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA storage; CREATE TABLE storage.objects(id uuid primary key,bucket_id text,name text,version text,owner_id text,metadata jsonb,updated_at timestamptz DEFAULT now(),UNIQUE(bucket_id,name));
 CREATE TABLE public.listings(id uuid primary key,user_id uuid,listing_status text,expires_at timestamptz,image_paths text[]);
 CREATE TABLE public.pelak_category_listing_drafts(id uuid primary key,owner_id uuid,status text,photo_paths text[]);
 CREATE TABLE public.pelak_category_public_listings(id uuid primary key,expires_at timestamptz,photo_paths text[], category text DEFAULT 'services', intent text DEFAULT 'offer', published_at timestamptz DEFAULT now(), title text DEFAULT 'fixture', city text DEFAULT 'fixture', storefront_id uuid);
 CREATE TABLE public.pelak_public_category_storefronts(id uuid primary key,category text,published_at timestamptz);
 ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
 GRANT USAGE ON SCHEMA storage TO anon,authenticated,service_role;
 GRANT SELECT ON storage.objects TO anon,authenticated,service_role; GRANT INSERT ON storage.objects TO service_role;
 GRANT SELECT ON public.listings,public.pelak_category_listing_drafts,public.pelak_category_public_listings,public.pelak_public_category_storefronts TO service_role;
 CREATE POLICY original_owner_only ON storage.objects TO authenticated USING(bucket_id IN ('car-images','pelak-category-photos') AND owner_id=current_setting('qa.uid',true));
 `);
 await db.exec(readFileSync(new URL('./schema-draft.sql',import.meta.url),'utf8'));



 const id=n=>'11111111-2222-4333-8444-'+String(n).padStart(12,'0'),alice=id(1),bob=id(2),admin=id(3),car=id(4),cat=id(5),other=id(6),a=id(100),b=id(101),c=id(102),d=id(103),e=id(104),f=id(105),v1=id(200),v2=id(201),thumbVer=id(202),raw=alice+'/'+car+'/'+id(8)+'.jpg',corrected=admin+'/'+car+'/'+id(9)+'.jpg',old=alice+'/'+id(10)+'.jpg',cp=cat+'/'+id(11)+'.jpg',wrong=bob+'/'+other+'/'+id(12)+'.jpg',rev=cat+'/'+id(13)+'.jpg';
 const source=async (oid,bucket,path,version,owner,mime='image/jpeg',size=300000)=>db.query('INSERT INTO storage.objects(id,bucket_id,name,version,owner_id,metadata) VALUES ($1,$2,$3,$4,$5,$6::jsonb)',[oid,bucket,path,version,owner,JSON.stringify({mimetype:mime,size})]);
 const thumb=(oid,src,ver,w=320,opts={})=>source(oid,'pelak-card-thumbs','v1/'+src+'/'+ver+'/'+w+'.webp',thumbVer,admin,opts.mime||'image/webp',opts.size||20000);
 await source(a,'car-images',raw,v1,alice);await source(b,'car-images',corrected,v1,admin);await source(c,'car-images',old,v1,alice);await source(d,'pelak-category-photos',cp,v1,alice);await source(e,'car-images',wrong,v1,bob);await source(f,'pelak-category-photos',rev,v1,alice);
 await db.query("INSERT INTO listings VALUES($1,$2,'published',now()+interval '1 day',$3::text[])",[car,alice,[raw,old,wrong]]);
 await db.query("INSERT INTO pelak_category_listing_drafts VALUES($1,$2,'pending',$3::text[])",[cat,alice,[rev]]);
 await db.query("INSERT INTO pelak_category_public_listings(id,expires_at,photo_paths) VALUES($1,now()+interval '1 day',$2::text[])",[cat,[cp]]);
 async function role(r){await db.exec('RESET ROLE; SET ROLE '+r);}
 async function resolve(kind,listing,slot=1,width=320){await role('service_role');return (await db.query('SELECT * FROM pelak_card_thumb_resolve_v1($1,$2,$3,$4)',[kind,listing,slot,width])).rows[0];}
 const expect=(cond,label)=>{assert.ok(cond,label);console.log('PASS',label);n++};
 expect((await resolve('car',car)).thumb_id===null,'valid published source missing derivative => fallback');
 await role('service_role');await thumb(id(301),a,v1);expect((await resolve('car',car)).thumb_id===id(301),'approved source exact derivative');
 expect((await resolve('car',car,2)).source_id===c,'legacy owner path accepted');
 expect((await resolve('car',car,3))===undefined,'foreign unrelated uploader path rejected');
 expect((await resolve('car',car,1,640))===undefined,'unsupported width cannot resolve');
 expect((await resolve('car',car,9))===undefined,'out-of-range slot cannot resolve');
 expect((await resolve('category',cat)).source_id===d,'category pending revision cannot replace published projection');
 expect((await resolve('category',cat,2))===undefined,'unapproved category revision not discoverable');
 await role('service_role');await thumb(id(302),d,v1);expect((await resolve('category',cat)).thumb_id===id(302),'approved category source exact derivative');
 for(const r of ['anon','authenticated']){await role(r);for(const uid of r==='anon'?['']: [alice,bob]){await db.query("SELECT set_config('qa.uid',$1,false)",[uid]);const res=await db.query("SELECT count(*)::int n FROM storage.objects WHERE bucket_id='pelak-card-thumbs'");expect(res.rows[0].n===0,r+' '+(uid===alice?'owner':uid===bob?'other':'guest')+' no derivative objects');let denied=false;try{await db.query('SELECT * FROM pelak_card_thumb_resolve_v1($1,$2,1,320)',['car',car]);}catch(e){denied=e.code==='42501'}expect(denied,r+' RPC execute denied');}}
 await db.exec('RESET ROLE');await db.query("UPDATE listings SET listing_status='draft' WHERE id=$1",[car]);expect((await resolve('car',car))===undefined,'withdrawn/draft car immediately unavailable despite stored derivative');
 await db.exec('RESET ROLE');await db.query("UPDATE listings SET image_paths=ARRAY[$1],listing_status='published' WHERE id=$2",[corrected,car]);expect((await resolve('car',car)).source_id===b&&(await resolve('car',car)).thumb_id===null,'admin-corrected path replaces original, old raw derivative unreachable');
 await role('service_role');await thumb(id(303),b,v1);expect((await resolve('car',car)).thumb_id===id(303),'corrected approved derivative eligible');
 await db.exec('RESET ROLE');await db.query("UPDATE storage.objects SET version=$1 WHERE id=$2",[v2,b]);expect((await resolve('car',car)).thumb_id===null,'same-path source reupload version invalidates old derivative');
 await role('service_role');await thumb(id(304),b,v2,320,{size:65537});expect((await resolve('car',car)).thumb_id===null,'oversize derivative unavailable');
 await db.exec('RESET ROLE');await db.query("UPDATE listings SET expires_at=now()-interval '1 second' WHERE id=$1",[car]);expect((await resolve('car',car))===undefined,'expired car rejected');
 await db.exec('RESET ROLE');
 await db.query("UPDATE pelak_category_public_listings SET category='lost_documents' WHERE id=$1",[cat]);expect((await resolve('category',cat))===undefined,'noindex sensitive community category excluded');
 await db.exec('RESET ROLE');await db.query("UPDATE pelak_category_public_listings SET category='services',expires_at=NULL,storefront_id=$1 WHERE id=$2",[other,cat]);expect((await resolve('category',cat))===undefined,'indefinite shop listing needs approved storefront');
 await db.exec('RESET ROLE');await db.query("INSERT INTO pelak_public_category_storefronts VALUES($1,'business',now())",[other]);expect((await resolve('category',cat)).thumb_id===id(302),'approved business storefront allows indefinite services offer');
 await db.exec('RESET ROLE');await db.query("DELETE FROM pelak_public_category_storefronts WHERE id=$1",[other]);expect((await resolve('category',cat))===undefined,'withdrawn storefront blocks old indefinite derivative');
 await db.exec('RESET ROLE');await db.query("DELETE FROM pelak_category_public_listings WHERE id=$1",[cat]);expect((await resolve('category',cat))===undefined,'category withdrawn immediately unavailable');
 await db.exec('RESET ROLE');await db.query("UPDATE listings SET expires_at=now()+interval '1 day' WHERE id=$1",[car]);
 await db.exec('RESET ROLE');await db.query('DELETE FROM storage.objects WHERE id=$1',[id(304)]);
 const key=(await resolve('car',car)).thumb_path;
 async function claim(token){await role('service_role');return (await db.query("SELECT pelak_card_thumb_claim_v1('car',$1,1,320,$2,$3) ok",[car,key,token])).rows[0].ok;}
 async function release(token){await role('service_role');return (await db.query("SELECT pelak_card_thumb_release_v1($1,$2) ok",[key,token])).rows[0].ok;}
 await role('service_role');
 expect(!(await db.query("SELECT pelak_card_thumb_claim_v1('car',$1,1,320,$2,$3) ok",[car,'v1/stale/'+v1+'/320.webp',id(400)])).rows[0].ok,'stale source identity cannot claim new version');
 expect(await claim(id(400)),'first generation lease acquired');
 expect(!(await claim(id(401))),'second worker cannot duplicate transform');
 expect(!(await release(id(401))),'wrong token cannot release active lease');
 await db.exec('RESET ROLE');await db.query("UPDATE pelak_thumb_private.claims SET lease_until=now()-interval '1 second' WHERE thumb_path=$1",[key]);
 expect(await claim(id(401)),'expired crashed worker lease reclaimed');
 expect(!(await release(id(400))),'stale token cannot release replacement lease');
 expect(await release(id(401)),'current worker releases lease');
 expect(await claim(id(405)),'lease available after release');
 await role('service_role');expect((await db.query("SELECT pelak_card_thumb_defer_v1($1,$2) ok",[key,id(405)])).rows[0].ok,'failure defers repeated transform');
 expect(!(await claim(id(406))),'failed variant does not immediately retry');
 await db.exec('RESET ROLE');await db.query("DELETE FROM pelak_thumb_private.claims WHERE thumb_path=$1",[key]);
 await source(id(500),'pelak-card-thumbs','old-version-object',v1,admin,'image/webp',30000000);
 expect(!(await claim(id(407))),'all old versions count against hard derivative quota');
 await db.exec('RESET ROLE');await db.query("DELETE FROM storage.objects WHERE id=$1",[id(500)]);
 await source(id(501),'misc','unmetered-object',v1,admin,'image/png',800000000);
 expect(!(await claim(id(407))),'all project buckets count against total storage headroom');
 await db.exec('RESET ROLE');await db.query("DELETE FROM storage.objects WHERE id=$1",[id(501)]);
 await db.exec('RESET ROLE');await thumb(id(304),b,v2);
 expect(!(await claim(id(402))),'already valid prebuilt derivative suppresses new transformation');
 for(const r of ['anon','authenticated']){await role(r);let denied=false;try{await db.query("SELECT pelak_card_thumb_claim_v1('car',$1,1,320,$2,$3)",[car,key,id(403)]);}catch(e){denied=e.code==='42501'}expect(denied,r+' cannot claim jobs')}
 await db.exec('RESET ROLE');await db.query("UPDATE storage.objects SET updated_at=now()-interval '2 days' WHERE bucket_id='pelak-card-thumbs'");
 await role('service_role');let first=(await db.query("SELECT * FROM pelak_card_thumb_candidates_v1(3)")).rows;expect(first.length===1&&first[0].kind==='car'&&first[0].width===400&&first[0].slot===1,'bounded candidates prefer missing primary variant and skip ready');
 let stale=(await db.query("SELECT * FROM pelak_card_thumb_stale_v1(NULL,99)")).rows;expect(stale.length===3&&stale.every(x=>x.thumb_id!==id(304)),'cleanup cap and old versions only, current referenced derivative retained');
 let owned=(await db.query("SELECT * FROM pelak_card_thumb_stale_v1($1,1)",[key])).rows;expect(owned.length===0,'fresh cleanup recheck refuses current published derivative');
 for(const r of ['anon','authenticated']){await role(r);let denied=false;try{await db.query("SELECT * FROM pelak_card_thumb_candidates_v1(1)");}catch(e){denied=e.code==='42501'}expect(denied,r+' cannot enumerate worker candidates')}
 await role('service_role');expect((await db.query('SELECT pelak_card_thumb_reserve_read_v1(320) ok')).rows[0].ok,'service-only read budget reserves cap');
 await db.exec('RESET ROLE');await db.query("UPDATE pelak_thumb_private.read_budget SET requests=499,reserved_bytes=0");
 await role('service_role');expect((await db.query('SELECT pelak_card_thumb_reserve_read_v1(400) ok')).rows[0].ok,'last read reservation allowed');expect(!(await db.query('SELECT pelak_card_thumb_reserve_read_v1(400) ok')).rows[0].ok,'daily read count cap enforced');
 await db.exec('RESET ROLE');await db.query("UPDATE pelak_thumb_private.read_budget SET requests=10,reserved_bytes=49999999");
 await role('service_role');expect(!(await db.query('SELECT pelak_card_thumb_reserve_read_v1(320) ok')).rows[0].ok,'daily read bytes cap enforced');
 await db.exec('RESET ROLE');await db.query("INSERT INTO pelak_thumb_private.read_budget VALUES (current_date-41,1,1)");
 await role('service_role');await db.query('SELECT pelak_card_thumb_prune_bookkeeping_v1()');expect((await db.query('SELECT count(*)::int n FROM pelak_thumb_private.read_budget')).rows[0].n===1,'old bookkeeping pruned, current budget retained');
 for(const r of ['anon','authenticated']){await role(r);let denied=false;try{await db.query("SELECT pelak_card_thumb_reserve_read_v1(320)");}catch(e){denied=e.code==='42501'}expect(denied,r+' cannot reserve read budget')}
 console.log('SYNTHETIC TOTAL',n);
}finally{await db.close();}