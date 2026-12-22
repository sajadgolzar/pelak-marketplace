-- STAGING ONLY: business registration for agency, motor and parts. Motor/parts public projection has an explicit reviewer and phone-consent gate; property remains private.
BEGIN;

CREATE TABLE pelak_category_private.trade_catalog(
 trade_key text PRIMARY KEY, group_key text NOT NULL, manual_verification_required boolean NOT NULL);
REVOKE ALL ON pelak_category_private.trade_catalog FROM PUBLIC,anon,authenticated;
INSERT INTO pelak_category_private.trade_catalog VALUES
 ('grocery','retail',false),
 ('clothes','retail',false),
 ('homegoods','retail',false),
 ('furniture','retail',false),
 ('jewelry','retail',true),
 ('electronics','retail',false),
 ('stationery','retail',false),
 ('flowers','retail',false),
 ('wholesale','retail',false),
 ('onlineshop','retail',false),
 ('restaurant','food',false),
 ('cafe','food',false),
 ('bakery','food',false),
 ('localfood','food',false),
 ('butcher','food',false),
 ('fruit','food',false),
 ('contractor','building',false),
 ('decor','building',false),
 ('plumber','building',false),
 ('electrician','building',false),
 ('hvac','building',false),
 ('locksmith','building',false),
 ('carpenter','building',false),
 ('cleaning','building',false),
 ('appliance','building',false),
 ('gardening','building',false),
 ('autocare','vehicle',false),
 ('inspection','vehicle',false),
 ('carwash','vehicle',false),
 ('tire','vehicle',false),
 ('logistics','vehicle',false),
 ('courier','vehicle',false),
 ('parking','vehicle',false),
 ('rental','vehicle',true),
 ('salon','personal',false),
 ('tailor','personal',false),
 ('laundry','personal',false),
 ('petcare','personal',false),
 ('personalcare','personal',true),
 ('homecare','personal',true),
 ('language','training',false),
 ('tutoring','training',false),
 ('skills','training',false),
 ('driving','training',true),
 ('kids','training',true),
 ('music','training',false),
 ('art','training',false),
 ('web','digital',false),
 ('it','digital',false),
 ('graphic','digital',false),
 ('photography','digital',false),
 ('print','digital',false),
 ('content','digital',false),
 ('clinic','wellbeing',true),
 ('dental','wellbeing',true),
 ('pharmacy','wellbeing',true),
 ('rehab','wellbeing',true),
 ('therapy','wellbeing',true),
 ('vet','wellbeing',true),
 ('gym','wellbeing',true),
 ('legal','professional',true),
 ('accounting','professional',false),
 ('insurance','professional',true),
 ('finance','professional',true),
 ('translation','professional',false),
 ('consulting','professional',false),
 ('engineering','professional',false),
 ('agency','tourism',true),
 ('guide','tourism',true),
 ('event','tourism',false),
 ('venue','tourism',true),
 ('recreation','tourism',false),
 ('metal','industry',false),
 ('machinery','industry',false),
 ('manufacturing','industry',false),
 ('textile','industry',false),
 ('wood','industry',false),
 ('agriculture','agri',false),
 ('greenhouse','agri',false),
 ('livestock','agri',true),
 ('fishery','agri',true),
 ('agritools','agri',false),
 ('realestate','estate',true),
 ('propertymanage','estate',false),
 ('survey','estate',true),
 ('cooperative','community',true),
 ('repair-other','community',false),
 ('other','community',true);

CREATE TABLE public.pelak_storefront_drafts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 category text NOT NULL CHECK(category IN('property','stay','motor','parts','business')),
 trade_key text REFERENCES pelak_category_private.trade_catalog(trade_key),
 CHECK((category='business' AND trade_key IS NOT NULL) OR (category<>'business' AND trade_key IS NULL)),
 UNIQUE(owner_id,category),
 name text NOT NULL CHECK(char_length(btrim(name)) BETWEEN 2 AND 100),
 city text NOT NULL CHECK(char_length(btrim(city)) BETWEEN 2 AND 80),
 neighborhood text NOT NULL DEFAULT '' CHECK(char_length(neighborhood)<=100),
 description text NOT NULL DEFAULT '' CHECK(char_length(description)<=700),
 share_verified_phone boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','pending','returned','approved')),
 created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.pelak_storefront_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pelak_storefront_drafts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.pelak_storefront_drafts TO authenticated;
GRANT INSERT(category,trade_key,name,city,neighborhood,description,share_verified_phone),UPDATE(trade_key,name,city,neighborhood,description,share_verified_phone)
 ON public.pelak_storefront_drafts TO authenticated;
CREATE POLICY pelak_storefront_draft_read ON public.pelak_storefront_drafts FOR SELECT TO authenticated
 USING(owner_id=(SELECT auth.uid()) OR (SELECT public.pelak_my_admin_role()::text)='super_admin');
CREATE POLICY pelak_storefront_draft_create ON public.pelak_storefront_drafts FOR INSERT TO authenticated
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status='draft');
CREATE POLICY pelak_storefront_draft_change ON public.pelak_storefront_drafts FOR UPDATE TO authenticated
 USING(owner_id=(SELECT auth.uid()) AND status IN('draft','returned'))
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status IN('draft','returned'));
CREATE INDEX pelak_storefront_pending ON public.pelak_storefront_drafts(category,created_at,id) WHERE status='pending';
CREATE FUNCTION pelak_category_private.storefront_review(p_id uuid,p_return boolean) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  IF p_return IS TRUE THEN
   IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
   UPDATE public.pelak_storefront_drafts SET status='returned' WHERE id=p_id AND status='pending';
  ELSE
   UPDATE public.pelak_storefront_drafts SET status='pending'
    WHERE id=p_id AND owner_id=auth.uid() AND status IN('draft','returned');
  END IF;
  IF NOT FOUND THEN RAISE exception 'Storefront is unavailable' USING errcode='22023'; END IF;
 END $$;
CREATE FUNCTION public.pelak_storefront_review(p_id uuid,p_return boolean DEFAULT false) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.storefront_review(p_id,p_return) $$;
CREATE FUNCTION public.pelak_storefront_review_count() RETURNS TABLE(category text,pending_count bigint)
 LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
 BEGIN
  IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
  RETURN QUERY SELECT k.name,count(d.id) FROM (VALUES ('property'::text),('stay'),('motor'),('parts'),('business')) k(name) LEFT JOIN public.pelak_storefront_drafts d ON d.category=k.name AND d.status='pending' GROUP BY k.name;
 END $$;
REVOKE ALL ON FUNCTION pelak_category_private.storefront_review(uuid,boolean),public.pelak_storefront_review(uuid,boolean),
 public.pelak_storefront_review_count() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.storefront_review(uuid,boolean),public.pelak_storefront_review(uuid,boolean),
 public.pelak_storefront_review_count() TO authenticated;

CREATE TABLE public.pelak_public_category_storefronts(
 id uuid PRIMARY KEY REFERENCES public.pelak_storefront_drafts(id) ON DELETE CASCADE,
 category text NOT NULL CHECK(category IN('motor','parts','business')),
 trade_key text REFERENCES pelak_category_private.trade_catalog(trade_key),
 CHECK((category='business' AND trade_key IS NOT NULL) OR (category<>'business' AND trade_key IS NULL)),
 name text NOT NULL,city text NOT NULL,neighborhood text NOT NULL,description text NOT NULL,
 contact_phone text NOT NULL CHECK(contact_phone ~ '^\+98[0-9]{10}$'),
 published_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.pelak_public_category_storefronts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pelak_public_category_storefronts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.pelak_public_category_storefronts TO anon,authenticated;
CREATE POLICY pelak_public_category_storefront_read ON public.pelak_public_category_storefronts
 FOR SELECT TO anon,authenticated USING(true);
CREATE INDEX pelak_public_category_storefront_list ON public.pelak_public_category_storefronts(category,city,id);
CREATE INDEX pelak_public_business_trade_list ON public.pelak_public_category_storefronts(trade_key,city,name,id) WHERE category='business';

CREATE FUNCTION pelak_category_private.storefront_publish(p_id uuid,p_publish boolean) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE s public.pelak_storefront_drafts; seller_phone text;
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  IF p_publish IS TRUE THEN
   IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
   SELECT * INTO s FROM public.pelak_storefront_drafts WHERE id=p_id AND status='pending' FOR UPDATE;
   IF NOT FOUND OR s.category NOT IN('motor','parts','business') THEN RAISE exception 'Storefront category unavailable' USING errcode='22023'; END IF;
   IF s.category='business' AND NOT EXISTS(SELECT 1 FROM pelak_category_private.trade_catalog t WHERE t.trade_key=s.trade_key AND NOT t.manual_verification_required) THEN RAISE exception 'This trade needs separate verification' USING errcode='22023'; END IF;
   IF s.share_verified_phone THEN SELECT '+'||ltrim(phone,'+') INTO seller_phone
    FROM auth.users WHERE id=s.owner_id AND phone_confirmed_at IS NOT NULL; END IF;
   IF seller_phone IS NULL OR seller_phone !~ '^\+98[0-9]{10}$' THEN RAISE exception 'Verified consented phone required' USING errcode='22023'; END IF;
   INSERT INTO public.pelak_public_category_storefronts(id,category,trade_key,name,city,neighborhood,description,contact_phone)
    VALUES(s.id,s.category,s.trade_key,s.name,s.city,s.neighborhood,s.description,seller_phone);
   UPDATE public.pelak_storefront_drafts SET status='approved' WHERE id=p_id;
  ELSE
   PERFORM 1 FROM public.pelak_storefront_drafts WHERE id=p_id AND status='approved'
    AND (owner_id=auth.uid() OR public.pelak_my_admin_role()::text='super_admin') FOR UPDATE;
   IF NOT FOUND THEN RAISE exception 'Storefront is unavailable' USING errcode='22023'; END IF;
   DELETE FROM public.pelak_public_category_storefronts WHERE id=p_id;
   UPDATE public.pelak_storefront_drafts SET status='returned' WHERE id=p_id;
  END IF;
 END $$;
CREATE FUNCTION public.pelak_storefront_publish(p_id uuid,p_publish boolean) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.storefront_publish(p_id,p_publish) $$;
REVOKE ALL ON FUNCTION pelak_category_private.storefront_publish(uuid,boolean),public.pelak_storefront_publish(uuid,boolean)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.storefront_publish(uuid,boolean),public.pelak_storefront_publish(uuid,boolean) TO authenticated;
COMMIT;
