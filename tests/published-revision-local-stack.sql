CREATE SCHEMA pelak_operations;
CREATE TABLE public.admin_roles(user_id uuid PRIMARY KEY REFERENCES auth.users, role text NOT NULL);
CREATE FUNCTION public.pelak_my_admin_role() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$SELECT role FROM public.admin_roles WHERE user_id=auth.uid()$$;
CREATE FUNCTION public.pelak_admin_photo_role() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$SELECT coalesce(public.pelak_my_admin_role() IN ('admin','super_admin','moderator','editor','owner'),false)$$;
CREATE TABLE public.listings (
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users,description text,title text NOT NULL DEFAULT 'Car',
 make text NOT NULL DEFAULT 'Make',model text NOT NULL DEFAULT 'Model',trim text,year int NOT NULL DEFAULT 2025 CHECK(year BETWEEN 1950 AND 2100),mileage_km int,
 price numeric DEFAULT 100,currency text DEFAULT 'IRR',country text DEFAULT 'Iran',city text,vehicle_status text DEFAULT 'ready',
 price_negotiable bool DEFAULT false,engine_cc int CHECK(engine_cc BETWEEN 1 AND 20000),engine_power_hp numeric CHECK(engine_power_hp BETWEEN 1 AND 3000),body_condition text,technical_condition text,
 comprehensive_insurance text,third_party_insurance text,
 seller_phone text,listing_status text NOT NULL DEFAULT 'published',published_at timestamptz DEFAULT now(),expires_at timestamptz,updated_at timestamptz DEFAULT now(),image_paths text[] NOT NULL
);
CREATE TABLE public.pelak_photo_reviews(listing_id uuid PRIMARY KEY, reviewed_paths text[], reviewed_by uuid, reviewed_at timestamptz);
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_published ON public.listings FOR SELECT USING (listing_status='published');
GRANT SELECT ON public.listings TO anon,authenticated;

CREATE POLICY owner_listing_read ON public.listings FOR SELECT TO authenticated USING(user_id=auth.uid());
INSERT INTO storage.buckets(id,name,public) VALUES ('car-images','car-images',false);
CREATE POLICY synthetic_car_image_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK (bucket_id='car-images' AND (storage.foldername(name))[1]=auth.uid()::text);
CREATE POLICY synthetic_car_image_owner_read ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='car-images' AND ((storage.foldername(name))[1]=auth.uid()::text OR
      EXISTS(SELECT 1 FROM public.listings l WHERE l.user_id=auth.uid() AND l.image_paths @> ARRAY[name])));
CREATE POLICY synthetic_car_image_staff_read ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='car-images' AND public.pelak_my_admin_role() IN ('admin','super_admin','editor'));
CREATE POLICY synthetic_car_image_published_read ON storage.objects FOR SELECT TO anon,authenticated
 USING(bucket_id='car-images' AND EXISTS(SELECT 1 FROM public.listings l WHERE l.listing_status='published' AND l.image_paths @> ARRAY[name]));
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
$function$;

CREATE TRIGGER synthetic_photo_guard BEFORE INSERT OR UPDATE OF image_paths,user_id ON public.listings
 FOR EACH ROW EXECUTE FUNCTION pelak_operations.guard_listing_image_paths();
