BEGIN;
-- STAGING ONLY. Does not publish listings or modify the vehicle workflow.

CREATE TABLE public.pelak_category_listing_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 category text NOT NULL CHECK(category IN ('services','car_wanted','motor','parts','property','stay','newspaper','jobs','lost_items','lost_documents','roommates')),
 title text NOT NULL CHECK(char_length(btrim(title)) BETWEEN 1 AND 100),
 city text NOT NULL CHECK(char_length(btrim(city)) BETWEEN 1 AND 80),
 details text NOT NULL DEFAULT '' CHECK(char_length(details)<=1500),
 intent text NOT NULL DEFAULT 'offer' CHECK(intent IN ('offer','wanted') AND (intent='offer' OR category IN('services','car_wanted','motor','parts','property','stay')) AND (category<>'car_wanted' OR intent='wanted')),
 amount_toman numeric CHECK(amount_toman BETWEEN 0 AND 10000000000000000),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending','returned')),
 created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.pelak_category_listing_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pelak_category_listing_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pelak_category_listing_drafts TO authenticated;
GRANT INSERT(category,title,city,details,intent,amount_toman), UPDATE(title,city,details,intent,amount_toman)
 ON public.pelak_category_listing_drafts TO authenticated;
CREATE POLICY pelak_category_select ON public.pelak_category_listing_drafts FOR SELECT TO authenticated
 USING(owner_id=(SELECT auth.uid()) OR (SELECT public.pelak_my_admin_role()::text)='super_admin');
CREATE POLICY pelak_category_insert ON public.pelak_category_listing_drafts FOR INSERT TO authenticated
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status='draft');
CREATE POLICY pelak_category_update ON public.pelak_category_listing_drafts FOR UPDATE TO authenticated
 USING(owner_id=(SELECT auth.uid()) AND status IN('draft','returned'))
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status IN('draft','returned'));
CREATE INDEX pelak_category_pending_idx ON public.pelak_category_listing_drafts(category,created_at,id) WHERE status='pending';
CREATE INDEX pelak_category_owner_idx ON public.pelak_category_listing_drafts(owner_id,created_at DESC,id DESC);
CREATE FUNCTION public.pelak_category_draft_submit(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  UPDATE public.pelak_category_listing_drafts SET status='pending'
   WHERE id=p_id AND owner_id=auth.uid() AND status IN('draft','returned');
  IF NOT FOUND THEN RAISE exception 'Draft is unavailable' USING errcode='22023'; END IF;
 END $$;
CREATE FUNCTION public.pelak_category_draft_return(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 BEGIN
  IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
  UPDATE public.pelak_category_listing_drafts SET status='returned' WHERE id=p_id AND status='pending';
  IF NOT FOUND THEN RAISE exception 'Submission is unavailable' USING errcode='22023'; END IF;
 END $$;
CREATE FUNCTION public.pelak_category_review_counts() RETURNS TABLE(category text,pending_count bigint)
 LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
 BEGIN
  IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
  RETURN QUERY SELECT k.name,count(d.id)
   FROM (VALUES ('services'::text),('car_wanted'),('motor'),('parts'),('property'),('stay'),('newspaper'),('jobs'),('lost_items'),('lost_documents'),('roommates')) k(name)
   LEFT JOIN public.pelak_category_listing_drafts d ON d.category=k.name AND d.status='pending' GROUP BY k.name;
 END $$;
REVOKE ALL ON FUNCTION public.pelak_category_draft_submit(uuid),public.pelak_category_draft_return(uuid),public.pelak_category_review_counts() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_category_draft_submit(uuid),public.pelak_category_draft_return(uuid),public.pelak_category_review_counts() TO authenticated;

-- STAGING ONLY. Run after Pelak-Category-Drafts-STAGING.sql, on an isolated project.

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
 category text NOT NULL CHECK(category IN ('services','car_wanted','motor','parts','newspaper','jobs','lost_items','lost_documents','roommates')),
 title text NOT NULL, city text NOT NULL, details text NOT NULL,
 intent text NOT NULL DEFAULT 'offer' CHECK(intent IN ('offer','wanted') AND (intent='offer' OR category IN('services','car_wanted','motor','parts')) AND (category<>'car_wanted' OR intent='wanted')),
 amount_toman numeric CHECK(amount_toman BETWEEN 0 AND 10000000000000000),
 photo_paths text[] NOT NULL CHECK(cardinality(photo_paths) BETWEEN 0 AND 8 AND (intent='wanted' OR category IN('services','jobs','lost_items','lost_documents','roommates') OR cardinality(photo_paths)>=1) AND (category<>'lost_documents' OR cardinality(photo_paths)=0)),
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

CREATE FUNCTION pelak_category_private.assert_service_details(p_details text,p_intent text) RETURNS void
 LANGUAGE plpgsql SET search_path='' AS $service$
 DECLARE v jsonb;requires_review boolean;
 BEGIN
 IF NOT pg_input_is_valid(p_details,'jsonb') THEN RAISE exception 'A valid service profile is required' USING errcode='22023'; END IF;
 v:=p_details::jsonb;
 IF jsonb_typeof(v) IS DISTINCT FROM 'object' OR jsonb_typeof(v->'شرح خدمات') IS DISTINCT FROM 'string' OR char_length(btrim(v->>'شرح خدمات')) NOT BETWEEN 8 AND 1100 THEN RAISE exception 'Service details required' USING errcode='22023'; END IF;
 SELECT t.manual_verification_required INTO requires_review FROM pelak_category_private.trade_catalog t WHERE t.trade_key=v->>'رستهٔ شغلی';
 IF NOT FOUND THEN RAISE exception 'Choose a valid trade' USING errcode='22023'; END IF;
 END $service$;
REVOKE ALL ON FUNCTION pelak_category_private.assert_service_details(text,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION pelak_category_private.submit(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
  IF d.category='newspaper' THEN
   IF NOT pg_input_is_valid(d.details,'jsonb') THEN RAISE exception 'A valid body is required' USING errcode='22023'; END IF;
   IF jsonb_typeof(d.details::jsonb) IS DISTINCT FROM 'object'
    OR jsonb_typeof(d.details::jsonb -> 'متن آگهی') IS DISTINCT FROM 'string'
    OR char_length(btrim(d.details::jsonb ->> 'متن آگهی')) NOT BETWEEN 10 AND 1300 THEN
    RAISE exception 'A valid body is required' USING errcode='22023';
   END IF;
  END IF;
  IF d.category IN('services','car_wanted','motor','parts','newspaper','jobs','lost_items','lost_documents','roommates') AND NOT d.share_verified_phone THEN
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
  IF NOT FOUND OR d.category NOT IN('services','car_wanted','motor','parts','newspaper','jobs','lost_items','lost_documents','roommates') THEN
   RAISE exception 'This category is not enabled for public listing' USING errcode='22023';
  END IF;
  IF (d.intent='offer' AND d.category NOT IN('services','jobs','lost_items','lost_documents','roommates')) OR cardinality(d.photo_paths)>0 THEN PERFORM pelak_category_private.assert_photos(d.id,d.photo_paths); END IF;
  IF d.category IN('lost_items','lost_documents','roommates') THEN
   PERFORM pelak_category_private.assert_community_notice(d.category,d.title,d.details,d.photo_paths);
  END IF;
  IF d.category='jobs' THEN PERFORM pelak_category_private.assert_job_details(d.details); END IF; IF d.category='services' THEN PERFORM pelak_category_private.assert_service_details(d.details,d.intent); END IF;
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
  INSERT INTO public.pelak_category_public_listings(id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone)
   VALUES(d.id,d.category,d.title,d.city,d.details,d.intent,d.amount_toman,d.photo_paths,seller_phone);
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

-- STAGING ONLY: business registration for agency, motor and parts. Motor/parts public projection has an explicit reviewer and phone-consent gate; property remains private.

CREATE TABLE pelak_category_private.trade_catalog(
 trade_key text PRIMARY KEY, group_key text NOT NULL, manual_verification_required boolean NOT NULL);
REVOKE ALL ON pelak_category_private.trade_catalog FROM PUBLIC,anon,authenticated;
INSERT INTO pelak_category_private.trade_catalog VALUES
 ('grocery','retail',false),
 ('clothes','retail',false),
 ('homegoods','retail',false),
 ('furniture','retail',false),
 ('jewelry','retail',true),
 ('electronics','retail',false),
 ('stationery','retail',false),
 ('flowers','retail',false),
 ('wholesale','retail',false),
 ('onlineshop','retail',false),
 ('restaurant','food',false),
 ('cafe','food',false),
 ('bakery','food',false),
 ('localfood','food',false),
 ('butcher','food',false),
 ('fruit','food',false),
 ('contractor','building',false),
 ('decor','building',false),
 ('plumber','building',false),
 ('electrician','building',false),
 ('hvac','building',false),
 ('locksmith','building',false),
 ('carpenter','building',false),
 ('cleaning','building',false),
 ('appliance','building',false),
 ('gardening','building',false),
 ('autocare','vehicle',false),
 ('inspection','vehicle',false),
 ('carwash','vehicle',false),
 ('tire','vehicle',false),
 ('logistics','vehicle',false),
 ('courier','vehicle',false),
 ('parking','vehicle',false),
 ('rental','vehicle',true),
 ('salon','personal',false),
 ('tailor','personal',false),
 ('laundry','personal',false),
 ('petcare','personal',false),
 ('personalcare','personal',true),
 ('homecare','personal',true),
 ('language','training',false),
 ('tutoring','training',false),
 ('skills','training',false),
 ('driving','training',true),
 ('kids','training',true),
 ('music','training',false),
 ('art','training',false),
 ('handicrafts','crafts',false),
 ('handwoven','crafts',false),
 ('pottery','crafts',false),
 ('woodcraft','crafts',false),
 ('localcraft','crafts',false),
 ('craftshop','crafts',false),
 ('web','digital',false),
 ('it','digital',false),
 ('graphic','digital',false),
 ('photography','digital',false),
 ('print','digital',false),
 ('content','digital',false),
 ('clinic','wellbeing',true),
 ('dental','wellbeing',true),
 ('pharmacy','wellbeing',true),
 ('rehab','wellbeing',true),
 ('therapy','wellbeing',true),
 ('vet','wellbeing',true),
 ('gym','wellbeing',true),
 ('legal','professional',true),
 ('accounting','professional',false),
 ('insurance','professional',true),
 ('finance','professional',true),
 ('translation','professional',false),
 ('consulting','professional',false),
 ('engineering','professional',false),
 ('agency','tourism',true),
 ('guide','tourism',true),
 ('event','tourism',false),
 ('venue','tourism',true),
 ('recreation','tourism',false),
 ('metal','industry',false),
 ('machinery','industry',false),
 ('manufacturing','industry',false),
 ('textile','industry',false),
 ('wood','industry',false),
 ('agriculture','agri',false),
 ('greenhouse','agri',false),
 ('livestock','agri',true),
 ('fishery','agri',true),
 ('agritools','agri',false),
 ('realestate','estate',true),
 ('propertymanage','estate',false),
 ('survey','estate',true),
 ('homefood','homebusiness',false),
 ('homecraft','homebusiness',false),
 ('freelance','homebusiness',false),
 ('repair-home','homebusiness',false),
 ('cooperative','community',true),
 ('repair-other','community',false),
 ('other','community',true);

CREATE TABLE public.pelak_storefront_drafts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 category text NOT NULL CHECK(category IN('property','stay','motor','parts','business')),
 trade_key text REFERENCES pelak_category_private.trade_catalog(trade_key),
 CHECK((category='business' AND trade_key IS NOT NULL) OR (category<>'business' AND trade_key IS NULL)),
 UNIQUE(owner_id,category),
 name text NOT NULL CHECK(char_length(btrim(name)) BETWEEN 2 AND 100),
 city text NOT NULL CHECK(char_length(btrim(city)) BETWEEN 2 AND 80),
 neighborhood text NOT NULL DEFAULT '' CHECK(char_length(neighborhood)<=100),
 description text NOT NULL DEFAULT '' CHECK(char_length(description)<=700),
 share_verified_phone boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','pending','returned','approved')),
 created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.pelak_storefront_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pelak_storefront_drafts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.pelak_storefront_drafts TO authenticated;
GRANT INSERT(category,trade_key,name,city,neighborhood,description,share_verified_phone),UPDATE(trade_key,name,city,neighborhood,description,share_verified_phone)
 ON public.pelak_storefront_drafts TO authenticated;
CREATE POLICY pelak_storefront_draft_read ON public.pelak_storefront_drafts FOR SELECT TO authenticated
 USING(owner_id=(SELECT auth.uid()) OR (SELECT public.pelak_my_admin_role()::text)='super_admin');
CREATE POLICY pelak_storefront_draft_create ON public.pelak_storefront_drafts FOR INSERT TO authenticated
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status='draft');
CREATE POLICY pelak_storefront_draft_change ON public.pelak_storefront_drafts FOR UPDATE TO authenticated
 USING(owner_id=(SELECT auth.uid()) AND status IN('draft','returned'))
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status IN('draft','returned'));
CREATE INDEX pelak_storefront_pending ON public.pelak_storefront_drafts(category,created_at,id) WHERE status='pending';
CREATE FUNCTION pelak_category_private.storefront_review(p_id uuid,p_return boolean) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  IF p_return IS TRUE THEN
   IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
   UPDATE public.pelak_storefront_drafts SET status='returned' WHERE id=p_id AND status='pending';
  ELSE
   UPDATE public.pelak_storefront_drafts SET status='pending'
    WHERE id=p_id AND owner_id=auth.uid() AND status IN('draft','returned');
  END IF;
  IF NOT FOUND THEN RAISE exception 'Storefront is unavailable' USING errcode='22023'; END IF;
 END $$;
CREATE FUNCTION public.pelak_storefront_review(p_id uuid,p_return boolean DEFAULT false) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.storefront_review(p_id,p_return) $$;
CREATE FUNCTION public.pelak_storefront_review_count() RETURNS TABLE(category text,pending_count bigint)
 LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
 BEGIN
  IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
  RETURN QUERY SELECT k.name,count(d.id) FROM (VALUES ('property'::text),('stay'),('motor'),('parts'),('business')) k(name) LEFT JOIN public.pelak_storefront_drafts d ON d.category=k.name AND d.status='pending' GROUP BY k.name;
 END $$;
REVOKE ALL ON FUNCTION pelak_category_private.storefront_review(uuid,boolean),public.pelak_storefront_review(uuid,boolean),
 public.pelak_storefront_review_count() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.storefront_review(uuid,boolean),public.pelak_storefront_review(uuid,boolean),
 public.pelak_storefront_review_count() TO authenticated;

CREATE TABLE public.pelak_public_category_storefronts(
 id uuid PRIMARY KEY REFERENCES public.pelak_storefront_drafts(id) ON DELETE CASCADE,
 category text NOT NULL CHECK(category IN('motor','parts','business')),
 trade_key text REFERENCES pelak_category_private.trade_catalog(trade_key),
 CHECK((category='business' AND trade_key IS NOT NULL) OR (category<>'business' AND trade_key IS NULL)),
 name text NOT NULL,city text NOT NULL,neighborhood text NOT NULL,description text NOT NULL,
 contact_phone text NOT NULL CHECK(contact_phone ~ '^\+98[0-9]{10}$'),
 published_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.pelak_public_category_storefronts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pelak_public_category_storefronts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.pelak_public_category_storefronts TO anon,authenticated;
CREATE POLICY pelak_public_category_storefront_read ON public.pelak_public_category_storefronts
 FOR SELECT TO anon,authenticated USING(true);
CREATE INDEX pelak_public_category_storefront_list ON public.pelak_public_category_storefronts(category,city,id);
CREATE INDEX pelak_public_business_trade_list ON public.pelak_public_category_storefronts(trade_key,city,name,id) WHERE category='business';

CREATE FUNCTION pelak_category_private.storefront_publish(p_id uuid,p_publish boolean) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE s public.pelak_storefront_drafts; seller_phone text;
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  IF p_publish IS TRUE THEN
   IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
   SELECT * INTO s FROM public.pelak_storefront_drafts WHERE id=p_id AND status='pending' FOR UPDATE;
   IF NOT FOUND OR s.category NOT IN('motor','parts','business') THEN RAISE exception 'Storefront category unavailable' USING errcode='22023'; END IF;
   IF s.category='business' AND NOT EXISTS(SELECT 1 FROM pelak_category_private.trade_catalog t WHERE t.trade_key=s.trade_key AND NOT t.manual_verification_required) THEN RAISE exception 'This trade needs separate verification' USING errcode='22023'; END IF;
   IF s.share_verified_phone THEN SELECT '+'||ltrim(phone,'+') INTO seller_phone
    FROM auth.users WHERE id=s.owner_id AND phone_confirmed_at IS NOT NULL; END IF;
   IF seller_phone IS NULL OR seller_phone !~ '^\+98[0-9]{10}$' THEN RAISE exception 'Verified consented phone required' USING errcode='22023'; END IF;
   INSERT INTO public.pelak_public_category_storefronts(id,category,trade_key,name,city,neighborhood,description,contact_phone)
    VALUES(s.id,s.category,s.trade_key,s.name,s.city,s.neighborhood,s.description,seller_phone);
   UPDATE public.pelak_storefront_drafts SET status='approved' WHERE id=p_id;
  ELSE
   PERFORM 1 FROM public.pelak_storefront_drafts WHERE id=p_id AND status='approved'
    AND (owner_id=auth.uid() OR public.pelak_my_admin_role()::text='super_admin') FOR UPDATE;
   IF NOT FOUND THEN RAISE exception 'Storefront is unavailable' USING errcode='22023'; END IF;
   DELETE FROM public.pelak_public_category_storefronts WHERE id=p_id;
   UPDATE public.pelak_storefront_drafts SET status='returned' WHERE id=p_id;
  END IF;
 END $$;
CREATE FUNCTION public.pelak_storefront_publish(p_id uuid,p_publish boolean) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.storefront_publish(p_id,p_publish) $$;
REVOKE ALL ON FUNCTION pelak_category_private.storefront_publish(uuid,boolean),public.pelak_storefront_publish(uuid,boolean)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.storefront_publish(uuid,boolean),public.pelak_storefront_publish(uuid,boolean) TO authenticated;


-- Additive, isolated rate/size guards. Existing car tables and storage policies untouched.
CREATE FUNCTION pelak_category_private.allow_draft_insert(p_owner uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_owner IS DISTINCT FROM auth.uid() OR p_owner IS NULL THEN RETURN false; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-owner:'||p_owner::text,0));
 RETURN (SELECT count(*)<30 FROM public.pelak_category_listing_drafts WHERE owner_id=p_owner AND created_at>=now()-interval '24 hours');
END $$;
REVOKE ALL ON FUNCTION pelak_category_private.allow_draft_insert(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.allow_draft_insert(uuid) TO authenticated;
ALTER POLICY pelak_category_insert ON public.pelak_category_listing_drafts
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status='draft' AND pelak_category_private.allow_draft_insert(owner_id));

CREATE FUNCTION pelak_category_private.allow_photo_insert(p_name text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d_id uuid;
BEGIN
 IF auth.uid() IS NULL OR p_name !~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.jpg$' THEN RETURN false; END IF;
 SELECT id INTO d_id FROM public.pelak_category_listing_drafts
 WHERE id::text=split_part(p_name,'/',1) AND owner_id=auth.uid() AND status IN('draft','returned') AND category<>'lost_documents';
 IF d_id IS NULL THEN RETURN false; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-photo:'||d_id::text,0));
 RETURN (SELECT count(*)<8 FROM storage.objects WHERE bucket_id='pelak-category-photos' AND split_part(name,'/',1)=d_id::text);
END $$;
REVOKE ALL ON FUNCTION pelak_category_private.allow_photo_insert(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.allow_photo_insert(text) TO authenticated;
ALTER POLICY pelak_category_photo_insert ON storage.objects
 WITH CHECK(bucket_id='pelak-category-photos' AND pelak_category_private.allow_photo_insert(name));

-- Seller can mark an approved listing sold, but can't set moderation state directly.
ALTER TABLE public.pelak_category_listing_drafts DROP CONSTRAINT pelak_category_listing_drafts_status_check,
 ADD CONSTRAINT pelak_category_listing_drafts_status_check CHECK(status IN('draft','pending','returned','approved','sold'));
CREATE FUNCTION pelak_category_private.mark_sold(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM public.pelak_category_listing_drafts WHERE id=p_id AND owner_id=auth.uid() AND status='approved' FOR UPDATE;
 IF NOT FOUND THEN RAISE exception 'Listing is unavailable' USING errcode='22023'; END IF;
 DELETE FROM public.pelak_category_public_listings WHERE id=p_id;
 UPDATE public.pelak_category_listing_drafts SET status='sold' WHERE id=p_id;
END $$;
CREATE FUNCTION public.pelak_category_mark_sold(p_id uuid) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.mark_sold(p_id) $$;
REVOKE ALL ON FUNCTION pelak_category_private.mark_sold(uuid), public.pelak_category_mark_sold(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.mark_sold(uuid), public.pelak_category_mark_sold(uuid) TO authenticated;

-- Approved storefront inventory stays public until sold/withdrawn.
-- Only verified storefronts are associated, ordinary listings retain 60 days.
ALTER TABLE public.pelak_category_public_listings
 ADD COLUMN storefront_id uuid REFERENCES public.pelak_public_category_storefronts(id) ON DELETE SET NULL,
 ALTER COLUMN expires_at DROP NOT NULL;
ALTER TABLE public.pelak_category_public_listings ADD CONSTRAINT pelak_public_expiry_or_store
 CHECK((storefront_id IS NULL AND expires_at IS NOT NULL) OR (storefront_id IS NOT NULL AND expires_at IS NULL));
CREATE INDEX pelak_category_offer_price_feed ON public.pelak_category_public_listings(category,intent,amount_toman,published_at DESC,id);
CREATE INDEX pelak_category_store_inventory ON public.pelak_category_public_listings(storefront_id,published_at DESC,id);
ALTER POLICY pelak_category_public_read ON public.pelak_category_public_listings
 USING(expires_at IS NULL OR expires_at>now());
ALTER POLICY pelak_category_photo_public_read ON storage.objects
 USING(bucket_id='pelak-category-photos' AND EXISTS(
 SELECT 1 FROM public.pelak_category_public_listings p WHERE (p.expires_at IS NULL OR p.expires_at>now()) AND p.photo_paths @> ARRAY[name]));
CREATE FUNCTION pelak_category_private.link_storefront_on_publish() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 SELECT p.id INTO NEW.storefront_id FROM public.pelak_category_listing_drafts d
 JOIN public.pelak_storefront_drafts s ON s.owner_id=d.owner_id AND (s.category=d.category OR (d.category='services' AND s.category='business' AND s.trade_key=CASE WHEN d.category='services' AND pg_input_is_valid(d.details,'jsonb') THEN d.details::jsonb->>'رستهٔ شغلی' ELSE NULL END))
 JOIN public.pelak_public_category_storefronts p ON p.id=s.id
 WHERE d.id=NEW.id AND d.category=NEW.category AND NEW.intent='offer';
 IF NEW.storefront_id IS NOT NULL THEN NEW.expires_at:=NULL; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER pelak_category_link_storefront BEFORE INSERT ON public.pelak_category_public_listings
 FOR EACH ROW EXECUTE FUNCTION pelak_category_private.link_storefront_on_publish();
CREATE FUNCTION pelak_category_private.storefront_inventory_lifecycle() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  UPDATE public.pelak_category_public_listings SET storefront_id=NULL,expires_at=now()+interval '60 days' WHERE storefront_id=OLD.id;
  RETURN OLD;
 END IF;
 UPDATE public.pelak_category_public_listings p SET storefront_id=NEW.id,expires_at=NULL
 FROM public.pelak_category_listing_drafts d,public.pelak_storefront_drafts s
 WHERE p.id=d.id AND s.id=NEW.id AND d.owner_id=s.owner_id AND (p.category=NEW.category OR (p.category='services' AND NEW.category='business' AND s.trade_key=CASE WHEN d.category='services' AND pg_input_is_valid(d.details,'jsonb') THEN d.details::jsonb->>'رستهٔ شغلی' ELSE NULL END))
 AND p.intent='offer' AND p.storefront_id IS NULL AND p.expires_at>now();
 RETURN NEW;
END $$;
CREATE TRIGGER pelak_category_attach_store_inventory AFTER INSERT ON public.pelak_public_category_storefronts
 FOR EACH ROW EXECUTE FUNCTION pelak_category_private.storefront_inventory_lifecycle();
CREATE TRIGGER pelak_category_detach_store_inventory BEFORE DELETE ON public.pelak_public_category_storefronts
 FOR EACH ROW EXECUTE FUNCTION pelak_category_private.storefront_inventory_lifecycle();
REVOKE ALL ON FUNCTION pelak_category_private.link_storefront_on_publish(),pelak_category_private.storefront_inventory_lifecycle() FROM PUBLIC,anon,authenticated;


-- Directory typeahead, bounded pages from real approved projections only.
CREATE FUNCTION public.pelak_search_storefronts_v1(p_category text,p_query text DEFAULT '',p_trade_matches text[] DEFAULT ARRAY[]::text[],p_trade text DEFAULT '',p_city text DEFAULT '',p_offset integer DEFAULT 0,p_limit integer DEFAULT 25) RETURNS SETOF public.pelak_public_category_storefronts
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $dir$
 WITH term AS (SELECT regexp_replace(translate(lower(left(coalesce(p_query,''),100)),'يكآأإى','یکااای'),'[[:space:]‌[:punct:]]+','','g') AS q)
 SELECT p.* FROM public.pelak_public_category_storefronts p CROSS JOIN term t
 WHERE p_category IN('motor','parts','business') AND p.category=p_category
 AND (coalesce(p_trade,'')='' OR p.trade_key=p_trade)
 AND (coalesce(p_city,'')='' OR strpos(lower(p.city),lower(left(p_city,80)))>0)
 AND (t.q='' OR strpos(regexp_replace(translate(lower(p.name||' '||p.city||' '||p.neighborhood||' '||p.description),'يكآأإى','یکااای'),'[[:space:]‌[:punct:]]+','','g'),t.q)>0
      OR p.trade_key=ANY(coalesce(p_trade_matches[1:30],ARRAY[]::text[])))
 ORDER BY p.city,p.name,p.id OFFSET greatest(0,least(coalesce(p_offset,0),10000)) LIMIT greatest(1,least(coalesce(p_limit,25),30))
 $dir$;
REVOKE ALL ON FUNCTION public.pelak_search_storefronts_v1(text,text,text[],text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_search_storefronts_v1(text,text,text[],text,text,integer,integer) TO anon,authenticated;
COMMIT;
