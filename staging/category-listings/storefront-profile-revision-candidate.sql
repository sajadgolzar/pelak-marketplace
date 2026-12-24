-- STAGED ONLY. Do not execute on production before isolated QA, scoped backup and explicit approval.
BEGIN;
-- Retain only the exact formerly published avatar pointer for safe owner cleanup
-- on a later replacement. No new public fields, no backfill or new grants.
ALTER TABLE public.pelak_storefront_drafts ADD COLUMN retired_avatar_path text;
-- Same UUID, existing moderation/notification pipeline; the public row and its linked
-- inventory remain unchanged until an administrator approves the revision.
CREATE FUNCTION pelak_category_private.storefront_begin_revision(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE s public.pelak_storefront_drafts;
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  SELECT d.* INTO s FROM public.pelak_storefront_drafts d
   WHERE d.id=p_id AND d.owner_id=auth.uid() AND d.category IN('business','property','motor','parts')
   AND d.status IN('approved','returned') FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.pelak_public_category_storefronts p WHERE p.id=p_id)
    THEN RAISE insufficient_privilege; END IF;
  IF s.status='approved' THEN
   UPDATE public.pelak_storefront_drafts SET status='returned',avatar_reviewed_path=NULL WHERE id=p_id;
  END IF;
 END $$;
REVOKE ALL ON FUNCTION pelak_category_private.storefront_begin_revision(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.storefront_begin_revision(uuid) TO authenticated;
CREATE FUNCTION public.pelak_storefront_begin_revision_v1(p_id uuid) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.storefront_begin_revision(p_id) $$;
REVOKE ALL ON FUNCTION public.pelak_storefront_begin_revision_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_storefront_begin_revision_v1(uuid) TO authenticated;
CREATE FUNCTION public.pelak_storefront_revision_ready_v1() RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION public.pelak_storefront_revision_ready_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_storefront_revision_ready_v1() TO authenticated;

CREATE OR REPLACE FUNCTION pelak_category_private.storefront_publish(p_id uuid,p_publish boolean) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
 END $$;
CREATE OR REPLACE FUNCTION public.pelak_storefront_approve_realestate_v1(p_id uuid,p_reviewed boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
END $$;
CREATE OR REPLACE FUNCTION public.pelak_storefront_archive_v1(p_id uuid,p_restore boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 IF p_restore IS NULL THEN RAISE EXCEPTION 'Action required' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.pelak_storefront_drafts
 WHERE id=p_id AND status=CASE WHEN p_restore THEN 'archived' ELSE 'pending' END FOR UPDATE;
 IF NOT FOUND
 THEN RAISE EXCEPTION 'Storefront is unavailable' USING ERRCODE='22023'; END IF;
 UPDATE public.pelak_storefront_drafts
 SET status=CASE WHEN p_restore THEN 'returned' ELSE 'archived' END WHERE id=p_id;
END $$;
CREATE OR REPLACE FUNCTION pelak_category_private.link_storefront_on_publish() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 SELECT p.id INTO NEW.storefront_id FROM public.pelak_category_listing_drafts d
 JOIN public.pelak_storefront_drafts s ON s.owner_id=d.owner_id
 JOIN public.pelak_public_category_storefronts p ON p.id=s.id AND
 (p.category=d.category OR (d.category='services' AND p.category='business' AND p.trade_key=CASE WHEN pg_input_is_valid(d.details,'jsonb') THEN d.details::jsonb->>'رستهٔ شغلی' ELSE NULL END))
 WHERE d.id=NEW.id AND d.category=NEW.category AND NEW.intent='offer';
 IF NEW.storefront_id IS NOT NULL THEN NEW.expires_at:=NULL; END IF;
 RETURN NEW;
END $$;
COMMIT;
