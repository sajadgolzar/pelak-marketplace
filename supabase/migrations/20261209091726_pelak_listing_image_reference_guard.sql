CREATE OR REPLACE FUNCTION pelak_operations.guard_listing_image_paths()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE photo text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS NOT DISTINCT FROM OLD.user_id
       AND NEW.image_paths IS NOT DISTINCT FROM OLD.image_paths THEN
      RETURN NEW;
    END IF;
  END IF;
  FOREACH photo IN ARRAY COALESCE(NEW.image_paths, ARRAY[]::text[]) LOOP
    IF photo IS NULL OR pg_catalog.btrim(photo) = '' THEN
      RAISE EXCEPTION 'Invalid listing photo reference' USING ERRCODE='42501';
    END IF;
    IF pg_catalog.split_part(photo,'/',1) = NEW.user_id::text THEN
      CONTINUE;
    END IF;
    -- Retain already linked staff-corrected photos on the same listing.
    IF TG_OP = 'UPDATE' THEN
      IF NEW.user_id IS NOT DISTINCT FROM OLD.user_id
        AND photo = ANY(COALESCE(OLD.image_paths,ARRAY[]::text[])) THEN
        CONTINUE;
      END IF;
    END IF;
    -- The existing staff review RPC uploads a correction in the
    -- acting staff member's folder for this specific listing.
    IF auth.uid() IS NOT NULL
       AND pg_catalog.split_part(photo,'/',1) = auth.uid()::text
       AND pg_catalog.split_part(photo,'/',2) = NEW.id::text
       AND public.pelak_admin_photo_role() THEN
      CONTINUE;
    END IF;
    RAISE EXCEPTION 'Photo reference belongs to a different account' USING ERRCODE='42501';
  END LOOP;
  RETURN NEW;
END;
$function$
;
REVOKE ALL ON FUNCTION pelak_operations.guard_listing_image_paths() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER pelak_guard_listing_image_paths
BEFORE INSERT OR UPDATE OF image_paths, user_id ON public.listings
FOR EACH ROW EXECUTE FUNCTION pelak_operations.guard_listing_image_paths();
CREATE POLICY "Pelak owners read linked reviewed car images"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'car-images' AND EXISTS (
    SELECT 1 FROM public.listings l
    WHERE l.user_id = (SELECT auth.uid())
      AND l.image_paths @> ARRAY[objects.name]
  )
);
