-- Synthetic local schema. Only run in an empty PGlite instance, never production.
CREATE ROLE authenticated;
CREATE ROLE anon;
CREATE SCHEMA auth;
CREATE SCHEMA pelak_category_private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,phone text,phone_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
CREATE FUNCTION public.pelak_my_admin_role() RETURNS text LANGUAGE sql STABLE AS $$SELECT CASE WHEN auth.uid()='00000000-0000-4000-8000-000000000003' THEN 'super_admin' END$$;
CREATE TABLE public.pelak_category_listing_drafts(id uuid PRIMARY KEY,owner_id uuid NOT NULL,category text NOT NULL CHECK(category IN ('services','car_wanted','motor','parts','property','stay','newspaper','jobs','lost_items','lost_documents','roommates')),title text NOT NULL,city text NOT NULL,details text NOT NULL,intent text NOT NULL,amount_toman numeric,share_verified_phone boolean DEFAULT false,photo_paths text[] DEFAULT '{}',status text DEFAULT 'draft',public_latitude numeric,public_longitude numeric,
CHECK(intent IN('offer','wanted') AND (intent='offer' OR category IN('services','car_wanted','motor','parts','property','stay')) AND (category<>'car_wanted' OR intent='wanted')));
CREATE TABLE public.pelak_category_public_listings(id uuid PRIMARY KEY,category text NOT NULL CHECK(category IN ('services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates')),title text NOT NULL,city text NOT NULL,details text NOT NULL,intent text NOT NULL,amount_toman numeric,photo_paths text[] DEFAULT '{}',contact_phone text,published_at timestamptz DEFAULT now(),expires_at timestamptz,public_latitude numeric,public_longitude numeric,
CHECK(intent IN('offer','wanted') AND (intent='offer' OR category IN('services','car_wanted','motor','parts','property')) AND (category<>'car_wanted' OR intent='wanted')),
CHECK(cardinality(photo_paths) BETWEEN 0 AND 8 AND (intent='wanted' OR category IN('services','jobs','lost_items','lost_documents','roommates') OR cardinality(photo_paths)>=1) AND (category<>'lost_documents' OR cardinality(photo_paths)=0)));
CREATE TABLE pelak_category_private.draft_reservations_v2(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id uuid NOT NULL,attempt_id uuid NOT NULL,category text NOT NULL CHECK(category IN ('services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates')),created_at timestamptz DEFAULT now(),expires_at timestamptz DEFAULT now()+interval '1 hour',canceled_at timestamptz,materialized_at timestamptz,UNIQUE(owner_id,attempt_id));
CREATE TABLE pelak_category_private.trade_catalog(trade_key text,manual_verification_required boolean);
-- Fixture dependencies, not replacements for the production functions.
CREATE FUNCTION pelak_category_private.assert_photos(uuid,text[]) RETURNS void LANGUAGE plpgsql AS $$BEGIN IF coalesce(cardinality($2),0)<1 OR EXISTS(SELECT 1 FROM unnest($2) x WHERE x NOT LIKE $1::text||'/%') THEN RAISE EXCEPTION 'fixture invalid photos' USING errcode='22023'; END IF; END$$;
CREATE FUNCTION pelak_category_private.assert_community_notice(text,text,text,text[]) RETURNS void LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'fixture must not route Other through the community validator'; END$$;
CREATE FUNCTION pelak_category_private.assert_job_details(text) RETURNS void LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'fixture must not route Other through the job validator'; END$$;
CREATE FUNCTION pelak_category_private.assert_service_details(text,text) RETURNS void LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'fixture must not route Other through the service validator'; END$$;
CREATE FUNCTION pelak_category_private.assert_property_details(text,text) RETURNS void LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'fixture must not route Other through the property validator'; END$$;
CREATE FUNCTION pelak_category_private.reservation_state_v2(uuid,text,timestamptz,timestamptz,timestamptz) RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('id',$1,'category',$2)$$;
CREATE FUNCTION pelak_category_private.allow_draft_insert(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT $1=auth.uid()$$;
ALTER TABLE public.pelak_category_listing_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pelak_category_public_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_category_private.draft_reservations_v2 ENABLE ROW LEVEL SECURITY;
CREATE POLICY pelak_category_insert ON public.pelak_category_listing_drafts FOR INSERT WITH CHECK(owner_id=(SELECT auth.uid()) AND status='draft' AND pelak_category_private.allow_draft_insert(owner_id));
CREATE POLICY pelak_category_select ON public.pelak_category_listing_drafts FOR SELECT USING(owner_id=(SELECT auth.uid()) OR ((SELECT pelak_my_admin_role())='super_admin'));
CREATE POLICY pelak_category_update ON public.pelak_category_listing_drafts FOR UPDATE USING(owner_id=(SELECT auth.uid()) AND status IN('draft','returned')) WITH CHECK(owner_id=(SELECT auth.uid()) AND status IN('draft','returned'));
CREATE POLICY pelak_category_public_read ON public.pelak_category_public_listings FOR SELECT USING(expires_at IS NULL OR expires_at>now());
GRANT USAGE ON SCHEMA auth,pelak_category_private TO authenticated,anon;
GRANT SELECT,INSERT,UPDATE ON public.pelak_category_listing_drafts TO authenticated;
GRANT SELECT ON public.pelak_category_listing_drafts TO anon;
GRANT SELECT ON public.pelak_category_public_listings TO authenticated,anon;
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
  IF NOT FOUND OR d.category NOT IN('services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates') THEN
   RAISE exception 'This category is not enabled for public listing' USING errcode='22023';
  END IF;
  IF (d.intent='offer' AND d.category NOT IN('services','jobs','lost_items','lost_documents','roommates')) OR cardinality(d.photo_paths)>0 THEN PERFORM pelak_category_private.assert_photos(d.id,d.photo_paths); END IF;
  IF d.category IN('lost_items','lost_documents','roommates') THEN
   PERFORM pelak_category_private.assert_community_notice(d.category,d.title,d.details,d.photo_paths);
  END IF;
  IF d.category='jobs' THEN PERFORM pelak_category_private.assert_job_details(d.details); END IF; IF d.category='services' THEN PERFORM pelak_category_private.assert_service_details(d.details,d.intent); END IF;
  IF d.category='property' THEN PERFORM pelak_category_private.assert_property_details(d.details,d.intent); END IF;
  IF d.category='newspaper' THEN
   IF NOT pg_input_is_valid(d.details,'jsonb') THEN RAISE exception 'A valid body is required' USING errcode='22023'; END IF;
   IF jsonb_typeof(d.details::jsonb) IS DISTINCT FROM 'object'
    OR jsonb_typeof(d.details::jsonb -> 'متن آگهی') IS DISTINCT FROM 'string'
    OR char_length(btrim(d.details::jsonb ->> 'متن آگهی')) NOT BETWEEN 10 AND 1300 THEN
    RAISE exception 'A valid body is required' USING errcode='22023';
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
 IF p_attempt_id IS NULL OR p_category IS NULL OR p_category NOT IN ('services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates') THEN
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
  IF (d.intent='offer' AND d.category NOT IN('services','jobs','lost_items','lost_documents','roommates')) OR cardinality(d.photo_paths)>0 THEN PERFORM pelak_category_private.assert_photos(d.id,d.photo_paths); END IF;
  IF d.category IN('lost_items','lost_documents','roommates') THEN
   PERFORM pelak_category_private.assert_community_notice(d.category,d.title,d.details,d.photo_paths);
  END IF;
  IF d.category='jobs' THEN PERFORM pelak_category_private.assert_job_details(d.details); END IF; IF d.category='services' THEN PERFORM pelak_category_private.assert_service_details(d.details,d.intent); END IF;
  IF d.category='property' THEN PERFORM pelak_category_private.assert_property_details(d.details,d.intent); END IF;
  IF d.category='newspaper' THEN
   IF NOT pg_input_is_valid(d.details,'jsonb') THEN RAISE exception 'A valid body is required' USING errcode='22023'; END IF;
   IF jsonb_typeof(d.details::jsonb) IS DISTINCT FROM 'object'
    OR jsonb_typeof(d.details::jsonb -> 'متن آگهی') IS DISTINCT FROM 'string'
    OR char_length(btrim(d.details::jsonb ->> 'متن آگهی')) NOT BETWEEN 10 AND 1300 THEN
    RAISE exception 'A valid body is required' USING errcode='22023';
   END IF;
  END IF;
  IF d.category IN('services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates') AND NOT d.share_verified_phone THEN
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
   FROM (VALUES ('services'::text),('car_wanted'),('motor'),('parts'),('property'),('stay'),('newspaper'),('jobs'),('lost_items'),('lost_documents'),('roommates')) k(name)
   LEFT JOIN public.pelak_category_listing_drafts d ON d.category=k.name AND d.status='pending' GROUP BY k.name;
 END $function$
;
REVOKE ALL ON FUNCTION pelak_category_private.reserve_draft_v2(text,uuid),pelak_category_private.submit(uuid),pelak_category_private.approve(uuid),public.pelak_category_review_counts() FROM public;
GRANT EXECUTE ON FUNCTION pelak_category_private.reserve_draft_v2(text,uuid),pelak_category_private.submit(uuid),pelak_category_private.approve(uuid),public.pelak_category_review_counts() TO authenticated;
INSERT INTO auth.users VALUES('00000000-0000-4000-8000-000000000001','989000000001',now()),('00000000-0000-4000-8000-000000000002','989000000002',now()),('00000000-0000-4000-8000-000000000003','989000000003',now());
