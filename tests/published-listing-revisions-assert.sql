BEGIN;
DO $$ BEGIN
 IF has_table_privilege('authenticated','pelak_operations.published_listing_revisions','SELECT')
 OR has_function_privilege('anon','public.pelak_open_published_listing_revision(uuid)','EXECUTE') THEN RAISE EXCEPTION 'public revision access'; END IF;
END $$;
SET LOCAL ROLE authenticated;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000001';
DO $$
DECLARE v jsonb; lid uuid:='20000000-0000-0000-0000-000000000001';
BEGIN
 v:=public.pelak_open_published_listing_revision(lid);
 IF v->>'status'<>'editing' OR v->'fields'->>'description'<>'existing' OR v->'fields' ? 'seller_phone'
    OR v->'image_paths'->>0<>'synthetic-retained-staff-path' THEN RAISE EXCEPTION 'safe prefill failed'; END IF;
 PERFORM set_config('qa.rev',v->>'revision_id',true);
 BEGIN
  PERFORM public.pelak_submit_published_listing_revision((v->>'revision_id')::uuid,'{"seller_phone":"123"}',ARRAY['synthetic-retained-staff-path']); 
  RAISE EXCEPTION 'privileged field accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.pelak_submit_published_listing_revision((v->>'revision_id')::uuid,'{"title":"new"}',
    ARRAY['10000000-0000-0000-0000-000000000001/preupload/40000000-0000-4000-8000-000000000001.jpg']); 
  RAISE EXCEPTION 'arbitrary seller path accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('qa.raw',current_setting('qa.uid')||'/'||(v->>'revision_id')||'/40000000-0000-4000-8000-000000000001.jpg',true);
END $$;
RESET ROLE;
INSERT INTO storage.objects VALUES ('car-images',current_setting('qa.raw'));
SET LOCAL ROLE authenticated;
DO $$
DECLARE v jsonb;
BEGIN
 v:=public.pelak_submit_published_listing_revision(current_setting('qa.rev')::uuid,'{"title":"new","description":"new text"}',
  ARRAY['synthetic-retained-staff-path',current_setting('qa.raw')]);
 IF v->>'status'<>'pending' THEN RAISE EXCEPTION 'submit failed'; END IF;
 IF (SELECT description FROM public.listings LIMIT 1)<>'existing' THEN RAISE EXCEPTION 'public content changed preapproval'; END IF;
END $$;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000002';
SET LOCAL qa.role='moderator';
DO $$ BEGIN
 BEGIN PERFORM public.pelak_open_published_listing_revision('20000000-0000-0000-0000-000000000001'); RAISE EXCEPTION 'non-owner read'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.pelak_admin_published_listing_revisions(); RAISE EXCEPTION 'view permission controlled incorrectly'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL qa.role='admin';
DO $$ BEGIN
 PERFORM set_config('qa.first',(SELECT review_token::text FROM public.pelak_admin_published_listing_revisions()),true);
 BEGIN
  PERFORM public.pelak_admin_review_published_listing_revision(current_setting('qa.rev')::uuid,current_setting('qa.first')::uuid,true,
   ARRAY['synthetic-retained-staff-path',current_setting('qa.raw')]);
  RAISE EXCEPTION 'raw upload became public';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF NOT public.pelak_admin_review_published_listing_revision(current_setting('qa.rev')::uuid,current_setting('qa.first')::uuid,false,NULL,'fix photo') THEN RAISE EXCEPTION 'reject failed'; END IF;
END $$;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000001';
SET LOCAL qa.role='';
DO $$ BEGIN
 IF public.pelak_open_published_listing_revision('20000000-0000-0000-0000-000000000001')->>'rejection_reason'<>'fix photo' THEN
  RAISE EXCEPTION 'rejection not delivered';
 END IF;
 PERFORM public.pelak_submit_published_listing_revision(current_setting('qa.rev')::uuid,'{"title":"new","description":"new text"}',
  ARRAY['synthetic-retained-staff-path',current_setting('qa.raw')]);
END $$;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000002';
SET LOCAL qa.role='super_admin';
DO $$ BEGIN
 PERFORM set_config('qa.latest',(SELECT review_token::text FROM public.pelak_admin_published_listing_revisions()),true);
 PERFORM set_config('qa.final',current_setting('qa.uid')||'/20000000-0000-0000-0000-000000000001/'||current_setting('qa.latest')
  ||'/40000000-0000-4000-8000-000000000001/40000000-0000-4000-8000-000000000002.jpg',true);
 IF public.pelak_admin_review_published_listing_revision(current_setting('qa.rev')::uuid,current_setting('qa.first')::uuid,true,NULL) THEN RAISE EXCEPTION 'stale review replay'; END IF;
END $$;
RESET ROLE;
INSERT INTO storage.objects VALUES ('car-images',current_setting('qa.final'));
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF NOT public.pelak_admin_review_published_listing_revision(current_setting('qa.rev')::uuid,current_setting('qa.latest')::uuid,true,
  ARRAY['synthetic-retained-staff-path',current_setting('qa.final')]) THEN RAISE EXCEPTION 'approve failed'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.listings WHERE description='new text' AND title='new' AND price=100 AND seller_phone='+989100000000'
  AND listing_status='published' AND image_paths=ARRAY['synthetic-retained-staff-path',current_setting('qa.final')]) THEN RAISE EXCEPTION 'unsafe published result'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000001';
DO $$ DECLARE v jsonb; BEGIN
 v:=public.pelak_open_published_listing_revision('20000000-0000-0000-0000-000000000001');
 PERFORM public.pelak_submit_published_listing_revision((v->>'revision_id')::uuid,'{"title":"second"}',
   ARRAY['synthetic-retained-staff-path',current_setting('qa.final')]);
END $$;
RESET ROLE;
UPDATE public.listings SET price=200;
UPDATE public.listings SET price=100;
DO $$ BEGIN
 IF (SELECT status FROM pelak_operations.published_listing_revisions)<>'stale' THEN RAISE EXCEPTION 'pending revision survived intervening seller-field changes'; END IF;
 IF (SELECT count(*) FROM storage.objects)<>4 THEN RAISE EXCEPTION 'retained/raw object was deleted'; END IF;
END $$;
ROLLBACK;

BEGIN;
INSERT INTO public.listings(id,user_id,make,year,currency,description,engine_cc,image_paths) VALUES
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','سایپا',2022,'AED',repeat('س',3501),13000,ARRAY['synthetic-retained-staff-path']);
INSERT INTO public.listings(id,user_id,make,year,expires_at,image_paths) VALUES
 ('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','هوندا',2024,now()-interval '1 day',ARRAY['synthetic-retained-staff-path']);
SET LOCAL ROLE authenticated;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000001';
DO $$
DECLARE v jsonb; rev uuid;
BEGIN
 v:=public.pelak_open_published_listing_revision('20000000-0000-0000-0000-000000000003');
 IF v->'fields'->>'year'<>'2022' OR (v->'fields'->>'year')::int-621<>1401 OR v->'fields'->>'make'<>'سایپا' THEN
  RAISE EXCEPTION 'domestic display storage mismatch';
 END IF;
 rev:=(v->>'revision_id')::uuid;
 BEGIN PERFORM public.pelak_submit_published_listing_revision(rev,'{"year":1401}',ARRAY['synthetic-retained-staff-path']); RAISE EXCEPTION 'raw Jalali bypassed storage year contract'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.pelak_submit_published_listing_revision(rev,'{"year":2099}',ARRAY['synthetic-retained-staff-path']); RAISE EXCEPTION 'new year exceeded UI range'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 v:=public.pelak_submit_published_listing_revision(rev,jsonb_build_object('make','هوندا','year',2024,'description',repeat('س',5000)),ARRAY['synthetic-retained-staff-path']);
 IF v->'fields'->>'year'<>'2024' OR v->'fields'->>'currency'<>'AED' OR char_length(v->'fields'->>'description')<>5000 OR v->'fields'->>'engine_cc'<>'13000' THEN
  RAISE EXCEPTION 'foreign, non-IRR, or long/legacy optional model data lost';
 END IF;
 BEGIN PERFORM public.pelak_open_published_listing_revision('20000000-0000-0000-0000-000000000004'); RAISE EXCEPTION 'expired row accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
UPDATE public.listings SET expires_at=now()-interval '1 second' WHERE id='20000000-0000-0000-0000-000000000003';
SET LOCAL ROLE authenticated;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000002';
SET LOCAL qa.role='admin';
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.pelak_admin_published_listing_revisions()) THEN RAISE EXCEPTION 'expired proposal visible'; END IF; END $$;
ROLLBACK;
