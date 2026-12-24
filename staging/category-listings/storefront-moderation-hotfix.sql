-- STAGED HOTFIX: apply only after a snapshot, disposable DB QA and explicit release approval.
-- Assumes category foundation, property market, avatar release and revision web push are active.
-- No data is deleted; no backfill and no Android changes.
BEGIN;

ALTER TABLE public.pelak_storefront_drafts
  DROP CONSTRAINT pelak_storefront_drafts_status_check,
  ADD CONSTRAINT pelak_storefront_drafts_status_check
    CHECK(status IN('draft','pending','returned','approved','archived'));

CREATE FUNCTION public.pelak_storefront_moderation_ready_v1()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT public.pelak_my_admin_role()::text IS NOT DISTINCT FROM 'super_admin' $$;
REVOKE ALL ON FUNCTION public.pelak_storefront_moderation_ready_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_storefront_moderation_ready_v1() TO authenticated;

-- Soft deletion: pending requests are removed from the review queue, not destroyed.
-- Existing owner/row/storage policies stay unchanged; restoration goes to returned.
CREATE FUNCTION public.pelak_storefront_archive_v1(p_id uuid,p_restore boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 IF p_restore IS NULL THEN RAISE EXCEPTION 'Action required' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.pelak_storefront_drafts
 WHERE id=p_id AND status=CASE WHEN p_restore THEN 'archived' ELSE 'pending' END FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM public.pelak_public_category_storefronts WHERE id=p_id)
 THEN RAISE EXCEPTION 'Storefront is unavailable' USING ERRCODE='22023'; END IF;
 UPDATE public.pelak_storefront_drafts
 SET status=CASE WHEN p_restore THEN 'returned' ELSE 'archived' END WHERE id=p_id;
END $$;
REVOKE ALL ON FUNCTION public.pelak_storefront_archive_v1(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_storefront_archive_v1(uuid,boolean) TO authenticated;

-- Explicit, human review of the real-estate trade only; does not change trade_catalog,
-- existing regulated-trade gates, property/stay activation or ordinary publish RPC.
-- This approves a marketplace profile, not a governmental license or credential.
CREATE FUNCTION public.pelak_storefront_approve_realestate_v1(p_id uuid,p_reviewed boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.pelak_storefront_drafts; seller_phone text;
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
 INSERT INTO public.pelak_public_category_storefronts(id,category,trade_key,name,city,neighborhood,description,contact_phone)
 VALUES(s.id,s.category,s.trade_key,s.name,s.city,s.neighborhood,s.description,seller_phone);
 UPDATE public.pelak_storefront_drafts SET status='approved' WHERE id=p_id;
END $$;
REVOKE ALL ON FUNCTION public.pelak_storefront_approve_realestate_v1(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_storefront_approve_realestate_v1(uuid,boolean) TO authenticated;

-- Add the web event to the existing push queue. Fresh pending transitions (including
-- resubmissions) get one event per eligible super-admin. No backfill or new service.
ALTER TABLE public.pelak_push_events
  ADD CONSTRAINT pelak_push_events_kind_storefront_check
  CHECK(kind IN('new_draft','listing_message','support_message','radar_new_listing','radar_price_drop','new_showroom_review','listing_revision_request','new_storefront_review')) NOT VALID;
ALTER TABLE public.pelak_push_events VALIDATE CONSTRAINT pelak_push_events_kind_storefront_check;
ALTER TABLE public.pelak_push_events DROP CONSTRAINT pelak_push_events_kind_revision_check;

CREATE OR REPLACE FUNCTION public.pelak_android_enqueue_from_push()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.recipient_id IS NOT NULL AND NEW.kind IS DISTINCT FROM 'new_showroom_review'
    AND NEW.kind IS DISTINCT FROM 'new_storefront_review' THEN
   INSERT INTO public.pelak_android_push_outbox(recipient_id,kind,source_id)
   VALUES(NEW.recipient_id,left(coalesce(NEW.kind,'general'),80),NEW.source_id);
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.pelak_push_on_storefront_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE request_id uuid := pg_catalog.gen_random_uuid();
BEGIN
 IF NEW.status='pending' AND OLD.status IS DISTINCT FROM NEW.status THEN
  INSERT INTO public.pelak_push_events(recipient_id,kind,source_id)
   SELECT a.user_id,'new_storefront_review',request_id
   FROM public.admin_roles a WHERE a.role='super_admin' AND a.user_id IS DISTINCT FROM NEW.owner_id
   ON CONFLICT(recipient_id,kind,source_id) DO NOTHING;
 END IF;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'Storefront review notification queue failed: %', SQLSTATE;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.pelak_push_on_storefront_review() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER pelak_push_storefront_review AFTER UPDATE OF status ON public.pelak_storefront_drafts
 FOR EACH ROW WHEN(NEW.status='pending' AND OLD.status IS DISTINCT FROM NEW.status)
 EXECUTE FUNCTION public.pelak_push_on_storefront_review();
COMMIT;
