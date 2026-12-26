-- CANDIDATE ONLY. Explicit owner approval and a recoverable scoped backup
-- are required before applying to the operational project.
BEGIN;
ALTER TABLE pelak_listing_audit.events
 ADD COLUMN removal_source text,
 ADD COLUMN removal_category text,
 ADD CONSTRAINT pelak_audit_owner_removal_source_check CHECK (
  (removal_source IS NULL AND removal_category IS NULL) OR
  (removal_source IS NOT NULL AND removal_source='vehicle' AND removal_category IS NULL) OR
  (removal_source IS NOT NULL AND removal_source IN ('category','storefront') AND removal_category IS NOT NULL) OR
  (removal_source IS NOT NULL AND removal_source='showroom' AND removal_category IS NULL)
 );
-- Preserve every existing car audit event and the existing 6-month retention job.
CREATE OR REPLACE FUNCTION pelak_listing_audit.capture() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE fields text[] := '{}'; prior jsonb; current_row jsonb; source text;
BEGIN
 IF tg_relid <> 'public.listings'::regclass THEN RAISE EXCEPTION 'Unexpected audit source'; END IF;
 IF tg_op = 'UPDATE' THEN
  prior := to_jsonb(old); current_row := to_jsonb(new);
  SELECT coalesce(array_agg(k ORDER BY k), '{}'::text[]) INTO fields
  FROM jsonb_object_keys(current_row) AS keys(k)
  WHERE k <> 'updated_at' AND prior->k IS DISTINCT FROM current_row->k;
  IF cardinality(fields)=0 THEN RETURN new; END IF;
  IF auth.uid()=new.user_id AND old.user_id=new.user_id
     AND old.listing_status IN ('draft','published') AND new.listing_status='archived'
     AND new.archive_reason='cancelled' THEN source:='vehicle'; END IF;
 END IF;
 IF tg_op='DELETE' THEN
  INSERT INTO pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status)
  VALUES(old.id,old.user_id,auth.uid(),tg_op,old.listing_status);
  RETURN old;
 END IF;
 INSERT INTO pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status,new_status,changed_fields,removal_source)
 VALUES(new.id,new.user_id,auth.uid(),tg_op,CASE WHEN tg_op='UPDATE' THEN old.listing_status END,new.listing_status,fields,source);
 RETURN new;
END $$;
-- Category return by a moderator, sold/completed and expiry are not removal requests.
-- Capture only an owner-initiated approved->returned transition; no private text
-- or contact information is copied into the existing retention-controlled audit.
CREATE FUNCTION pelak_listing_audit.capture_category_owner_removal_v1() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF tg_relid <> 'public.pelak_category_listing_drafts'::regclass OR tg_op<>'UPDATE'
 THEN RAISE EXCEPTION 'Unexpected audit source'; END IF;
 IF old.status='approved' AND new.status='returned' AND old.owner_id=new.owner_id
   AND auth.uid()=new.owner_id THEN
  INSERT INTO pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status,new_status,changed_fields,removal_source,removal_category)
  VALUES(new.id,new.owner_id,auth.uid(),'UPDATE',old.status,new.status,ARRAY['status'],'category',new.category);
 END IF;
 RETURN new;
END $$;
REVOKE ALL ON FUNCTION pelak_listing_audit.capture_category_owner_removal_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER pelak_category_owner_removal_audit_v1
 AFTER UPDATE OF status ON public.pelak_category_listing_drafts FOR EACH ROW
 WHEN (OLD.status='approved' AND NEW.status='returned')
 EXECUTE FUNCTION pelak_listing_audit.capture_category_owner_removal_v1();
-- Owner-only removal of a published virtual storefront, including when a
-- revision is in progress. Existing storefront inventory FK is ON DELETE SET NULL;
-- no draft, photo or independent listing is deleted. The trigger also captures
-- the older approved-storefront withdrawal route without double recording.
CREATE FUNCTION pelak_listing_audit.capture_storefront_owner_removal_v1() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d public.pelak_storefront_drafts%ROWTYPE;
BEGIN
 IF tg_relid<>'public.pelak_public_category_storefronts'::regclass OR tg_op<>'DELETE'
 THEN RAISE EXCEPTION 'Unexpected audit source'; END IF;
 SELECT * INTO d FROM public.pelak_storefront_drafts WHERE id=old.id;
 IF FOUND AND auth.uid()=d.owner_id THEN
  INSERT INTO pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status,new_status,changed_fields,removal_source,removal_category)
  VALUES(d.id,d.owner_id,auth.uid(),'DELETE',d.status,'returned',ARRAY['status'],'storefront',d.category);
 END IF;
 RETURN old;
END $$;
REVOKE ALL ON FUNCTION pelak_listing_audit.capture_storefront_owner_removal_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER pelak_storefront_owner_removal_audit_v1
 AFTER DELETE ON public.pelak_public_category_storefronts FOR EACH ROW
 EXECUTE FUNCTION pelak_listing_audit.capture_storefront_owner_removal_v1();
CREATE FUNCTION public.pelak_owner_remove_storefront_v1(p_id uuid) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=auth.uid(); affected integer;
BEGIN
 IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM public.pelak_storefront_drafts
  WHERE id=p_id AND owner_id=actor FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 DELETE FROM public.pelak_public_category_storefronts WHERE id=p_id;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RETURN false; END IF;
 UPDATE public.pelak_storefront_drafts SET status='returned' WHERE id=p_id AND owner_id=actor;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.pelak_owner_remove_storefront_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.pelak_owner_remove_storefront_v1(uuid) TO authenticated;

-- Hide only the authenticated owner's approved showroom profile; retain the
-- profile, its photos, inventory, subscription and all independent car ads.
CREATE FUNCTION pelak_listing_audit.capture_showroom_owner_removal_v1() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF tg_relid<>'public.pelak_dealer_profiles'::regclass OR tg_op<>'UPDATE'
 THEN RAISE EXCEPTION 'Unexpected audit source'; END IF;
 IF old.free_profile_public=true AND new.free_profile_public=false
    AND old.status='approved' AND old.user_id=new.user_id AND auth.uid()=new.user_id THEN
  INSERT INTO pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status,new_status,changed_fields,removal_source)
  VALUES(new.user_id,new.user_id,auth.uid(),'UPDATE','approved','hidden',ARRAY['free_profile_public'],'showroom');
 END IF;
 RETURN new;
END $$;
REVOKE ALL ON FUNCTION pelak_listing_audit.capture_showroom_owner_removal_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER pelak_showroom_owner_removal_audit_v1
 AFTER UPDATE OF free_profile_public ON public.pelak_dealer_profiles FOR EACH ROW
 WHEN (OLD.free_profile_public=true AND NEW.free_profile_public=false)
 EXECUTE FUNCTION pelak_listing_audit.capture_showroom_owner_removal_v1();
CREATE FUNCTION public.pelak_owner_remove_showroom_v1() RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=auth.uid(); affected integer;
BEGIN
 IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
 PERFORM pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,7601));
 UPDATE public.pelak_dealer_profiles SET free_profile_public=false,updated_at=now()
 WHERE user_id=actor AND status='approved' AND free_profile_public=true;
 GET DIAGNOSTICS affected=ROW_COUNT; RETURN affected=1;
END $$;
REVOKE ALL ON FUNCTION public.pelak_owner_remove_showroom_v1() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.pelak_owner_remove_showroom_v1() TO authenticated;

-- Keep an intentionally hidden showroom hidden when editing its profile.
-- New profile registration and existing admin enable/review stay unchanged.
CREATE OR REPLACE FUNCTION public.pelak_free_showroom_save(p_business_name text, p_city text, p_public_phone text DEFAULT NULL::text, p_bio text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.pelak_dealer_profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Login required';
  END IF;

  IF length(btrim(coalesce(p_business_name, ''))) NOT BETWEEN 2 AND 100
     OR length(btrim(coalesce(p_city, ''))) NOT BETWEEN 2 AND 80
     OR length(btrim(coalesce(p_public_phone, ''))) > 22
     OR length(coalesce(p_bio, '')) > 700
  THEN
    RAISE EXCEPTION 'Invalid showroom information';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.pelak_dealer_profiles
    WHERE user_id = v_uid
      AND status = 'rejected'
  ) THEN
    RAISE EXCEPTION 'Profile requires admin review';
  END IF;

  INSERT INTO public.pelak_dealer_profiles (
    user_id,
    business_name,
    city,
    contact_phone,
    public_phone,
    bio,
    status,
    slug,
    free_profile_public
  )
  VALUES (
    v_uid,
    btrim(p_business_name),
    btrim(p_city),
    nullif(btrim(coalesce(p_public_phone, '')), ''),
    nullif(btrim(coalesce(p_public_phone, '')), ''),
    btrim(coalesce(p_bio, '')),
    'pending',
    'showroom-' || replace(v_uid::text, '-', ''),
    true
  )
  ON CONFLICT (user_id)
  DO UPDATE SET
    business_name = EXCLUDED.business_name,
    city = EXCLUDED.city,
    public_phone = EXCLUDED.public_phone,
    bio = EXCLUDED.bio,
    free_profile_public = public.pelak_dealer_profiles.free_profile_public,
    slug = coalesce(
      nullif(btrim(public.pelak_dealer_profiles.slug), ''),
      EXCLUDED.slug
    ),
    updated_at = now()
  WHERE public.pelak_dealer_profiles.status <> 'rejected'
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile requires admin review';
  END IF;

  RETURN jsonb_build_object(
    'user_id', v_row.user_id,
    'name', v_row.business_name,
    'slug', v_row.slug,
    'status', v_row.status,
    'free_profile_public', v_row.free_profile_public
  );
END;
$function$;
-- Internal data remains non-exposed. Only the existing super_admin role may
-- read the bounded combined list, with no arbitrary owner/contact data returned.
CREATE FUNCTION public.pelak_admin_removal_requests_v1(p_before bigint DEFAULT NULL,p_limit integer DEFAULT 31)
 RETURNS TABLE(event_id bigint,source_kind text,category text,item_id uuid,requested_at timestamptz,title text,current_status text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin'
 THEN RAISE insufficient_privilege; END IF;
 RETURN QUERY
 SELECT e.event_id,
       coalesce(e.removal_source,'vehicle') AS source_kind,
       e.removal_category,
       e.listing_id,
       e.occurred_at,
       CASE e.removal_source WHEN 'category' THEN c.title::text WHEN 'storefront' THEN st.name::text WHEN 'showroom' THEN sh.business_name::text ELSE l.title::text END,
       CASE e.removal_source WHEN 'category' THEN c.status::text WHEN 'storefront' THEN CASE WHEN sp.id IS NOT NULL THEN 'approved' ELSE st.status::text END WHEN 'showroom' THEN CASE WHEN sh.user_id IS NULL THEN NULL WHEN sh.free_profile_public AND sh.status='approved' THEN 'approved' ELSE 'hidden' END ELSE l.listing_status::text END
 FROM pelak_listing_audit.events e
 LEFT JOIN public.listings l ON (e.removal_source IS NULL OR e.removal_source='vehicle') AND l.id=e.listing_id AND l.user_id=e.owner_id
 LEFT JOIN public.pelak_category_listing_drafts c ON e.removal_source='category' AND c.id=e.listing_id AND c.owner_id=e.owner_id
 LEFT JOIN public.pelak_storefront_drafts st ON e.removal_source='storefront' AND st.id=e.listing_id AND st.owner_id=e.owner_id
 LEFT JOIN public.pelak_public_category_storefronts sp ON sp.id=st.id
 LEFT JOIN public.pelak_dealer_profiles sh ON e.removal_source='showroom' AND sh.user_id=e.listing_id AND sh.user_id=e.owner_id
 WHERE (p_before IS NULL OR e.event_id<p_before)
 AND (
  e.removal_source IN ('vehicle','category','storefront','showroom')
  OR (e.removal_source IS NULL AND e.event_type='UPDATE' AND e.actor_id=e.owner_id
      AND e.previous_status IN ('draft','published') AND e.new_status='archived'
      AND l.archive_reason='cancelled' AND 'archive_reason'=ANY(e.changed_fields))
 )
 ORDER BY e.event_id DESC LIMIT greatest(1,least(coalesce(p_limit,31),51));
END $$;
REVOKE ALL ON FUNCTION public.pelak_admin_removal_requests_v1(bigint,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.pelak_admin_removal_requests_v1(bigint,integer) TO authenticated;
COMMIT;
