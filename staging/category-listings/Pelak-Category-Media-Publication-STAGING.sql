-- STAGING ONLY. Run after Pelak-Category-Drafts-STAGING.sql, on an isolated project.
BEGIN;
CREATE SCHEMA pelak_category_private;
REVOKE ALL ON SCHEMA pelak_category_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA pelak_category_private TO authenticated;

ALTER TABLE public.pelak_category_listing_drafts
 ADD COLUMN photo_paths text[] NOT NULL DEFAULT '{}'::text[],
 ADD COLUMN share_verified_phone boolean NOT NULL DEFAULT false,
 DROP CONSTRAINT pelak_category_listing_drafts_status_check,
 ADD CONSTRAINT pelak_category_listing_drafts_status_check CHECK(status IN ('draft','pending','returned','approved')),
 ADD CONSTRAINT pelak_category_limit_photos CHECK (cardinality(photo_paths) BETWEEN 0 AND 8);
GRANT INSERT(share_verified_phone), UPDATE(share_verified_phone,photo_paths) ON public.pelak_category_listing_drafts TO authenticated;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('pelak-category-photos','pelak-category-photos',false,5242880,ARRAY['image/jpeg']);

CREATE TABLE public.pelak_category_public_listings (
 id uuid PRIMARY KEY REFERENCES public.pelak_category_listing_drafts(id) ON DELETE CASCADE,
 category text NOT NULL CHECK(category IN ('motor','parts','newspaper','jobs','lost_items','lost_documents','roommates')),
 title text NOT NULL, city text NOT NULL, details text NOT NULL,
 photo_paths text[] NOT NULL CHECK(cardinality(photo_paths) BETWEEN 0 AND 8 AND (category IN('jobs','lost_items','lost_documents','roommates') OR cardinality(photo_paths)>=1) AND (category<>'lost_documents' OR cardinality(photo_paths)=0)),
 contact_phone text NOT NULL CHECK(contact_phone ~ '^\+98[0-9]{10}$'),
 published_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '60 days'));
ALTER TABLE public.pelak_category_public_listings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pelak_category_public_listings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pelak_category_public_listings TO anon, authenticated;
CREATE POLICY pelak_category_public_read ON public.pelak_category_public_listings
 FOR SELECT TO anon, authenticated USING(expires_at>now());
CREATE INDEX pelak_category_public_feed ON public.pelak_category_public_listings(category,published_at DESC,id);
CREATE INDEX pelak_category_public_photos ON public.pelak_category_public_listings USING gin(photo_paths);

CREATE POLICY pelak_category_photo_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='pelak-category-photos' AND EXISTS(
 SELECT 1 FROM public.pelak_category_listing_drafts d
 WHERE d.owner_id=(SELECT auth.uid()) AND d.status IN('draft','returned') AND d.category<>'lost_documents'
 AND name ~ ('^'||d.id::text||'/[a-f0-9-]{36}\.jpg$')));
CREATE POLICY pelak_category_photo_owner_read ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='pelak-category-photos' AND EXISTS(
 SELECT 1 FROM public.pelak_category_listing_drafts d WHERE split_part(name,'/',1)=d.id::text
 AND (d.owner_id=(SELECT auth.uid()) OR ((SELECT public.pelak_my_admin_role()::text)='super_admin' AND name=ANY(d.photo_paths)))));
CREATE POLICY pelak_category_photo_public_read ON storage.objects FOR SELECT TO anon, authenticated
 USING(bucket_id='pelak-category-photos' AND EXISTS(
 SELECT 1 FROM public.pelak_category_public_listings p WHERE p.expires_at>now()
 AND p.photo_paths @> ARRAY[name]));
CREATE POLICY pelak_category_photo_owner_remove ON storage.objects FOR DELETE TO authenticated
 USING(bucket_id='pelak-category-photos' AND EXISTS(
 SELECT 1 FROM public.pelak_category_listing_drafts d WHERE split_part(name,'/',1)=d.id::text
 AND d.owner_id=(SELECT auth.uid()) AND d.status IN('draft','returned')));

CREATE FUNCTION pelak_category_private.assert_photos(p_id uuid,p_paths text[]) RETURNS void
 LANGUAGE plpgsql SET search_path='' AS $$
 DECLARE available integer;
 BEGIN
  IF cardinality(p_paths) NOT BETWEEN 1 AND 8 OR array_position(p_paths,NULL) IS NOT NULL
      OR EXISTS(SELECT 1 FROM unnest(p_paths) n WHERE n !~ ('^'||p_id::text||'/[a-f0-9-]{36}\.jpg$')) THEN
    RAISE exception 'A valid photo is required' USING errcode='22023';
  END IF;
  SELECT count(*) INTO available FROM storage.objects
   WHERE bucket_id='pelak-category-photos' AND name=ANY(p_paths);
  IF available<>cardinality(p_paths) THEN RAISE exception 'Missing or duplicate photo' USING errcode='22023'; END IF;
 END $$;
REVOKE ALL ON FUNCTION pelak_category_private.assert_photos(uuid,text[]) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION pelak_category_private.assert_job_details(p_details text) RETURNS void
 LANGUAGE plpgsql SET search_path='' AS $$
 DECLARE v jsonb;
 BEGIN
  IF NOT pg_input_is_valid(p_details,'jsonb') THEN RAISE exception 'A valid job profile is required' USING errcode='22023'; END IF;
  v:=p_details::jsonb;
  IF jsonb_typeof(v) IS DISTINCT FROM 'object'
    OR jsonb_typeof(v->'نام کارفرما') IS DISTINCT FROM 'string'
    OR char_length(btrim(v->>'نام کارفرما')) NOT BETWEEN 2 AND 100
    OR coalesce(v->>'نوع همکاری','') NOT IN('تمام‌وقت','پاره‌وقت','پروژه‌ای','کارآموزی')
    OR coalesce(v->>'شیوهٔ کار','') NOT IN('حضوری','دورکاری','ترکیبی')
    OR jsonb_typeof(v->'شرح موقعیت') IS DISTINCT FROM 'string'
    OR char_length(btrim(v->>'شرح موقعیت')) NOT BETWEEN 10 AND 1100
    OR NOT EXISTS(SELECT 1 FROM pelak_category_private.trade_catalog t WHERE t.trade_key=v->>'رستهٔ شغلی')
   THEN RAISE exception 'A valid job profile is required' USING errcode='22023';
  END IF;
 END $$;
REVOKE ALL ON FUNCTION pelak_category_private.assert_job_details(text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION pelak_category_private.assert_community_notice(p_kind text,p_title text,p_details text,p_photos text[]) RETURNS void
 LANGUAGE plpgsql SET search_path='' AS $$
 DECLARE v jsonb; body text; digits text;
 BEGIN
  IF NOT pg_input_is_valid(p_details,'jsonb') THEN RAISE exception 'A valid notice is required' USING errcode='22023'; END IF;
  v:=p_details::jsonb;
  IF jsonb_typeof(v) IS DISTINCT FROM 'object' THEN RAISE exception 'A valid notice is required' USING errcode='22023'; END IF;
  IF jsonb_typeof(v->'توضیحات') IS DISTINCT FROM 'string' THEN RAISE exception 'Notice text required' USING errcode='22023'; END IF;
  body:=btrim(v->>'توضیحات');IF char_length(body) NOT BETWEEN 8 AND 950 THEN RAISE exception 'Notice text is invalid' USING errcode='22023'; END IF;
  IF p_kind='lost_items' AND (coalesce(v->>'وضعیت','') NOT IN('گمشده','پیداشده') OR coalesce(char_length(btrim(v->>'نوع وسیله')),0) NOT BETWEEN 2 AND 80) THEN RAISE exception 'Item details required' USING errcode='22023'; END IF;
  IF p_kind='lost_documents' THEN
   IF cardinality(p_photos)<>0 OR coalesce(v->>'نوع مدرک','') NOT IN('مدرک هویتی','مدرک خودرو','مدرک تحصیلی','سایر مدارک') 
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(v) a WHERE a NOT IN('نوع مدرک','محدودهٔ تقریبی','توضیحات')) THEN
    RAISE exception 'Do not attach photos or identifiers to document notices' USING errcode='22023';
   END IF;
   digits:=translate(p_title||' '||p_details,'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789');
   IF digits ~ '([0-9][[:space:][:punct:]‌]*){5}' OR digits ~* '[a-z0-9._%+-]+@[a-z0-9.-]+' THEN
    RAISE exception 'Document identification is not allowed' USING errcode='22023';
   END IF;
  END IF;
  IF p_kind='roommates' AND (coalesce(v->>'نوع درخواست','') NOT IN('دنبال هم‌خانه‌ام','دنبال اتاق در خانهٔ مشترک هستم') OR coalesce(char_length(btrim(v->>'محلهٔ تقریبی')),0) NOT BETWEEN 2 AND 80) THEN RAISE exception 'Roommate details required' USING errcode='22023'; END IF;
 END $$;
REVOKE ALL ON FUNCTION pelak_category_private.assert_community_notice(text,text,text,text[]) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION pelak_category_private.submit(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE d public.pelak_category_listing_drafts;
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  SELECT * INTO d FROM public.pelak_category_listing_drafts
   WHERE id=p_id AND owner_id=auth.uid() AND status IN('draft','returned') FOR UPDATE;
  IF NOT FOUND THEN RAISE exception 'Draft is unavailable' USING errcode='22023'; END IF;
  IF d.category NOT IN('jobs','lost_items','lost_documents','roommates') OR cardinality(d.photo_paths)>0 THEN PERFORM pelak_category_private.assert_photos(d.id,d.photo_paths); END IF;
  IF d.category IN('lost_items','lost_documents','roommates') THEN
   PERFORM pelak_category_private.assert_community_notice(d.category,d.title,d.details,d.photo_paths);
  END IF;
  IF d.category='jobs' THEN PERFORM pelak_category_private.assert_job_details(d.details); END IF;
  IF d.category='newspaper' THEN
   IF NOT pg_input_is_valid(d.details,'jsonb') THEN RAISE exception 'A valid body is required' USING errcode='22023'; END IF;
   IF jsonb_typeof(d.details::jsonb) IS DISTINCT FROM 'object'
    OR jsonb_typeof(d.details::jsonb -> 'متن آگهی') IS DISTINCT FROM 'string'
    OR char_length(btrim(d.details::jsonb ->> 'متن آگهی')) NOT BETWEEN 10 AND 1300 THEN
    RAISE exception 'A valid body is required' USING errcode='22023';
   END IF;
  END IF;
  IF d.category IN('motor','parts','newspaper','jobs','lost_items','lost_documents','roommates') AND NOT d.share_verified_phone THEN
   RAISE exception 'Contact consent is required' USING errcode='22023';
  END IF;
  UPDATE public.pelak_category_listing_drafts SET status='pending' WHERE id=p_id;
 END $$;
CREATE OR REPLACE FUNCTION public.pelak_category_draft_submit(p_id uuid) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.submit(p_id) $$;

CREATE FUNCTION pelak_category_private.approve(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE d public.pelak_category_listing_drafts; seller_phone text;
 BEGIN
  IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin'
  THEN RAISE insufficient_privilege; END IF;
  SELECT * INTO d FROM public.pelak_category_listing_drafts WHERE id=p_id AND status='pending' FOR UPDATE;
  IF NOT FOUND OR d.category NOT IN('motor','parts','newspaper','jobs','lost_items','lost_documents','roommates') THEN
   RAISE exception 'This category is not enabled for public listing' USING errcode='22023';
  END IF;
  IF d.category NOT IN('jobs','lost_items','lost_documents','roommates') OR cardinality(d.photo_paths)>0 THEN PERFORM pelak_category_private.assert_photos(d.id,d.photo_paths); END IF;
  IF d.category IN('lost_items','lost_documents','roommates') THEN
   PERFORM pelak_category_private.assert_community_notice(d.category,d.title,d.details,d.photo_paths);
  END IF;
  IF d.category='jobs' THEN PERFORM pelak_category_private.assert_job_details(d.details); END IF;
  IF d.category='newspaper' THEN
   IF NOT pg_input_is_valid(d.details,'jsonb') THEN RAISE exception 'A valid body is required' USING errcode='22023'; END IF;
   IF jsonb_typeof(d.details::jsonb) IS DISTINCT FROM 'object'
    OR jsonb_typeof(d.details::jsonb -> 'متن آگهی') IS DISTINCT FROM 'string'
    OR char_length(btrim(d.details::jsonb ->> 'متن آگهی')) NOT BETWEEN 10 AND 1300 THEN
    RAISE exception 'A valid body is required' USING errcode='22023';
   END IF;
  END IF;
  IF d.share_verified_phone THEN SELECT '+'||ltrim(phone,'+') INTO seller_phone
   FROM auth.users WHERE id=d.owner_id AND phone_confirmed_at IS NOT NULL; END IF;
  IF seller_phone IS NULL OR seller_phone !~ '^\+98[0-9]{10}$' THEN
   RAISE exception 'Verified seller phone is required' USING errcode='22023';
  END IF;
  INSERT INTO public.pelak_category_public_listings(id,category,title,city,details,photo_paths,contact_phone)
   VALUES(d.id,d.category,d.title,d.city,d.details,d.photo_paths,seller_phone);
  UPDATE public.pelak_category_listing_drafts SET status='approved' WHERE id=p_id;
 END $$;
CREATE FUNCTION public.pelak_category_approve(p_id uuid) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.approve(p_id) $$;

CREATE FUNCTION pelak_category_private.withdraw(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  PERFORM 1 FROM public.pelak_category_listing_drafts
   WHERE id=p_id AND status='approved' AND (owner_id=auth.uid() OR public.pelak_my_admin_role()::text='super_admin') FOR UPDATE;
  IF NOT FOUND THEN RAISE exception 'Listing is unavailable' USING errcode='22023'; END IF;
  DELETE FROM public.pelak_category_public_listings WHERE id=p_id;
  UPDATE public.pelak_category_listing_drafts SET status='returned' WHERE id=p_id;
 END $$;
CREATE FUNCTION public.pelak_category_withdraw(p_id uuid) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.withdraw(p_id) $$;

REVOKE ALL ON FUNCTION pelak_category_private.submit(uuid),pelak_category_private.approve(uuid),
 pelak_category_private.withdraw(uuid),public.pelak_category_approve(uuid),public.pelak_category_withdraw(uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.submit(uuid),pelak_category_private.approve(uuid),
 pelak_category_private.withdraw(uuid),public.pelak_category_approve(uuid),public.pelak_category_withdraw(uuid) TO authenticated;
COMMIT;
