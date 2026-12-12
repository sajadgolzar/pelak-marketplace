CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA pelak_operations;
CREATE SCHEMA auth;
CREATE SCHEMA storage;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('qa.uid',true),'')::uuid$$;
CREATE FUNCTION public.pelak_my_admin_role() RETURNS text LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('qa.role',true),'')$$;
CREATE FUNCTION public.pelak_admin_photo_role() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT public.pelak_my_admin_role() IN ('admin','super_admin','editor')$$;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002');
CREATE TABLE storage.objects(bucket_id text,name text,PRIMARY KEY(bucket_id,name));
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
INSERT INTO public.listings(id,user_id,description,seller_phone,image_paths) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','existing','+989100000000',ARRAY['synthetic-retained-staff-path']);
INSERT INTO storage.objects VALUES ('car-images','synthetic-retained-staff-path'),
 ('car-images','10000000-0000-0000-0000-000000000001/preupload/40000000-0000-4000-8000-000000000001.jpg');
