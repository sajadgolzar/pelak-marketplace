-- Rollback of the candidate only; preserves all audit rows and metadata columns.
-- Authorization required before production changes. Roll back website first.
BEGIN;
DROP TRIGGER IF EXISTS pelak_storefront_owner_removal_audit_v1 ON public.pelak_public_category_storefronts;
DROP TRIGGER IF EXISTS pelak_showroom_owner_removal_audit_v1 ON public.pelak_dealer_profiles;
DROP FUNCTION IF EXISTS pelak_listing_audit.capture_storefront_owner_removal_v1();
DROP FUNCTION IF EXISTS pelak_listing_audit.capture_showroom_owner_removal_v1();
DROP FUNCTION IF EXISTS public.pelak_owner_remove_storefront_v1(uuid);
DROP FUNCTION IF EXISTS public.pelak_owner_remove_showroom_v1();
DROP TRIGGER IF EXISTS pelak_category_owner_removal_audit_v1 ON public.pelak_category_listing_drafts;
DROP FUNCTION IF EXISTS pelak_listing_audit.capture_category_owner_removal_v1();
DROP FUNCTION IF EXISTS public.pelak_admin_removal_requests_v1(bigint,integer);
CREATE OR REPLACE FUNCTION pelak_listing_audit.capture()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare fields text[] := '{}'; prior jsonb; current_row jsonb;
begin
 if tg_relid <> 'public.listings'::regclass then raise exception 'Unexpected audit source'; end if;
 if tg_op = 'UPDATE' then
  prior := to_jsonb(old); current_row := to_jsonb(new);
  select coalesce(array_agg(k order by k), '{}'::text[]) into fields
  from jsonb_object_keys(current_row) as keys(k)
  where k <> 'updated_at' and prior->k is distinct from current_row->k;
  if cardinality(fields)=0 then return new; end if;
 end if;
 if tg_op = 'DELETE' then
  insert into pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status)
  values(old.id,old.user_id,auth.uid(),tg_op,old.listing_status);
  return old;
 end if;
 insert into pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status,new_status,changed_fields)
 values(new.id,new.user_id,auth.uid(),tg_op,case when tg_op='UPDATE' then old.listing_status end,new.listing_status,fields);
 return new;
end;
$function$;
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
    free_profile_public = true,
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
COMMIT;
