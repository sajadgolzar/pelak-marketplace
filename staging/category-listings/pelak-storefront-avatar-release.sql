-- STAGED RELEASE ONLY. Apply to a disposable database first after category foundation.
-- No data is overwritten; no public bucket or new service.
BEGIN;
ALTER TABLE public.pelak_storefront_drafts ADD COLUMN avatar_path text;
ALTER TABLE public.pelak_public_category_storefronts ADD COLUMN avatar_path text;
ALTER TABLE public.pelak_storefront_drafts ADD CONSTRAINT pelak_storefront_avatar_path_check
 CHECK (avatar_path IS NULL OR (split_part(avatar_path,'/',1)=id::text AND avatar_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'));
ALTER TABLE public.pelak_public_category_storefronts ADD CONSTRAINT pelak_public_storefront_avatar_path_check
 CHECK (avatar_path IS NULL OR (split_part(avatar_path,'/',1)=id::text AND avatar_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'));
GRANT UPDATE(avatar_path) ON public.pelak_storefront_drafts TO authenticated;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('pelak-storefront-avatars','pelak-storefront-avatars',false,1048576,ARRAY['image/jpeg']);
-- Authenticated owners and super-admin reviewers may read private images.
CREATE POLICY pelak_storefront_avatar_owner_read ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='pelak-storefront-avatars' AND EXISTS(
 SELECT 1 FROM public.pelak_storefront_drafts s WHERE s.id::text=split_part(name,'/',1)
 AND (s.owner_id=(SELECT auth.uid()) OR (SELECT public.pelak_my_admin_role()::text)='super_admin')));
-- An anonymous visitor may read ONLY the specific approved projection's image.
CREATE POLICY pelak_storefront_avatar_public_read ON storage.objects FOR SELECT TO anon,authenticated
 USING(bucket_id='pelak-storefront-avatars' AND EXISTS(
 SELECT 1 FROM public.pelak_public_category_storefronts s WHERE s.avatar_path=name));
CREATE POLICY pelak_storefront_avatar_owner_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='pelak-storefront-avatars' AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
 AND EXISTS(SELECT 1 FROM public.pelak_storefront_drafts s WHERE s.id::text=split_part(name,'/',1)
 AND s.owner_id=(SELECT auth.uid()) AND s.status IN('draft','returned')));
-- No UPDATE/upsert; new photos use a random immutable path. Never remove an attached photo.
CREATE POLICY pelak_storefront_avatar_owner_delete ON storage.objects FOR DELETE TO authenticated
 USING(bucket_id='pelak-storefront-avatars' AND EXISTS(
 SELECT 1 FROM public.pelak_storefront_drafts s WHERE s.id::text=split_part(name,'/',1)
 AND s.owner_id=(SELECT auth.uid()) AND s.status IN('draft','returned') AND s.avatar_path IS DISTINCT FROM name)
 AND NOT EXISTS(SELECT 1 FROM public.pelak_public_category_storefronts s WHERE s.avatar_path=name));
CREATE FUNCTION pelak_category_private.storefront_avatar_guard() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
 BEGIN
  IF auth.uid() IS NULL OR NEW.owner_id IS DISTINCT FROM auth.uid() OR OLD.status NOT IN('draft','returned') THEN RAISE insufficient_privilege; END IF;
  IF NEW.avatar_path IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='pelak-storefront-avatars' AND o.name=NEW.avatar_path) THEN RAISE EXCEPTION 'Storefront photo not available' USING ERRCODE='22023'; END IF;
  RETURN NEW;
 END $$;
CREATE TRIGGER pelak_storefront_avatar_guard BEFORE UPDATE OF avatar_path ON public.pelak_storefront_drafts FOR EACH ROW EXECUTE FUNCTION pelak_category_private.storefront_avatar_guard();
-- Existing publication RPC stays authoritative; it creates this projection only after its existing checks.
CREATE FUNCTION pelak_category_private.storefront_avatar_projection() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
 BEGIN
  SELECT s.avatar_path INTO NEW.avatar_path FROM public.pelak_storefront_drafts s WHERE s.id=NEW.id;
  IF NEW.avatar_path IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='pelak-storefront-avatars' AND o.name=NEW.avatar_path) THEN RAISE EXCEPTION 'Storefront photo not available' USING ERRCODE='22023'; END IF;
  RETURN NEW;
 END $$;
CREATE TRIGGER pelak_storefront_avatar_projection BEFORE INSERT ON public.pelak_public_category_storefronts FOR EACH ROW EXECUTE FUNCTION pelak_category_private.storefront_avatar_projection();
REVOKE ALL ON FUNCTION pelak_category_private.storefront_avatar_guard(),pelak_category_private.storefront_avatar_projection() FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.pelak_storefront_avatar_ready_v1() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION public.pelak_storefront_avatar_ready_v1() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pelak_storefront_avatar_ready_v1() TO anon,authenticated;
COMMIT;
