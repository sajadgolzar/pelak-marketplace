\set ON_ERROR_STOP on
-- Isolated synthetic PostgreSQL fixture. Never use on a production database.
CREATE EXTENSION pg_trgm;
CREATE TABLE public.listings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
 title text NOT NULL, make text NOT NULL, model text NOT NULL, trim text,
 year int NOT NULL CHECK(year BETWEEN 1950 AND 2100), mileage_km int CHECK(mileage_km>=0),
 price numeric CHECK(price>=0),currency text NOT NULL DEFAULT 'USD',
 country text NOT NULL,city text,description text,vehicle_status text NOT NULL DEFAULT 'abroad',
 listing_status text NOT NULL DEFAULT 'draft' CHECK(listing_status IN ('draft','published','sold','archived')),
 image_paths text[] NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),price_negotiable boolean NOT NULL DEFAULT false,
 seller_phone text,seller_whatsapp boolean NOT NULL DEFAULT false,seller_contact_consent boolean NOT NULL DEFAULT false,
 published_at timestamptz,expires_at timestamptz,archive_reason text,archived_at timestamptz,purge_after timestamptz,media_purged_at timestamptz,
 engine_cc int,engine_power_hp numeric,body_condition text,technical_condition text,comprehensive_insurance text,third_party_insurance text
);
CREATE INDEX listings_owner_recent_idx ON public.listings (user_id,created_at DESC,id DESC);
CREATE INDEX listings_public_search_idx ON public.listings (listing_status,country,make,model);
CREATE INDEX listings_published_recent_idx ON public.listings (created_at DESC,id DESC) WHERE listing_status='published';
CREATE INDEX listings_scale_admin_status_recent_idx ON public.listings (listing_status,created_at DESC,id DESC);
CREATE INDEX listings_scale_city_trgm_idx ON public.listings USING gin (city gin_trgm_ops) WHERE listing_status='published';
CREATE INDEX listings_scale_country_trgm_idx ON public.listings USING gin (country gin_trgm_ops) WHERE listing_status='published';
CREATE INDEX listings_scale_expiry_idx ON public.listings (expires_at) WHERE listing_status='published';
CREATE INDEX listings_scale_make_trgm_idx ON public.listings USING gin (make gin_trgm_ops) WHERE listing_status='published';
CREATE INDEX listings_scale_mileage_idx ON public.listings (mileage_km,id DESC) WHERE listing_status='published';
CREATE INDEX listings_scale_model_trgm_idx ON public.listings USING gin (model gin_trgm_ops) WHERE listing_status='published';
CREATE INDEX listings_scale_price_asc_idx ON public.listings (currency,price,id DESC) WHERE listing_status='published';
CREATE INDEX listings_scale_price_desc_idx ON public.listings (currency,price DESC NULLS LAST,id DESC) WHERE listing_status='published';
CREATE INDEX listings_scale_published_images_gin_idx ON public.listings USING gin (image_paths) WHERE listing_status='published';
CREATE INDEX listings_scale_similar_owner_idx ON public.listings (user_id,lower(btrim(make)),lower(btrim(model)),year) WHERE listing_status IN ('draft','published');
CREATE INDEX listings_scale_title_trgm_idx ON public.listings USING gin (title gin_trgm_ops) WHERE listing_status='published';
CREATE INDEX listings_scale_trim_trgm_idx ON public.listings USING gin (trim gin_trgm_ops) WHERE listing_status='published';
CREATE INDEX listings_scale_year_idx ON public.listings (year DESC,id DESC) WHERE listing_status='published';
CREATE ROLE pelak_load_guest NOLOGIN;
GRANT USAGE ON SCHEMA public TO pelak_load_guest;
GRANT SELECT ON public.listings TO pelak_load_guest;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
CREATE POLICY guest_published ON public.listings FOR SELECT TO pelak_load_guest USING (listing_status='published');
INSERT INTO public.listings(user_id,title,make,model,trim,year,mileage_km,price,currency,country,city,description,vehicle_status,listing_status,image_paths,created_at,published_at,expires_at)
SELECT md5('owner-'||(g%15000))::uuid,
 (ARRAY['پژو','تویوتا','هیوندای','کیا','مزدا','سایپا','مرسدس','بی‌ام‌و'])[1+g%8]||' '||(ARRAY['۲۰۷','کمری','النترا','سراتو','CX5','شاهین','C200','X3'])[1+g%8]||' '||g,
 (ARRAY['پژو','تویوتا','هیوندای','کیا','مزدا','سایپا','مرسدس','بی‌ام‌و'])[1+g%8],
 (ARRAY['۲۰۷','کمری','النترا','سراتو','CX5','شاهین','C200','X3'])[1+g%8],
 'trim-'||(g%5),2005+g%22,g*17%250000,500000000::numeric+(g*7919::bigint%3500000000),'IRR','Iran',
 (ARRAY['تهران','رشت','مشهد','شیراز','تبریز','اصفهان','کرج'])[1+g%7],repeat('synthetic description ',20),'ready',
 CASE WHEN g<=:seed THEN 'published' WHEN g<=:seed+:seed/10 THEN 'draft' ELSE 'archived' END,
 ARRAY(SELECT 'synthetic/'||g||'/'||p||'.jpg' FROM generate_series(1,10) p),
 now()-((g%2592000)||' seconds')::interval,now()-((g%2592000)||' seconds')::interval,now()+interval '30 days'
FROM generate_series(1,:seed+:seed/5) g;
VACUUM ANALYZE public.listings;
SET ROLE pelak_load_guest;
SELECT count(*) AS visible_published FROM public.listings;
DO $$BEGIN IF EXISTS(SELECT 1 FROM public.listings WHERE listing_status<>'published') THEN RAISE EXCEPTION 'Synthetic guest RLS failure'; END IF; END$$;
RESET ROLE;
