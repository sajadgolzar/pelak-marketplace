-- Temporary launch mode: allow email-only review/publication with no contact.
-- Only a verified account phone selected by explicit submission may become public.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE OR REPLACE FUNCTION pelak_operations.normalize_auth_listing_phone(p_phone text, p_confirmed_at timestamptz)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $sql$
 SELECT CASE WHEN p_confirmed_at IS NOT NULL AND p_phone ~ '^[+]?[1-9][0-9]{7,14}$'
             THEN '+' || pg_catalog.ltrim(p_phone, '+') ELSE NULL END;
$sql$;
CREATE OR REPLACE FUNCTION pelak_operations.verified_listing_phone(p_owner uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $sql$
 SELECT pelak_operations.normalize_auth_listing_phone(u.phone,u.phone_confirmed_at)
 FROM auth.users AS u WHERE u.id = p_owner;
$sql$;
CREATE OR REPLACE FUNCTION pelak_operations.enforce_verified_listing_contact()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $sql$
DECLARE
 v_phone text;
BEGIN
 IF TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
  NEW.seller_phone := NULL;
  NEW.seller_contact_consent := false;
  NEW.seller_whatsapp := false;
  IF NEW.listing_status='published' THEN
   RAISE EXCEPTION 'Cannot change the owner of a published listing' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
 END IF;
 IF NEW.listing_status='published' THEN
  IF TG_OP='INSERT' THEN
   RAISE EXCEPTION 'Create an owned draft and confirm contact before publication' USING ERRCODE='23514';
  END IF;
  IF OLD.listing_status IS DISTINCT FROM 'published' THEN
   v_phone := pelak_operations.verified_listing_phone(NEW.user_id);
   -- Respect the consent and number recorded by the owner at draft save: a
   -- staff moderation update cannot opt in or publish a newly changed number.
   IF v_phone IS NULL OR OLD.seller_phone IS DISTINCT FROM v_phone
      OR OLD.seller_contact_consent IS DISTINCT FROM true
      OR NEW.seller_contact_consent IS DISTINCT FROM true THEN
    NEW.seller_phone := NULL;
    NEW.seller_contact_consent := false;
    NEW.seller_whatsapp := false;
   ELSE
    NEW.seller_phone := v_phone;
    NEW.seller_whatsapp := OLD.seller_whatsapp IS TRUE AND NEW.seller_whatsapp IS TRUE;
   END IF;
   RETURN NEW;
  END IF;
  IF NEW.seller_phone IS NOT DISTINCT FROM OLD.seller_phone AND
     NEW.seller_contact_consent IS NOT DISTINCT FROM OLD.seller_contact_consent AND
     NEW.seller_whatsapp IS NOT DISTINCT FROM OLD.seller_whatsapp THEN
   RETURN NEW; -- preserve unchanged pre-existing published records
  END IF;
  IF NEW.seller_contact_consent IS DISTINCT FROM true THEN
   NEW.seller_phone := NULL;
   NEW.seller_contact_consent := false;
   NEW.seller_whatsapp := false;
   RETURN NEW;
  END IF;
  v_phone := pelak_operations.verified_listing_phone(NEW.user_id);
  IF v_phone IS NULL OR OLD.seller_phone IS DISTINCT FROM v_phone
     OR OLD.seller_contact_consent IS DISTINCT FROM true THEN
   RAISE EXCEPTION 'تغییر شمارهٔ آگهی منتشرشده نیازمند تأیید دوباره است.' USING ERRCODE='23514';
  END IF;
  NEW.seller_phone := v_phone;
  RETURN NEW;
 END IF;
 IF NEW.listing_status='draft' THEN
  -- Carry prior consent/contact through staff metadata writes, but never trust
  -- a contact value supplied by any client. Only the real owner may opt in.
  IF TG_OP='UPDATE' AND NEW.seller_contact_consent IS NOT DISTINCT FROM OLD.seller_contact_consent
      AND NEW.seller_phone IS NOT DISTINCT FROM OLD.seller_phone
      AND NEW.seller_whatsapp IS NOT DISTINCT FROM OLD.seller_whatsapp
      AND auth.uid() IS DISTINCT FROM NEW.user_id THEN
   RETURN NEW;
  END IF;
  IF NEW.seller_contact_consent IS TRUE AND auth.uid()=NEW.user_id THEN
   v_phone := pelak_operations.verified_listing_phone(NEW.user_id);
  END IF;
  -- Client value is an assertion of the exact verified number shown at consent.
  IF NEW.seller_phone IS DISTINCT FROM v_phone THEN v_phone := NULL; END IF;
  NEW.seller_phone := v_phone;
  NEW.seller_contact_consent := (v_phone IS NOT NULL);
  NEW.seller_whatsapp := v_phone IS NOT NULL AND NEW.seller_whatsapp IS TRUE;
 END IF;
 RETURN NEW;
END;
$sql$;

-- No provider metadata or client contact input is trusted. Existing RLS is unchanged.
DROP TRIGGER IF EXISTS pelak_contact_on_publish ON public.listings;
CREATE TRIGGER pelak_contact_on_publish
 BEFORE INSERT OR UPDATE OF listing_status,user_id,seller_phone,seller_contact_consent,seller_whatsapp
 ON public.listings FOR EACH ROW EXECUTE FUNCTION pelak_operations.enforce_verified_listing_contact();

-- If a formerly verified number is removed or changed, revoke that published
-- contact rather than silently exposing the replacement without fresh consent.
CREATE OR REPLACE FUNCTION pelak_operations.revoke_changed_listing_contact()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $sql$
DECLARE
 v_old text := pelak_operations.normalize_auth_listing_phone(OLD.phone,OLD.phone_confirmed_at);
 v_new text := pelak_operations.normalize_auth_listing_phone(NEW.phone,NEW.phone_confirmed_at);
BEGIN
 IF v_old IS NOT NULL AND v_old IS DISTINCT FROM v_new THEN
  UPDATE public.listings
  SET seller_phone=NULL,seller_contact_consent=false,seller_whatsapp=false
  WHERE user_id=NEW.id AND seller_phone=v_old AND listing_status IN ('draft','published');
 END IF;
 RETURN NEW;
END;
$sql$;
DROP TRIGGER IF EXISTS pelak_revoke_changed_listing_contact ON auth.users;
CREATE TRIGGER pelak_revoke_changed_listing_contact
 AFTER UPDATE OF phone,phone_confirmed_at ON auth.users
 FOR EACH ROW EXECUTE FUNCTION pelak_operations.revoke_changed_listing_contact();

REVOKE ALL ON FUNCTION pelak_operations.normalize_auth_listing_phone(text,timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION pelak_operations.verified_listing_phone(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION pelak_operations.enforce_verified_listing_contact() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION pelak_operations.revoke_changed_listing_contact() FROM PUBLIC, anon, authenticated;

-- Keep RPC signature for installed clients. The client phone is ignored,
-- and editing a sale/price can never manufacture consent or change the number.
CREATE OR REPLACE FUNCTION public.pelak_update_my_sale_contact(p_listing_id uuid, p_price numeric, p_price_negotiable boolean, p_currency text, p_seller_phone text, p_seller_whatsapp boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $sql$
DECLARE affected_count bigint;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 IF p_listing_id IS NULL THEN RAISE EXCEPTION 'Listing required'; END IF;
 IF p_currency IS NULL OR p_currency NOT IN ('IRR','USD','EUR','AED','OMR','GEL') THEN RAISE EXCEPTION 'Unsupported currency'; END IF;
 IF NOT COALESCE(p_price_negotiable,false) AND (p_price IS NULL OR p_price <= 0) THEN RAISE EXCEPTION 'Fixed price must be positive'; END IF;
 IF p_price IS NOT NULL AND p_price > 1000000000000000 THEN RAISE EXCEPTION 'Price too large'; END IF;
 UPDATE public.listings SET
  price=CASE WHEN COALESCE(p_price_negotiable,false) THEN NULL ELSE p_price END,
  price_negotiable=COALESCE(p_price_negotiable,false),
  currency=p_currency, updated_at=now()
 WHERE id=p_listing_id AND user_id=auth.uid() AND listing_status='published';
 GET DIAGNOSTICS affected_count=ROW_COUNT;
 IF affected_count=1 THEN
  UPDATE public.listings SET seller_whatsapp=COALESCE(p_seller_whatsapp,false)
  WHERE id=p_listing_id AND user_id=auth.uid() AND listing_status='published'
    AND seller_contact_consent IS TRUE AND seller_phone=pelak_operations.verified_listing_phone(auth.uid())
    AND seller_whatsapp IS DISTINCT FROM COALESCE(p_seller_whatsapp,false);
 END IF;
 RETURN affected_count=1;
END;
$sql$;

CREATE OR REPLACE FUNCTION public.pelak_submit_draft_for_review(p_listing_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare item public.listings%rowtype;
begin
 if auth.uid() is null then raise exception 'Login required'; end if;
 select * into item from public.listings where id=p_listing_id and user_id=auth.uid() for update;
 if not found or item.listing_status<>'draft' then raise exception 'Owned draft required'; end if;
 IF (item.seller_phone IS NOT NULL OR item.seller_contact_consent IS TRUE OR item.seller_whatsapp IS TRUE)
    AND (item.seller_phone IS NULL OR item.seller_contact_consent IS DISTINCT FROM true
      OR item.seller_phone IS DISTINCT FROM pelak_operations.verified_listing_phone(item.user_id)) THEN
  UPDATE public.listings SET seller_phone=NULL,seller_contact_consent=false,seller_whatsapp=false
   WHERE id=item.id AND user_id=auth.uid();
 END IF;
 if coalesce(cardinality(item.image_paths),0) not between 1 and 8
 or length(btrim(coalesce(item.title,'')))=0
 or length(btrim(coalesce(item.make,'')))=0
 or length(btrim(coalesce(item.model,'')))=0 then raise exception 'Complete listing and photos first'; end if;
 insert into public.pelak_listing_submissions(listing_id,user_id) values(item.id,auth.uid())
 on conflict(listing_id) do nothing;
 insert into public.pelak_push_events(recipient_id,kind,source_id)
 select a.user_id,'new_draft',item.id from public.admin_roles a where a.role='super_admin' and a.user_id<>auth.uid()
 on conflict(recipient_id,kind,source_id) do nothing;
 return true;
end $function$;

CREATE OR REPLACE FUNCTION public.pelak_resubmit_rejected_listing(p_listing_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_listing public.listings%ROWTYPE;
  v_rejection public.pelak_listing_rejections%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  SELECT *
  INTO v_listing
  FROM public.listings
  WHERE id = p_listing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  IF v_listing.user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  IF v_listing.listing_status <> 'draft' THEN
    RAISE EXCEPTION 'Listing must be a draft';
  END IF;

  SELECT *
  INTO v_rejection
  FROM public.pelak_listing_rejections
  WHERE listing_id = p_listing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No rejection found';
  END IF;

  IF v_rejection.owner_id <> v_listing.user_id
     OR v_rejection.review_state <> 'needs_revision'
  THEN
    RAISE EXCEPTION 'Resubmission not allowed';
  END IF;

  IF v_rejection.delete_after IS NULL
     OR now() >= v_rejection.delete_after
  THEN
    RAISE EXCEPTION 'Revision deadline expired';
  END IF;

  IF v_listing.updated_at <= v_rejection.rejected_at
  THEN
    RAISE EXCEPTION 'Save your corrections first';
  END IF;

  IF coalesce(array_length(v_listing.image_paths, 1), 0) = 0
  THEN
    RAISE EXCEPTION 'At least one photo is required';
  END IF;

 IF (v_listing.seller_phone IS NOT NULL OR v_listing.seller_contact_consent IS TRUE OR v_listing.seller_whatsapp IS TRUE)
    AND (v_listing.seller_phone IS NULL OR v_listing.seller_contact_consent IS DISTINCT FROM true
      OR v_listing.seller_phone IS DISTINCT FROM pelak_operations.verified_listing_phone(v_listing.user_id)) THEN
  UPDATE public.listings SET seller_phone=NULL,seller_contact_consent=false,seller_whatsapp=false
   WHERE id=v_listing.id AND user_id=auth.uid();
 END IF;

  UPDATE public.pelak_listing_rejections
  SET
    review_state = 'resubmitted',
    delete_after = NULL,
    resubmitted_at = now(),
    updated_at = now()
  WHERE listing_id = p_listing_id;

  RETURN jsonb_build_object(
    'success', true,
    'listing_id', p_listing_id,
    'review_state', 'resubmitted'
  );
END;
$function$;

-- Keep city validation and reject all nonempty legacy/unverified contact assertions.
CREATE OR REPLACE FUNCTION pelak_operations.validate_listing_submission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE item record;
BEGIN
 SELECT l.city, l.seller_phone, l.seller_contact_consent, l.user_id INTO item
 FROM public.listings l WHERE l.id=new.listing_id;
 IF NOT FOUND OR item.user_id IS DISTINCT FROM NEW.user_id THEN
  RAISE EXCEPTION 'آگهی برای بررسی پیدا نشد.' USING ERRCODE='23503';
 END IF;
 IF coalesce(item.city,'') !~ '[^[:space:]]' THEN
  RAISE EXCEPTION 'برای ارسال آگهی به بررسی، شهر را وارد کنید.' USING ERRCODE='23514';
 END IF;
 IF item.seller_phone IS NOT NULL AND (
   item.seller_contact_consent IS DISTINCT FROM true
   OR item.seller_phone IS DISTINCT FROM pelak_operations.verified_listing_phone(item.user_id)
 ) THEN
  RAISE EXCEPTION 'فقط شمارهٔ تأییدشدهٔ حساب می‌تواند در آگهی نمایش داده شود.' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$function$;

COMMIT;
