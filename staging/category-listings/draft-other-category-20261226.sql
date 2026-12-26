-- Draft only: additive independent Other. Do not execute before backup, synthetic QA, and explicit production approval.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $guard$
BEGIN
 IF md5(pg_catalog.pg_get_functiondef('pelak_category_private.approve(uuid)'::regprocedure)) IS DISTINCT FROM '610cc02454ac9741efc80e293bbb49b9' THEN RAISE EXCEPTION 'Stale function: pelak_category_private.approve(uuid)'; END IF;
 IF md5(pg_catalog.pg_get_functiondef('pelak_category_private.reserve_draft_v2(text,uuid)'::regprocedure)) IS DISTINCT FROM '393e09b7c814fc38efded777aef746ed' THEN RAISE EXCEPTION 'Stale function: pelak_category_private.reserve_draft_v2(text,uuid)'; END IF;
 IF md5(pg_catalog.pg_get_functiondef('pelak_category_private.submit(uuid)'::regprocedure)) IS DISTINCT FROM '11236da4142e917d0febba011b606d9d' THEN RAISE EXCEPTION 'Stale function: pelak_category_private.submit(uuid)'; END IF;
 IF md5(pg_catalog.pg_get_functiondef('public.pelak_category_review_counts()'::regprocedure)) IS DISTINCT FROM '63329e63d15e38b707e48d7d1206f507' THEN RAISE EXCEPTION 'Stale function: public.pelak_category_review_counts()'; END IF;
 IF (SELECT pg_catalog.pg_get_constraintdef(oid) FROM pg_catalog.pg_constraint WHERE conrelid='public.pelak_category_listing_drafts'::regclass AND conname='pelak_category_listing_drafts_category_check') IS DISTINCT FROM 'CHECK ((category = ANY (ARRAY[''services''::text, ''car_wanted''::text, ''motor''::text, ''parts''::text, ''property''::text, ''stay''::text, ''newspaper''::text, ''jobs''::text, ''lost_items''::text, ''lost_documents''::text, ''roommates''::text])))' THEN RAISE EXCEPTION 'Stale constraint: pelak_category_listing_drafts_category_check'; END IF;
 IF (SELECT pg_catalog.pg_get_constraintdef(oid) FROM pg_catalog.pg_constraint WHERE conrelid='public.pelak_category_public_listings'::regclass AND conname='pelak_category_public_listings_category_check') IS DISTINCT FROM 'CHECK ((category = ANY (ARRAY[''services''::text, ''car_wanted''::text, ''motor''::text, ''parts''::text, ''property''::text, ''newspaper''::text, ''jobs''::text, ''lost_items''::text, ''lost_documents''::text, ''roommates''::text])))' THEN RAISE EXCEPTION 'Stale constraint: pelak_category_public_listings_category_check'; END IF;
 IF (SELECT pg_catalog.pg_get_constraintdef(oid) FROM pg_catalog.pg_constraint WHERE conrelid='pelak_category_private.draft_reservations_v2'::regclass AND conname='draft_reservations_v2_category_check') IS DISTINCT FROM 'CHECK ((category = ANY (ARRAY[''services''::text, ''car_wanted''::text, ''motor''::text, ''parts''::text, ''property''::text, ''newspaper''::text, ''jobs''::text, ''lost_items''::text, ''lost_documents''::text, ''roommates''::text])))' THEN RAISE EXCEPTION 'Stale constraint: draft_reservations_v2_category_check'; END IF;
END $guard$;
ALTER TABLE public.pelak_category_listing_drafts DROP CONSTRAINT pelak_category_listing_drafts_category_check, ADD CONSTRAINT pelak_category_listing_drafts_category_check CHECK (category IN ('services','car_wanted','motor','parts','property','stay','newspaper','jobs','lost_items','lost_documents','roommates','other'));
ALTER TABLE public.pelak_category_public_listings DROP CONSTRAINT pelak_category_public_listings_category_check, ADD CONSTRAINT pelak_category_public_listings_category_check CHECK (category IN ('services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates','other'));
ALTER TABLE pelak_category_private.draft_reservations_v2 DROP CONSTRAINT draft_reservations_v2_category_check, ADD CONSTRAINT draft_reservations_v2_category_check CHECK (category IN ('services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates','other'));
CREATE OR REPLACE FUNCTION pelak_category_private.approve(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE d public.pelak_category_listing_drafts; seller_phone text;
 BEGIN
  IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin'
  THEN RAISE insufficient_privilege; END IF;
  SELECT * INTO d FROM public.pelak_category_listing_drafts WHERE id=p_id AND status='pending' FOR UPDATE;
  IF NOT FOUND OR d.category NOT IN('services','car_wanted','motor','parts','property','newspaper','other','jobs','lost_items','lost_documents','roommates') THEN
   RAISE exception 'This category is not enabled for public listing' USING errcode='22023';
  END IF;
  IF d.category='other' AND d.intent IS DISTINCT FROM 'offer' THEN RAISE EXCEPTION 'General listings must be offers' USING errcode='22023'; END IF;
  IF (d.intent='offer' AND d.category NOT IN('services','jobs','lost_items','lost_documents','roommates')) OR cardinality(d.photo_paths)>0 THEN PERFORM pelak_category_private.assert_photos(d.id,d.photo_paths); END IF;
  IF d.category IN('lost_items','lost_documents','roommates') THEN
   PERFORM pelak_category_private.assert_community_notice(d.category,d.title,d.details,d.photo_paths);
  END IF;
  IF d.category='jobs' THEN PERFORM pelak_category_private.assert_job_details(d.details); END IF; IF d.category='services' THEN PERFORM pelak_category_private.assert_service_details(d.details,d.intent); END IF;
  IF d.category='property' THEN PERFORM pelak_category_private.assert_property_details(d.details,d.intent); END IF;
  IF d.category IN('newspaper','other') THEN
   IF NOT pg_input_is_valid(d.details,'jsonb') THEN RAISE exception 'A valid body is required' USING errcode='22023'; END IF;
   IF jsonb_typeof(d.details::jsonb) IS DISTINCT FROM 'object'
    OR jsonb_typeof(d.details::jsonb -> 'متن آگهی') IS DISTINCT FROM 'string'
    OR char_length(btrim(d.details::jsonb ->> 'متن آگهی')) NOT BETWEEN 10 AND 1300 THEN
    RAISE exception 'A valid body is required' USING errcode='22023';
   END IF;
   IF d.category='other' AND EXISTS (SELECT 1 FROM pg_catalog.jsonb_object_keys(d.details::jsonb) AS k(name) WHERE k.name <> 'متن آگهی') THEN
    RAISE EXCEPTION 'Unexpected general listing detail' USING errcode='22023';
   END IF;
  END IF;
  IF d.category='services' AND d.intent='offer' AND EXISTS(SELECT 1 FROM pelak_category_private.trade_catalog t WHERE t.trade_key=d.details::jsonb->>'رستهٔ شغلی' AND t.manual_verification_required) THEN RAISE exception 'Regulated service needs separate verification' USING errcode='22023'; END IF; IF d.share_verified_phone THEN SELECT '+'||ltrim(phone,'+') INTO seller_phone
   FROM auth.users WHERE id=d.owner_id AND phone_confirmed_at IS NOT NULL; END IF;
  IF seller_phone IS NULL OR seller_phone !~ '^\+98[0-9]{10}$' THEN
   RAISE exception 'Verified seller phone is required' USING errcode='22023';
  END IF;
  INSERT INTO public.pelak_category_public_listings(id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone,public_latitude,public_longitude)
   VALUES(d.id,d.category,d.title,d.city,d.details,d.intent,d.amount_toman,d.photo_paths,seller_phone,d.public_latitude,d.public_longitude);
  UPDATE public.pelak_category_listing_drafts SET status='approved' WHERE id=p_id;
 END $function$
;
CREATE OR REPLACE FUNCTION pelak_category_private.reserve_draft_v2(p_category text, p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); r pelak_category_private.draft_reservations_v2;
BEGIN
 IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
 IF p_attempt_id IS NULL OR p_category IS NULL OR p_category NOT IN ('services','car_wanted','motor','parts','property','newspaper','other','jobs','lost_items','lost_documents','roommates') THEN
  RAISE EXCEPTION 'PELAK_RESERVATION_INVALID' USING errcode='22023'; END IF;
 -- Lock owner before reservation/photo: same namespace as existing draft quota.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-owner:'||actor::text,0));
 SELECT * INTO r FROM pelak_category_private.draft_reservations_v2 WHERE owner_id=actor AND attempt_id=p_attempt_id;
 IF FOUND THEN
  IF r.category IS DISTINCT FROM p_category THEN RAISE EXCEPTION 'PELAK_RESERVATION_INVALID' USING errcode='22023'; END IF;
  RETURN pelak_category_private.reservation_state_v2(r.id,r.category,r.expires_at,r.canceled_at,r.materialized_at);
 END IF;
 IF (SELECT count(*) FROM pelak_category_private.draft_reservations_v2
     WHERE owner_id=actor AND created_at>=pg_catalog.clock_timestamp()-interval '24 hours')>=10 OR
    (SELECT count(*) FROM pelak_category_private.draft_reservations_v2 WHERE owner_id=actor
      AND canceled_at IS NULL AND materialized_at IS NULL AND expires_at>pg_catalog.clock_timestamp())>=3 THEN
  RAISE EXCEPTION 'PELAK_RESERVATION_LIMIT' USING errcode='22023'; END IF;
 INSERT INTO pelak_category_private.draft_reservations_v2(owner_id,attempt_id,category) VALUES(actor,p_attempt_id,p_category) RETURNING * INTO r;
 RETURN pelak_category_private.reservation_state_v2(r.id,r.category,r.expires_at,r.canceled_at,r.materialized_at);
END $function$
;
CREATE OR REPLACE FUNCTION pelak_category_private.submit(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE d public.pelak_category_listing_drafts;
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  SELECT * INTO d FROM public.pelak_category_listing_drafts
   WHERE id=p_id AND owner_id=auth.uid() AND status IN('draft','returned') FOR UPDATE;
  IF NOT FOUND THEN RAISE exception 'Draft is unavailable' USING errcode='22023'; END IF;
  IF d.category='other' AND d.intent IS DISTINCT FROM 'offer' THEN RAISE EXCEPTION 'General listings must be offers' USING errcode='22023'; END IF;
  IF (d.intent='offer' AND d.category NOT IN('services','jobs','lost_items','lost_documents','roommates')) OR cardinality(d.photo_paths)>0 THEN PERFORM pelak_category_private.assert_photos(d.id,d.photo_paths); END IF;
  IF d.category IN('lost_items','lost_documents','roommates') THEN
   PERFORM pelak_category_private.assert_community_notice(d.category,d.title,d.details,d.photo_paths);
  END IF;
  IF d.category='jobs' THEN PERFORM pelak_category_private.assert_job_details(d.details); END IF; IF d.category='services' THEN PERFORM pelak_category_private.assert_service_details(d.details,d.intent); END IF;
  IF d.category='property' THEN PERFORM pelak_category_private.assert_property_details(d.details,d.intent); END IF;
  IF d.category IN('newspaper','other') THEN
   IF NOT pg_input_is_valid(d.details,'jsonb') THEN RAISE exception 'A valid body is required' USING errcode='22023'; END IF;
   IF jsonb_typeof(d.details::jsonb) IS DISTINCT FROM 'object'
    OR jsonb_typeof(d.details::jsonb -> 'متن آگهی') IS DISTINCT FROM 'string'
    OR char_length(btrim(d.details::jsonb ->> 'متن آگهی')) NOT BETWEEN 10 AND 1300 THEN
    RAISE exception 'A valid body is required' USING errcode='22023';
   END IF;
   IF d.category='other' AND EXISTS (SELECT 1 FROM pg_catalog.jsonb_object_keys(d.details::jsonb) AS k(name) WHERE k.name <> 'متن آگهی') THEN
    RAISE EXCEPTION 'Unexpected general listing detail' USING errcode='22023';
   END IF;
  END IF;
  IF d.category IN('services','car_wanted','motor','parts','property','newspaper','other','jobs','lost_items','lost_documents','roommates') AND NOT d.share_verified_phone THEN
   RAISE exception 'Contact consent is required' USING errcode='22023';
  END IF;
  UPDATE public.pelak_category_listing_drafts SET status='pending' WHERE id=p_id;
 END $function$
;
CREATE OR REPLACE FUNCTION public.pelak_category_review_counts()
 RETURNS TABLE(category text, pending_count bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
 BEGIN
  IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
  RETURN QUERY SELECT k.name,count(d.id)
   FROM (VALUES ('services'::text),('car_wanted'),('motor'),('parts'),('property'),('stay'),('newspaper'),('other'),('jobs'),('lost_items'),('lost_documents'),('roommates')) k(name)
   LEFT JOIN public.pelak_category_listing_drafts d ON d.category=k.name AND d.status='pending' GROUP BY k.name;
 END $function$
;
COMMIT;
