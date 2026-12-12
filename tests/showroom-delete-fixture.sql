CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('qa.uid',true),'')::uuid$$;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002'),('10000000-0000-0000-0000-000000000003'),('10000000-0000-0000-0000-000000000004'),('10000000-0000-0000-0000-000000000005'),('10000000-0000-0000-0000-000000000006');
CREATE TABLE public.admin_roles(user_id uuid PRIMARY KEY REFERENCES auth.users,role text);
INSERT INTO public.admin_roles VALUES ('10000000-0000-0000-0000-000000000001','super_admin'),('10000000-0000-0000-0000-000000000002','admin');
CREATE TABLE public.pelak_dealer_profiles(user_id uuid PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
 business_name text,city text,contact_phone text,public_phone text,bio text,slug text,status text DEFAULT 'pending',
 free_profile_public boolean DEFAULT false,free_avatar_path text,free_cover_path text,updated_at timestamptz DEFAULT now());
CREATE TABLE public.listings(id bigint PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
 listing_status text NOT NULL, title text, image_paths text[]);
CREATE TABLE public.pelak_dealer_inventory(dealer_id uuid NOT NULL REFERENCES public.pelak_dealer_profiles(user_id) ON DELETE CASCADE,
 listing_id bigint REFERENCES public.listings, private_note text);
CREATE TABLE public.pelak_dealer_soft_history(dealer_id uuid NOT NULL,message text);
INSERT INTO public.pelak_dealer_profiles(user_id,business_name,slug,free_avatar_path,free_cover_path) VALUES
 ('10000000-0000-0000-0000-000000000002','delete showroom','showroom-10000000000000000000000000000002',NULL,NULL),
 ('10000000-0000-0000-0000-000000000003','protected avatar','avatar','owner/avatar.jpg',NULL),
 ('10000000-0000-0000-0000-000000000004','linked inventory','inventory',NULL,NULL),
 ('10000000-0000-0000-0000-000000000005','soft history','history',NULL,NULL),
 ('10000000-0000-0000-0000-000000000006','protected cover','cover',NULL,'owner/cover.jpg');
INSERT INTO public.listings VALUES
 (1,'10000000-0000-0000-0000-000000000002','published','item published',ARRAY['public/image.jpg']),
 (2,'10000000-0000-0000-0000-000000000002','draft','item draft',ARRAY['private/image.jpg']),
 (3,'10000000-0000-0000-0000-000000000002','archived','item archived',ARRAY['old/image.jpg']),
 (4,'10000000-0000-0000-0000-000000000002','sold','item sold',ARRAY['sold/image.jpg']),
 (5,'10000000-0000-0000-0000-000000000004','published','another item',ARRAY['other/image.jpg']);
INSERT INTO public.pelak_dealer_inventory VALUES ('10000000-0000-0000-0000-000000000004',5,'keep inventory note');
INSERT INTO public.pelak_dealer_soft_history VALUES ('10000000-0000-0000-0000-000000000005','keep loose note');

CREATE OR REPLACE FUNCTION public.pelak_admin_showroom_delete(p_user_id uuid, p_confirmation text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_row public.pelak_dealer_profiles%ROWTYPE;
  v_fk record;
  v_column text;
  v_table record;
  v_has_links boolean;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_roles a
    WHERE a.user_id = (SELECT auth.uid()) AND a.role = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'Owner access required' USING ERRCODE='42501';
  END IF;

  IF p_user_id IS NULL OR p_confirmation IS DISTINCT FROM 'DELETE:' || p_user_id::text THEN
    RAISE EXCEPTION 'Permanent deletion confirmation required'
      USING ERRCODE='42501';
  END IF;

  SELECT * INTO v_row
  FROM public.pelak_dealer_profiles
  WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Showroom not found' USING ERRCODE='P0002';
  END IF;

  -- Preserve even unlinked image objects; do not orphan public uploaded photos.
  IF v_row.free_avatar_path IS NOT NULL OR v_row.free_cover_path IS NOT NULL THEN
    RAISE EXCEPTION 'Profile has uploaded photos; remove media safely before permanent deletion';
  END IF;

  -- Listings belong to the user, not to this showroom deletion.
  IF EXISTS (SELECT 1 FROM public.listings l WHERE l.user_id = p_user_id) THEN
    RAISE EXCEPTION 'Showroom owner has listings: permanent deletion blocked to protect ads';
  END IF;

  -- Refuse if any declared FK would orphan or cascade linked data.
  FOR v_fk IN
    SELECT c.conrelid, c.conkey, c.confkey
    FROM pg_catalog.pg_constraint c
    WHERE c.contype = 'f'
      AND c.confrelid = 'public.pelak_dealer_profiles'::regclass
  LOOP
    IF cardinality(v_fk.conkey) <> 1 OR cardinality(v_fk.confkey) <> 1 THEN
      RAISE EXCEPTION 'Complex relationship exists; deletion requires manual review';
    END IF;

    SELECT attname INTO v_column
    FROM pg_catalog.pg_attribute
    WHERE attrelid = v_fk.conrelid AND attnum = v_fk.conkey[1];

    EXECUTE format(
      'SELECT EXISTS (SELECT 1 FROM %s WHERE %I = $1)',
      v_fk.conrelid::regclass, v_column
    ) INTO v_has_links USING p_user_id;

    IF v_has_links THEN
      RAISE EXCEPTION 'Showroom has linked records in %; deletion blocked',
        v_fk.conrelid::regclass;
    END IF;
  END LOOP;

  -- Also check known dealer_id references that may lack FKs.
  FOR v_table IN
    SELECT DISTINCT c.table_schema, c.table_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND c.column_name = 'dealer_id'
      AND c.table_name LIKE 'pelak_dealer_%'
  LOOP
    EXECUTE format(
      'SELECT EXISTS (SELECT 1 FROM %I.%I WHERE dealer_id = $1)',
      v_table.table_schema, v_table.table_name
    ) INTO v_has_links USING p_user_id;

    IF v_has_links THEN
      RAISE EXCEPTION 'Showroom has dependent records in %.%; deletion blocked',
        v_table.table_schema, v_table.table_name;
    END IF;
  END LOOP;

  DELETE FROM public.pelak_dealer_profiles WHERE user_id = p_user_id;
  RETURN FOUND;
END;
$function$;
REVOKE ALL ON FUNCTION public.pelak_admin_showroom_delete(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pelak_admin_showroom_delete(uuid,text) TO authenticated,service_role;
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

DO $$ BEGIN
 PERFORM set_config('qa.uid','10000000-0000-0000-0000-000000000001',true);
 BEGIN
  PERFORM public.pelak_admin_showroom_delete('10000000-0000-0000-0000-000000000002','DELETE:10000000-0000-0000-0000-000000000002');
  RAISE EXCEPTION 'baseline accepted delete';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE '%owner has listings%' THEN RAISE; END IF;
 END;
END $$;
