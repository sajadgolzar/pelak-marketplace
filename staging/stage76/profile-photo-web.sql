-- Stage 7.6 preview only: separately approve before production. Existing native/legacy RPCs unchanged.
BEGIN;
CREATE FUNCTION public.pelak_free_showroom_save_with_media_v1(p_business_name text,p_city text,p_public_phone text DEFAULT NULL,p_bio text DEFAULT NULL,p_avatar_path text DEFAULT NULL,p_cover_path text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE previous jsonb; result jsonb; media jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text,7601));
 -- A failed media validation rolls the entire SQL statement back, including new pending profile creation.
 previous:=public.pelak_free_showroom_me();
 IF previous IS NULL AND (p_avatar_path IS NULL OR btrim(p_avatar_path)='') THEN RAISE EXCEPTION 'PELAK_PROFILE_PHOTO_REQUIRED' USING ERRCODE='22023'; END IF;
 result:=public.pelak_free_showroom_save(p_business_name,p_city,p_public_phone,p_bio);
 IF p_avatar_path IS NOT NULL OR p_cover_path IS NOT NULL THEN
  media:=public.pelak_free_showroom_media_save(p_avatar_path,p_cover_path);
  result:=result||media;
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.pelak_free_showroom_save_with_media_v1(text,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_free_showroom_save_with_media_v1(text,text,text,text,text,text) TO authenticated;
-- Only new web submissions need a real existing owned avatar. Draft saving and legacy/native API remain compatible.
CREATE FUNCTION public.pelak_storefront_submit_with_avatar_v1(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE path text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
 SELECT avatar_path INTO path FROM public.pelak_storefront_drafts WHERE id=p_id AND owner_id=auth.uid() AND status IN('draft','returned');
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 IF path IS NULL OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='pelak-storefront-avatars' AND name=path) THEN RAISE EXCEPTION 'PELAK_PROFILE_PHOTO_REQUIRED' USING ERRCODE='22023'; END IF;
 PERFORM public.pelak_storefront_review(p_id,false);
END $$;
REVOKE ALL ON FUNCTION public.pelak_storefront_submit_with_avatar_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_storefront_submit_with_avatar_v1(uuid) TO authenticated;
-- The public existing showroom bucket permits upload; cleanup via Storage API is limited to the caller's unreferenced assets.
CREATE FUNCTION pelak_category_private.showroom_media_unreferenced_v1(p_path text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_path IS NULL OR p_path !~ ('^'||actor::text||'/(avatar|cover)-[A-Za-z0-9-]+[.]jpg$') THEN RETURN false; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,7601));
 PERFORM 1 FROM public.pelak_dealer_profiles WHERE user_id=actor FOR UPDATE;
 RETURN NOT EXISTS(SELECT 1 FROM public.pelak_dealer_profiles WHERE free_avatar_path=p_path OR free_cover_path=p_path OR position(p_path in coalesce(logo_url,''))>0);
END $$;
REVOKE ALL ON FUNCTION pelak_category_private.showroom_media_unreferenced_v1(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.showroom_media_unreferenced_v1(text) TO authenticated;
CREATE POLICY pelak_showroom_owner_read_media_v1 ON storage.objects FOR SELECT TO authenticated USING(bucket_id='pelak-showrooms' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
CREATE POLICY pelak_showroom_owner_cleanup_media_v1 ON storage.objects FOR DELETE TO authenticated USING(bucket_id='pelak-showrooms' AND pelak_category_private.showroom_media_unreferenced_v1(name));
COMMIT;
