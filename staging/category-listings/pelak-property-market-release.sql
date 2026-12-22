BEGIN;
ALTER TABLE public.pelak_category_public_listings
 DROP CONSTRAINT pelak_category_public_listings_category_check,
 DROP CONSTRAINT pelak_category_public_listings_check,
 ADD CONSTRAINT pelak_category_public_listings_category_check CHECK(category IN ('services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates')),
 ADD CONSTRAINT pelak_category_public_listings_check CHECK(intent IN ('offer','wanted') AND (intent='offer' OR category IN('services','car_wanted','motor','parts','property')) AND (category<>'car_wanted' OR intent='wanted'));
ALTER TABLE public.pelak_public_category_storefronts
 DROP CONSTRAINT pelak_public_category_storefronts_category_check,
 ADD CONSTRAINT pelak_public_category_storefronts_category_check CHECK(category IN('motor','parts','business','property'));
CREATE FUNCTION pelak_category_private.assert_property_details(p_details text,p_intent text) RETURNS void
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v jsonb; area text; deal text;
BEGIN
 IF NOT pg_catalog.pg_input_is_valid(p_details,'jsonb') THEN RAISE EXCEPTION 'PELAK_PROPERTY_FIELDS_REQUIRED' USING ERRCODE='22023'; END IF;
 v=p_details::jsonb;
 IF jsonb_typeof(v) IS DISTINCT FROM 'object' OR coalesce(v->>'نوع ملک','') NOT IN ('آپارتمان','خانه و ویلا','زمین','مغازه و تجاری','اداری','سایر') THEN RAISE EXCEPTION 'PELAK_PROPERTY_FIELDS_REQUIRED' USING ERRCODE='22023'; END IF;
 deal=CASE WHEN p_intent='wanted' THEN v->>'نوع درخواست خرید یا اجاره' ELSE v->>'نوع معامله' END;
 IF (p_intent='wanted' AND coalesce(deal,'') NOT IN('خرید','رهن و اجاره')) OR (p_intent='offer' AND coalesce(deal,'') NOT IN('فروش','رهن و اجاره')) THEN RAISE EXCEPTION 'PELAK_PROPERTY_FIELDS_REQUIRED' USING ERRCODE='22023'; END IF;
END $$;
REVOKE ALL ON FUNCTION pelak_category_private.assert_property_details(text,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION pelak_category_private.submit(p_id uuid) RETURNS void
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
 END $$;

CREATE OR REPLACE FUNCTION pelak_category_private.approve(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
  INSERT INTO public.pelak_category_public_listings(id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone)
   VALUES(d.id,d.category,d.title,d.city,d.details,d.intent,d.amount_toman,d.photo_paths,seller_phone);
  UPDATE public.pelak_category_listing_drafts SET status='approved' WHERE id=p_id;
 END $$;

CREATE OR REPLACE FUNCTION pelak_category_private.storefront_publish(p_id uuid,p_publish boolean) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE s public.pelak_storefront_drafts; seller_phone text;
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  IF p_publish IS TRUE THEN
   IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
   SELECT * INTO s FROM public.pelak_storefront_drafts WHERE id=p_id AND status='pending' FOR UPDATE;
   IF NOT FOUND OR s.category NOT IN('motor','parts','business','property') THEN RAISE exception 'Storefront category unavailable' USING errcode='22023'; END IF;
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

CREATE OR REPLACE FUNCTION public.pelak_search_storefronts_v1(p_category text,p_query text DEFAULT '',p_trade_matches text[] DEFAULT ARRAY[]::text[],p_trade text DEFAULT '',p_city text DEFAULT '',p_offset integer DEFAULT 0,p_limit integer DEFAULT 25) RETURNS SETOF public.pelak_public_category_storefronts
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $dir$
 WITH term AS (SELECT regexp_replace(translate(lower(left(coalesce(p_query,''),100)),'يكآأإى','یکااای'),'[[:space:]‌[:punct:]]+','','g') AS q)
 SELECT p.* FROM public.pelak_public_category_storefronts p CROSS JOIN term t
 WHERE p_category IN('motor','parts','business','property') AND p.category=p_category
 AND (coalesce(p_trade,'')='' OR p.trade_key=p_trade)
 AND (coalesce(p_city,'')='' OR strpos(lower(p.city),lower(left(p_city,80)))>0)
 AND (t.q='' OR strpos(regexp_replace(translate(lower(p.name||' '||p.city||' '||p.neighborhood||' '||p.description),'يكآأإى','یکااای'),'[[:space:]‌[:punct:]]+','','g'),t.q)>0
      OR p.trade_key=ANY(coalesce(p_trade_matches[1:30],ARRAY[]::text[])))
 ORDER BY p.city,p.name,p.id OFFSET greatest(0,least(coalesce(p_offset,0),10000)) LIMIT greatest(1,least(coalesce(p_limit,25),30))
 $dir$;

CREATE OR REPLACE FUNCTION pelak_category_private.require_review_phone() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ BEGIN
 IF NEW.status='pending' AND OLD.status IS DISTINCT FROM NEW.status AND
    (TG_TABLE_NAME='pelak_category_listing_drafts' OR NEW.category IN ('motor','parts','business','property')) THEN
  IF auth.uid() IS NULL OR NEW.owner_id IS DISTINCT FROM auth.uid() OR NOT EXISTS (
   SELECT 1 FROM auth.users u WHERE u.id=NEW.owner_id AND u.phone_confirmed_at IS NOT NULL AND u.phone ~ '^([+])?989[0-9]{9}$'
  ) THEN RAISE EXCEPTION 'PELAK_VERIFIED_IR_PHONE_REQUIRED' USING ERRCODE='22023'; END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.pelak_property_market_ready_v1() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION public.pelak_property_market_ready_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_property_market_ready_v1() TO anon,authenticated;

COMMIT;
