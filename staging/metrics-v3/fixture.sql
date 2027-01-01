CREATE ROLE anon; CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
GRANT USAGE ON SCHEMA auth TO anon,authenticated;
CREATE TABLE public.admin_roles(user_id uuid,role text);
INSERT INTO public.admin_roles VALUES('00000000-0000-0000-0000-000000000001','super_admin');
CREATE TABLE public.listings(id uuid PRIMARY KEY,user_id uuid NOT NULL,title text,city text,listing_status text,created_at timestamptz,expires_at timestamptz,make text,model text);
CREATE TABLE public.pelak_category_listing_drafts(id uuid PRIMARY KEY,owner_id uuid,category text,title text,city text,status text,created_at timestamptz);
CREATE TABLE public.pelak_category_public_listings(id uuid PRIMARY KEY,expires_at timestamptz);
CREATE TABLE public.pelak_storefront_drafts(id uuid PRIMARY KEY,owner_id uuid,category text,name text,city text,status text,created_at timestamptz);
CREATE TABLE public.pelak_public_category_storefronts(id uuid PRIMARY KEY);
CREATE TABLE public.pelak_dealer_profiles(user_id uuid PRIMARY KEY,slug text,business_name text,city text,status text,updated_at timestamptz,free_profile_public boolean);
CREATE TABLE public.pelak_dealer_subscriptions(dealer_id uuid,payment_verified_by uuid,status text,plan text,paid_amount numeric,starts_at timestamptz,ends_at timestamptz);
CREATE TABLE public.pelak_analytics_visits(visitor_key uuid,visit_day date,listing_id uuid);
CREATE INDEX ON public.pelak_analytics_visits(visit_day,listing_id);
CREATE SCHEMA pelak_listing_metrics;
CREATE TABLE pelak_listing_metrics.daily_views(listing_id uuid,viewer_id uuid,day date);
CREATE TABLE pelak_listing_metrics.guest_views(listing_id uuid,visitor_id uuid,day date);
INSERT INTO public.listings VALUES
('00000000-0000-0000-0000-000000001001','00000000-0000-0000-0000-000000000002','vehicle','Rasht','published',now(),NULL,'BMW','X1'),
('00000000-0000-0000-0000-000000001002','00000000-0000-0000-0000-000000000003','private','Tehran','draft',now(),NULL,'BMW','X2'),
('00000000-0000-0000-0000-000000001003','00000000-0000-0000-0000-000000000002','expired','Rasht','published',now(),now()-interval '1 day','BMW','X3');
INSERT INTO public.pelak_category_listing_drafts VALUES
('00000000-0000-0000-0000-000000001001','00000000-0000-0000-0000-000000000002','other','category','Rasht','approved',now()),
('00000000-0000-0000-0000-000000002002','00000000-0000-0000-0000-000000000003','property','private','Tehran','draft',now());
INSERT INTO public.pelak_category_public_listings VALUES('00000000-0000-0000-0000-000000001001',NULL);
INSERT INTO public.pelak_storefront_drafts VALUES('00000000-0000-0000-0000-000000003001','00000000-0000-0000-0000-000000000002','business','Shop','Rasht','approved',now());
INSERT INTO public.pelak_public_category_storefronts VALUES('00000000-0000-0000-0000-000000003001');
INSERT INTO public.pelak_dealer_profiles VALUES('00000000-0000-0000-0000-000000000002','demo','Showroom','Rasht','approved',now(),true);
INSERT INTO public.pelak_analytics_visits VALUES
(gen_random_uuid(),(now() AT TIME ZONE 'Asia/Tehran')::date,NULL),
(gen_random_uuid(),(now() AT TIME ZONE 'Asia/Tehran')::date,'00000000-0000-0000-0000-000000001001');
INSERT INTO pelak_listing_metrics.daily_views VALUES('00000000-0000-0000-0000-000000001001',gen_random_uuid(),(now() AT TIME ZONE 'Asia/Tehran')::date);
