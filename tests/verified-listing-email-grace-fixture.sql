-- Disposable PostgreSQL fixture only; never run against an application database.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE SCHEMA pelak_operations;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $sql$
 SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
$sql$;
CREATE TABLE auth.users (id uuid PRIMARY KEY,phone text,phone_confirmed_at timestamptz);
CREATE TABLE public.listings (
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),listing_status text NOT NULL DEFAULT 'draft',
 title text DEFAULT 'Fixture',make text DEFAULT 'Fixture',model text DEFAULT 'Fixture',
 image_paths text[] DEFAULT ARRAY['fixture.jpg'],price numeric DEFAULT 10,price_negotiable boolean DEFAULT false,
 currency text DEFAULT 'IRR',seller_phone text,seller_contact_consent boolean DEFAULT false NOT NULL,
 seller_whatsapp boolean DEFAULT false NOT NULL,updated_at timestamptz DEFAULT now(),
 CONSTRAINT contact_consent CHECK (seller_phone IS NULL OR (seller_contact_consent AND seller_phone ~ '^[+][1-9][0-9]{7,14}$'))
);
CREATE TABLE public.pelak_listing_submissions(listing_id uuid PRIMARY KEY,user_id uuid);
CREATE TABLE public.admin_roles(user_id uuid,role text);
CREATE TABLE public.pelak_push_events(recipient_id uuid,kind text,source_id uuid,UNIQUE(recipient_id,kind,source_id));
CREATE TABLE public.pelak_listing_rejections(listing_id uuid PRIMARY KEY,owner_id uuid,review_state text,delete_after timestamptz,rejected_at timestamptz,resubmitted_at timestamptz,updated_at timestamptz);
GRANT SELECT ON public.listings TO anon;
GRANT SELECT, INSERT, UPDATE ON public.listings TO authenticated;
GRANT USAGE ON SCHEMA auth TO authenticated;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_read ON public.listings FOR SELECT USING (listing_status='published');
CREATE POLICY owner_read ON public.listings FOR SELECT TO authenticated USING (auth.uid()=user_id);
CREATE POLICY owner_draft_create ON public.listings FOR INSERT TO authenticated WITH CHECK (auth.uid()=user_id AND listing_status='draft');
CREATE POLICY owner_draft_update ON public.listings FOR UPDATE TO authenticated USING (auth.uid()=user_id AND listing_status='draft')
 WITH CHECK (auth.uid()=user_id AND listing_status='draft');

INSERT INTO auth.users VALUES
 ('10000000-0000-0000-0000-000000000001','989121234567',now()),
 ('20000000-0000-0000-0000-000000000002',NULL,NULL),
 ('30000000-0000-0000-0000-000000000003','+989101234567',NULL);
-- Existing records are not bulk rewritten by the migration.
INSERT INTO public.listings(id,user_id,listing_status,seller_phone,seller_contact_consent) VALUES
 ('40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','published','+989111234567',true);

ALTER TABLE public.listings ADD COLUMN city text DEFAULT 'تهران';
CREATE FUNCTION pelak_operations.validate_listing_submission() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER pelak_operations_validate_listing_submission BEFORE INSERT ON public.pelak_listing_submissions FOR EACH ROW EXECUTE FUNCTION pelak_operations.validate_listing_submission();
