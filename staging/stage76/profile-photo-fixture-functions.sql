CREATE OR REPLACE FUNCTION public.pelak_free_showroom_media_save(p_avatar_path text DEFAULT NULL::text, p_cover_path text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_result public.pelak_dealer_profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Login required';
  END IF;

  IF p_avatar_path IS NOT NULL AND (
    NOT starts_with(p_avatar_path, v_uid::text || '/avatar-')
    OR right(p_avatar_path, 4) <> '.jpg'
    OR NOT EXISTS (
      SELECT 1 FROM storage.objects o
      WHERE o.bucket_id = 'pelak-showrooms'
        AND o.name = p_avatar_path
    )
  ) THEN
    RAISE EXCEPTION 'Invalid profile image';
  END IF;

  IF p_cover_path IS NOT NULL AND (
    NOT starts_with(p_cover_path, v_uid::text || '/cover-')
    OR right(p_cover_path, 4) <> '.jpg'
    OR NOT EXISTS (
      SELECT 1 FROM storage.objects o
      WHERE o.bucket_id = 'pelak-showrooms'
        AND o.name = p_cover_path
    )
  ) THEN
    RAISE EXCEPTION 'Invalid cover image';
  END IF;

  UPDATE public.pelak_dealer_profiles
  SET free_avatar_path = COALESCE(p_avatar_path, free_avatar_path),
      free_cover_path = COALESCE(p_cover_path, free_cover_path),
      updated_at = now()
  WHERE user_id = v_uid
    AND free_profile_public = true
    AND status <> 'rejected'
  RETURNING * INTO v_result;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complete your free showroom profile first';
  END IF;

  RETURN jsonb_build_object(
    'free_avatar_path', v_result.free_avatar_path,
    'free_cover_path', v_result.free_cover_path
  );
END;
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
