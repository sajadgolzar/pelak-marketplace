-- Additive permission scope: remove only the incidental same-owner ad refusal.
-- No data changes at migration time; each explicit admin RPC action retains all other safeguards.
BEGIN;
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

  -- Same-owner independent listings do not reference the showroom profile.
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
COMMIT;
