-- Revert the strict listing contact gate only. Keep the independent OTP guard.
-- Use only as part of a coordinated rollback of web/app contact publishing.
BEGIN;
SET LOCAL lock_timeout='2s';
DROP TRIGGER IF EXISTS pelak_revoke_changed_listing_contact ON auth.users;
DROP TRIGGER IF EXISTS pelak_contact_on_publish ON public.listings;
CREATE TRIGGER pelak_contact_on_publish
 BEFORE INSERT OR UPDATE OF listing_status ON public.listings
 FOR EACH ROW EXECUTE FUNCTION public.pelak_require_contact_before_publish();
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

  IF v_listing.seller_phone IS NULL
     OR v_listing.seller_phone
        !~ '^\+[1-9][0-9]{7,14}$'
  THEN
    RAISE EXCEPTION 'Valid seller phone required';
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
 if coalesce(cardinality(item.image_paths),0) not between 1 and 8
 or coalesce(item.seller_phone,'') !~ '^\+[1-9][0-9]{7,14}$'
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

CREATE OR REPLACE FUNCTION public.pelak_update_my_sale_contact(p_listing_id uuid, p_price numeric, p_price_negotiable boolean, p_currency text, p_seller_phone text, p_seller_whatsapp boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE affected_count bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_listing_id IS NULL THEN RAISE EXCEPTION 'Listing required'; END IF;
  IF p_currency IS NULL OR p_currency NOT IN ('IRR','USD','EUR','AED','OMR','GEL') THEN
    RAISE EXCEPTION 'Unsupported currency';
  END IF;
  IF p_seller_phone IS NULL OR p_seller_phone !~ '^\+[1-9][0-9]{7,14}$' THEN
    RAISE EXCEPTION 'A valid seller telephone number is required';
  END IF;
  IF NOT COALESCE(p_price_negotiable,false) AND (p_price IS NULL OR p_price <= 0) THEN
    RAISE EXCEPTION 'Fixed price must be positive';
  END IF;
  IF p_price IS NOT NULL AND p_price > 1000000000000000 THEN
    RAISE EXCEPTION 'Price too large';
  END IF;
  UPDATE public.listings SET
    price=CASE WHEN COALESCE(p_price_negotiable,false) THEN NULL ELSE p_price END,
    price_negotiable=COALESCE(p_price_negotiable,false),
    currency=p_currency,
    seller_phone=p_seller_phone,
    seller_whatsapp=COALESCE(p_seller_whatsapp,false),
    seller_contact_consent=true,
    updated_at=now()
  WHERE id=p_listing_id AND user_id=auth.uid() AND listing_status='published';
  GET DIAGNOSTICS affected_count=ROW_COUNT;
  RETURN affected_count=1;
END; $function$;
CREATE OR REPLACE FUNCTION pelak_operations.validate_listing_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare item record;
begin
  select l.city, l.seller_phone into item from public.listings l
  where l.id = new.listing_id;
  if not found then
    raise exception 'آگهی برای بررسی پیدا نشد.' using errcode = '23503';
  end if;
  if coalesce(item.city, '') !~ '[^[:space:]]' then
    raise exception 'برای ارسال آگهی به بررسی، شهر را وارد کنید.' using errcode = '23514';
  end if;
  if coalesce(item.seller_phone, '') !~ '^[+][1-9][0-9]{7,14}
DROP FUNCTION IF EXISTS pelak_operations.enforce_verified_listing_contact();
DROP FUNCTION IF EXISTS pelak_operations.verified_listing_phone(uuid);
DROP FUNCTION IF EXISTS pelak_operations.normalize_auth_listing_phone(text,timestamptz);
COMMIT;
 then
    raise exception 'برای ارسال آگهی به بررسی، شماره تماس معتبر وارد کنید.' using errcode = '23514';
  end if;
  return new;
end;
$function$;
DROP FUNCTION IF EXISTS pelak_operations.revoke_changed_listing_contact();
DROP FUNCTION IF EXISTS pelak_operations.enforce_verified_listing_contact();
DROP FUNCTION IF EXISTS pelak_operations.verified_listing_phone(uuid);
DROP FUNCTION IF EXISTS pelak_operations.normalize_auth_listing_phone(text,timestamptz);
COMMIT;
