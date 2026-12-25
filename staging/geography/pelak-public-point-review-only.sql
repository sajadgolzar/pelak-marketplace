-- REVIEW ONLY: not applied, not included in gesture PR.
BEGIN;
ALTER TABLE public.pelak_category_listing_drafts ADD COLUMN public_latitude numeric(8,5), ADD COLUMN public_longitude numeric(8,5), ADD CONSTRAINT pelak_category_listing_drafts_public_point_ck CHECK ((public_latitude IS NULL AND public_longitude IS NULL) OR (public_latitude IS NOT NULL AND public_longitude IS NOT NULL AND public_latitude BETWEEN -90 AND 90 AND public_longitude BETWEEN -180 AND 180));
ALTER TABLE public.pelak_category_public_listings ADD COLUMN public_latitude numeric(8,5), ADD COLUMN public_longitude numeric(8,5), ADD CONSTRAINT pelak_category_public_listings_public_point_ck CHECK ((public_latitude IS NULL AND public_longitude IS NULL) OR (public_latitude IS NOT NULL AND public_longitude IS NOT NULL AND public_latitude BETWEEN -90 AND 90 AND public_longitude BETWEEN -180 AND 180));
ALTER TABLE public.pelak_storefront_drafts ADD COLUMN public_latitude numeric(8,5), ADD COLUMN public_longitude numeric(8,5), ADD CONSTRAINT pelak_storefront_drafts_public_point_ck CHECK ((public_latitude IS NULL AND public_longitude IS NULL) OR (public_latitude IS NOT NULL AND public_longitude IS NOT NULL AND public_latitude BETWEEN -90 AND 90 AND public_longitude BETWEEN -180 AND 180));
ALTER TABLE public.pelak_public_category_storefronts ADD COLUMN public_latitude numeric(8,5), ADD COLUMN public_longitude numeric(8,5), ADD CONSTRAINT pelak_public_category_storefronts_public_point_ck CHECK ((public_latitude IS NULL AND public_longitude IS NULL) OR (public_latitude IS NOT NULL AND public_longitude IS NOT NULL AND public_latitude BETWEEN -90 AND 90 AND public_longitude BETWEEN -180 AND 180));
GRANT INSERT(public_latitude,public_longitude), UPDATE(public_latitude,public_longitude) ON public.pelak_category_listing_drafts TO authenticated;
GRANT INSERT(public_latitude,public_longitude), UPDATE(public_latitude,public_longitude) ON public.pelak_storefront_drafts TO authenticated;
DO $point_guard$ BEGIN IF pg_get_functiondef('pelak_category_private.approve(uuid)'::regprocedure) IS DISTINCT FROM $oldfunc$CREATE OR REPLACE FUNCTION pelak_category_private.approve(p_id uuid)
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
  INSERT INTO public.pelak_category_public_listings(id,category,title,city,details,intent,amount_toman,photo_paths,contact_phone)
   VALUES(d.id,d.category,d.title,d.city,d.details,d.intent,d.amount_toman,d.photo_paths,seller_phone);
  UPDATE public.pelak_category_listing_drafts SET status='approved' WHERE id=p_id;
 END $function$
$oldfunc$ THEN RAISE EXCEPTION 'Existing function changed, stop and re-review: pelak_category_private.approve(uuid)'; END IF; END; $point_guard$;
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
 END $function$;
DO $point_guard$ BEGIN IF pg_get_functiondef('pelak_category_private.storefront_publish(uuid,boolean)'::regprocedure) IS DISTINCT FROM $oldfunc$CREATE OR REPLACE FUNCTION pelak_category_private.storefront_publish(p_id uuid, p_publish boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE s public.pelak_storefront_drafts; seller_phone text; old_avatar text;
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
   SELECT avatar_path INTO old_avatar FROM public.pelak_public_category_storefronts WHERE id=p_id;
   INSERT INTO public.pelak_public_category_storefronts(id,category,trade_key,name,city,neighborhood,description,contact_phone)
    VALUES(s.id,s.category,s.trade_key,s.name,s.city,s.neighborhood,s.description,seller_phone)
 ON CONFLICT(id) DO UPDATE SET
  category=EXCLUDED.category,trade_key=EXCLUDED.trade_key,name=EXCLUDED.name,city=EXCLUDED.city,
  neighborhood=EXCLUDED.neighborhood,description=EXCLUDED.description,
  contact_phone=EXCLUDED.contact_phone,avatar_path=EXCLUDED.avatar_path;
   UPDATE public.pelak_storefront_drafts SET status='approved',
    retired_avatar_path=CASE WHEN old_avatar IS NOT NULL AND old_avatar IS DISTINCT FROM s.avatar_path THEN old_avatar ELSE retired_avatar_path END WHERE id=p_id;
  ELSE
   PERFORM 1 FROM public.pelak_storefront_drafts WHERE id=p_id AND status='approved'
    AND (owner_id=auth.uid() OR public.pelak_my_admin_role()::text='super_admin') FOR UPDATE;
   IF NOT FOUND THEN RAISE exception 'Storefront is unavailable' USING errcode='22023'; END IF;
   DELETE FROM public.pelak_public_category_storefronts WHERE id=p_id;
   UPDATE public.pelak_storefront_drafts SET status='returned' WHERE id=p_id;
  END IF;
 END $function$
$oldfunc$ THEN RAISE EXCEPTION 'Existing function changed, stop and re-review: pelak_category_private.storefront_publish(uuid,boolean)'; END IF; END; $point_guard$;
CREATE OR REPLACE FUNCTION pelak_category_private.storefront_publish(p_id uuid, p_publish boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE s public.pelak_storefront_drafts; seller_phone text; old_avatar text;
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
   SELECT avatar_path INTO old_avatar FROM public.pelak_public_category_storefronts WHERE id=p_id;
   INSERT INTO public.pelak_public_category_storefronts(id,category,trade_key,name,city,neighborhood,description,contact_phone,public_latitude,public_longitude)
    VALUES(s.id,s.category,s.trade_key,s.name,s.city,s.neighborhood,s.description,seller_phone,s.public_latitude,s.public_longitude)
 ON CONFLICT(id) DO UPDATE SET
  category=EXCLUDED.category,trade_key=EXCLUDED.trade_key,name=EXCLUDED.name,city=EXCLUDED.city,
  neighborhood=EXCLUDED.neighborhood,description=EXCLUDED.description,
  contact_phone=EXCLUDED.contact_phone,avatar_path=EXCLUDED.avatar_path,public_latitude=EXCLUDED.public_latitude,public_longitude=EXCLUDED.public_longitude;
   UPDATE public.pelak_storefront_drafts SET status='approved',
    retired_avatar_path=CASE WHEN old_avatar IS NOT NULL AND old_avatar IS DISTINCT FROM s.avatar_path THEN old_avatar ELSE retired_avatar_path END WHERE id=p_id;
  ELSE
   PERFORM 1 FROM public.pelak_storefront_drafts WHERE id=p_id AND status='approved'
    AND (owner_id=auth.uid() OR public.pelak_my_admin_role()::text='super_admin') FOR UPDATE;
   IF NOT FOUND THEN RAISE exception 'Storefront is unavailable' USING errcode='22023'; END IF;
   DELETE FROM public.pelak_public_category_storefronts WHERE id=p_id;
   UPDATE public.pelak_storefront_drafts SET status='returned' WHERE id=p_id;
  END IF;
 END $function$;
DO $point_guard$ BEGIN IF pg_get_functiondef('public.pelak_storefront_approve_realestate_v1(uuid,boolean)'::regprocedure) IS DISTINCT FROM $oldfunc$CREATE OR REPLACE FUNCTION public.pelak_storefront_approve_realestate_v1(p_id uuid, p_reviewed boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE s public.pelak_storefront_drafts; seller_phone text; old_avatar text;
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin'
 THEN RAISE insufficient_privilege; END IF;
 IF p_reviewed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Manual review required' USING ERRCODE='22023'; END IF;
 SELECT * INTO s FROM public.pelak_storefront_drafts
 WHERE id=p_id AND status='pending' AND category='business' AND trade_key='realestate' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Storefront is unavailable' USING ERRCODE='22023'; END IF;
 IF s.avatar_path IS NOT NULL AND (s.avatar_reviewed_path IS DISTINCT FROM s.avatar_path OR NOT EXISTS(
   SELECT 1 FROM storage.objects WHERE bucket_id='pelak-storefront-avatars' AND name=s.avatar_path
 )) THEN RAISE EXCEPTION 'PELAK_AVATAR_REVIEW_REQUIRED' USING ERRCODE='22023'; END IF;
 IF s.share_verified_phone THEN SELECT '+'||ltrim(phone,'+') INTO seller_phone
 FROM auth.users WHERE id=s.owner_id AND phone_confirmed_at IS NOT NULL; END IF;
 IF seller_phone IS NULL OR seller_phone !~ '^\+989[0-9]{9}$'
 THEN RAISE EXCEPTION 'Verified consented phone required' USING ERRCODE='22023'; END IF;
 SELECT avatar_path INTO old_avatar FROM public.pelak_public_category_storefronts WHERE id=p_id;
   INSERT INTO public.pelak_public_category_storefronts(id,category,trade_key,name,city,neighborhood,description,contact_phone)
 VALUES(s.id,s.category,s.trade_key,s.name,s.city,s.neighborhood,s.description,seller_phone)
 ON CONFLICT(id) DO UPDATE SET
  category=EXCLUDED.category,trade_key=EXCLUDED.trade_key,name=EXCLUDED.name,city=EXCLUDED.city,
  neighborhood=EXCLUDED.neighborhood,description=EXCLUDED.description,
  contact_phone=EXCLUDED.contact_phone,avatar_path=EXCLUDED.avatar_path;
 UPDATE public.pelak_storefront_drafts SET status='approved',
    retired_avatar_path=CASE WHEN old_avatar IS NOT NULL AND old_avatar IS DISTINCT FROM s.avatar_path THEN old_avatar ELSE retired_avatar_path END WHERE id=p_id;
END $function$
$oldfunc$ THEN RAISE EXCEPTION 'Existing function changed, stop and re-review: public.pelak_storefront_approve_realestate_v1(uuid,boolean)'; END IF; END; $point_guard$;
CREATE OR REPLACE FUNCTION public.pelak_storefront_approve_realestate_v1(p_id uuid, p_reviewed boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE s public.pelak_storefront_drafts; seller_phone text; old_avatar text;
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin'
 THEN RAISE insufficient_privilege; END IF;
 IF p_reviewed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Manual review required' USING ERRCODE='22023'; END IF;
 SELECT * INTO s FROM public.pelak_storefront_drafts
 WHERE id=p_id AND status='pending' AND category='business' AND trade_key='realestate' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Storefront is unavailable' USING ERRCODE='22023'; END IF;
 IF s.avatar_path IS NOT NULL AND (s.avatar_reviewed_path IS DISTINCT FROM s.avatar_path OR NOT EXISTS(
   SELECT 1 FROM storage.objects WHERE bucket_id='pelak-storefront-avatars' AND name=s.avatar_path
 )) THEN RAISE EXCEPTION 'PELAK_AVATAR_REVIEW_REQUIRED' USING ERRCODE='22023'; END IF;
 IF s.share_verified_phone THEN SELECT '+'||ltrim(phone,'+') INTO seller_phone
 FROM auth.users WHERE id=s.owner_id AND phone_confirmed_at IS NOT NULL; END IF;
 IF seller_phone IS NULL OR seller_phone !~ '^\+989[0-9]{9}$'
 THEN RAISE EXCEPTION 'Verified consented phone required' USING ERRCODE='22023'; END IF;
 SELECT avatar_path INTO old_avatar FROM public.pelak_public_category_storefronts WHERE id=p_id;
   INSERT INTO public.pelak_public_category_storefronts(id,category,trade_key,name,city,neighborhood,description,contact_phone,public_latitude,public_longitude)
 VALUES(s.id,s.category,s.trade_key,s.name,s.city,s.neighborhood,s.description,seller_phone,s.public_latitude,s.public_longitude)
 ON CONFLICT(id) DO UPDATE SET
  category=EXCLUDED.category,trade_key=EXCLUDED.trade_key,name=EXCLUDED.name,city=EXCLUDED.city,
  neighborhood=EXCLUDED.neighborhood,description=EXCLUDED.description,
  contact_phone=EXCLUDED.contact_phone,avatar_path=EXCLUDED.avatar_path,public_latitude=EXCLUDED.public_latitude,public_longitude=EXCLUDED.public_longitude;
 UPDATE public.pelak_storefront_drafts SET status='approved',
    retired_avatar_path=CASE WHEN old_avatar IS NOT NULL AND old_avatar IS DISTINCT FROM s.avatar_path THEN old_avatar ELSE retired_avatar_path END WHERE id=p_id;
END $function$;
COMMIT;
-- Existing SELECT table grants continue to expose only approved public projections; no new public write privileges. Existing RLS is unchanged.

