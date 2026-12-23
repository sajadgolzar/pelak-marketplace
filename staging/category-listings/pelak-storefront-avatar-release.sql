-- STAGED RELEASE ONLY. Apply to a disposable database first after category foundation.
-- No data is overwritten; no public bucket or new service.
BEGIN;
ALTER TABLE public.pelak_storefront_drafts ADD COLUMN avatar_path text, ADD COLUMN avatar_reviewed_path text;
ALTER TABLE public.pelak_storefront_drafts ADD CONSTRAINT pelak_storefront_avatar_reviewed_path_check CHECK (avatar_reviewed_path IS NULL OR avatar_reviewed_path=avatar_path);
ALTER TABLE public.pelak_public_category_storefronts ADD COLUMN avatar_path text;
ALTER TABLE public.pelak_storefront_drafts ADD CONSTRAINT pelak_storefront_avatar_path_check
 CHECK (avatar_path IS NULL OR (split_part(avatar_path,'/',1)=id::text AND avatar_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$'));
ALTER TABLE public.pelak_public_category_storefronts ADD CONSTRAINT pelak_public_storefront_avatar_path_check
 CHECK (avatar_path IS NULL OR (split_part(avatar_path,'/',1)=id::text AND avatar_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$'));
GRANT UPDATE(avatar_path) ON public.pelak_storefront_drafts TO authenticated;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('pelak-storefront-avatars','pelak-storefront-avatars',false,1048576,ARRAY['image/jpeg']);
-- Bound orphan accumulation per draft, and serialize uploads/removals with attachment updates.
-- These narrowly scoped helpers return booleans only and never grant data to a caller.
CREATE FUNCTION pelak_category_private.storefront_avatar_can_upload(p_path text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE s public.pelak_storefront_drafts;
 BEGIN
  IF auth.uid() IS NULL OR p_path !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$' THEN RETURN false; END IF;
  SELECT d.* INTO s FROM public.pelak_storefront_drafts d WHERE d.id=split_part(p_path,'/',1)::uuid AND d.owner_id=auth.uid() AND d.status IN('draft','returned') FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  RETURN (SELECT count(*)<3 FROM storage.objects o WHERE o.bucket_id='pelak-storefront-avatars' AND split_part(o.name,'/',1)=s.id::text);
 END $$;
CREATE FUNCTION pelak_category_private.storefront_avatar_can_remove(p_path text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE s public.pelak_storefront_drafts;
 BEGIN
  IF auth.uid() IS NULL OR p_path !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$' THEN RETURN false; END IF;
  SELECT d.* INTO s FROM public.pelak_storefront_drafts d WHERE d.id=split_part(p_path,'/',1)::uuid AND d.owner_id=auth.uid() AND d.status IN('draft','returned') FOR UPDATE;
  IF NOT FOUND OR s.avatar_path IS NOT DISTINCT FROM p_path THEN RETURN false; END IF;
  RETURN NOT EXISTS(SELECT 1 FROM public.pelak_public_category_storefronts p WHERE p.avatar_path=p_path);
 END $$;
REVOKE ALL ON FUNCTION pelak_category_private.storefront_avatar_can_upload(text),pelak_category_private.storefront_avatar_can_remove(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.storefront_avatar_can_upload(text),pelak_category_private.storefront_avatar_can_remove(text) TO authenticated;
-- Authenticated owners and super-admin reviewers may read private images.
CREATE POLICY pelak_storefront_avatar_owner_read ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='pelak-storefront-avatars' AND EXISTS(
 SELECT 1 FROM public.pelak_storefront_drafts s WHERE s.id::text=split_part(storage.objects.name,'/',1)
 AND (s.owner_id=(SELECT auth.uid()) OR (SELECT public.pelak_my_admin_role()::text)='super_admin')));
-- An anonymous visitor may read ONLY the specific approved projection's image.
CREATE POLICY pelak_storefront_avatar_public_read ON storage.objects FOR SELECT TO anon,authenticated
 USING(bucket_id='pelak-storefront-avatars' AND EXISTS(
 SELECT 1 FROM public.pelak_public_category_storefronts s WHERE s.avatar_path=storage.objects.name));
CREATE POLICY pelak_storefront_avatar_owner_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='pelak-storefront-avatars' AND storage.objects.name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]jpg$'
 AND EXISTS(SELECT 1 FROM public.pelak_storefront_drafts s WHERE s.id::text=split_part(storage.objects.name,'/',1)
 AND s.owner_id=(SELECT auth.uid()) AND s.status IN('draft','returned'))
 AND pelak_category_private.storefront_avatar_can_upload(storage.objects.name));
-- No UPDATE/upsert; new photos use a random immutable path. Never remove an attached photo.
CREATE POLICY pelak_storefront_avatar_owner_delete ON storage.objects FOR DELETE TO authenticated
 USING(bucket_id='pelak-storefront-avatars' AND EXISTS(
 SELECT 1 FROM public.pelak_storefront_drafts s WHERE s.id::text=split_part(storage.objects.name,'/',1)
 AND s.owner_id=(SELECT auth.uid()) AND s.status IN('draft','returned') AND s.avatar_path IS DISTINCT FROM storage.objects.name)
 AND NOT EXISTS(SELECT 1 FROM public.pelak_public_category_storefronts s WHERE s.avatar_path=storage.objects.name)
 AND pelak_category_private.storefront_avatar_can_remove(storage.objects.name));
CREATE FUNCTION pelak_category_private.storefront_avatar_guard() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
 BEGIN
  IF auth.uid() IS NULL OR NEW.owner_id IS DISTINCT FROM auth.uid() OR OLD.status NOT IN('draft','returned') THEN RAISE insufficient_privilege; END IF;
  NEW.avatar_reviewed_path:=NULL;
  IF NEW.avatar_path IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='pelak-storefront-avatars' AND o.name=NEW.avatar_path) THEN RAISE EXCEPTION 'Storefront photo not available' USING ERRCODE='22023'; END IF;
  RETURN NEW;
 END $$;
CREATE TRIGGER pelak_storefront_avatar_guard BEFORE UPDATE OF avatar_path ON public.pelak_storefront_drafts FOR EACH ROW EXECUTE FUNCTION pelak_category_private.storefront_avatar_guard();
-- Existing publication RPC stays authoritative; it creates this projection only after its existing checks.
CREATE FUNCTION pelak_category_private.storefront_avatar_projection() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
 DECLARE checked_path text;
 BEGIN
  SELECT s.avatar_path,s.avatar_reviewed_path INTO NEW.avatar_path,checked_path FROM public.pelak_storefront_drafts s WHERE s.id=NEW.id;
  IF NEW.avatar_path IS NOT NULL AND checked_path IS DISTINCT FROM NEW.avatar_path THEN RAISE EXCEPTION 'PELAK_AVATAR_REVIEW_REQUIRED' USING ERRCODE='22023'; END IF;
  IF NEW.avatar_path IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='pelak-storefront-avatars' AND o.name=NEW.avatar_path) THEN RAISE EXCEPTION 'Storefront photo not available' USING ERRCODE='22023'; END IF;
  RETURN NEW;
 END $$;
CREATE TRIGGER pelak_storefront_avatar_projection BEFORE INSERT ON public.pelak_public_category_storefronts FOR EACH ROW EXECUTE FUNCTION pelak_category_private.storefront_avatar_projection();
REVOKE ALL ON FUNCTION pelak_category_private.storefront_avatar_guard(),pelak_category_private.storefront_avatar_projection() FROM PUBLIC,anon,authenticated;
-- Only a trusted super-admin who inspected this exact pending file can acknowledge it.
-- This does not pretend that MIME metadata alone is byte-level image validation.
CREATE FUNCTION public.pelak_storefront_avatar_review_v1(p_id uuid,p_path text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 BEGIN
  IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
  IF p_path IS NULL OR NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='pelak-storefront-avatars' AND o.name=p_path) THEN RAISE EXCEPTION 'Storefront photo not available' USING ERRCODE='22023'; END IF;
  UPDATE public.pelak_storefront_drafts SET avatar_reviewed_path=p_path WHERE id=p_id AND status='pending' AND avatar_path=p_path;
  IF NOT FOUND THEN RAISE EXCEPTION 'Storefront photo changed' USING ERRCODE='22023'; END IF;
  RETURN true;
 END $$;
REVOKE ALL ON FUNCTION public.pelak_storefront_avatar_review_v1(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_storefront_avatar_review_v1(uuid,text) TO authenticated;
CREATE FUNCTION public.pelak_storefront_avatar_ready_v1() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION public.pelak_storefront_avatar_ready_v1() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pelak_storefront_avatar_ready_v1() TO anon,authenticated;
COMMIT;
