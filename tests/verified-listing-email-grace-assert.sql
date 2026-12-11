-- Assertions on the disposable fixture, after applying the staged SQL.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
INSERT INTO public.listings(id,user_id,seller_phone,seller_contact_consent,seller_whatsapp)
 VALUES('41000000-0000-0000-0000-000000000001',auth.uid(),'+989199999999',true,true);
DO $test$
BEGIN
 IF NOT EXISTS(select 1 from listings where id='41000000-0000-0000-0000-000000000001' and seller_phone IS NULL and not seller_contact_consent and not seller_whatsapp) THEN
  RAISE EXCEPTION 'a mismatched supplied number opted the account phone into disclosure';
 END IF;
END;
$test$;
UPDATE public.listings SET seller_phone='+989121234567',seller_contact_consent=true,seller_whatsapp=true
 WHERE id='41000000-0000-0000-0000-000000000001';
DO $test$
BEGIN
 IF NOT EXISTS(select 1 from listings where id='41000000-0000-0000-0000-000000000001' and seller_phone='+989121234567' and seller_contact_consent and seller_whatsapp) THEN
  RAISE EXCEPTION 'expected verified phone, never input number';
 END IF;
 IF NOT public.pelak_submit_draft_for_review('41000000-0000-0000-0000-000000000001') THEN RAISE EXCEPTION 'verified draft cannot submit'; END IF;
END;
$test$;

SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
INSERT INTO public.listings(id,user_id,seller_phone,seller_contact_consent,seller_whatsapp)
 VALUES('42000000-0000-0000-0000-000000000002',auth.uid(),'+989199999999',true,true);
DO $test$
BEGIN
 IF NOT EXISTS(select 1 from listings where id='42000000-0000-0000-0000-000000000002' and seller_phone IS NULL and not seller_contact_consent and not seller_whatsapp) THEN
  RAISE EXCEPTION 'email-only draft should save without contact or fake consent';
 END IF;
 IF NOT public.pelak_submit_draft_for_review('42000000-0000-0000-0000-000000000002') THEN RAISE EXCEPTION 'email-only draft could not submit'; END IF;
END;
$test$;

SELECT set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',true);
INSERT INTO public.listings(id,user_id,seller_contact_consent)
 VALUES('43000000-0000-0000-0000-000000000003',auth.uid(),true);
DO $test$
BEGIN
 IF EXISTS(select 1 from listings where id='43000000-0000-0000-0000-000000000003' and seller_phone IS NOT NULL) THEN
  RAISE EXCEPTION 'unconfirmed phone column was treated as verified';
 END IF;
 IF EXISTS(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='pelak_operations' and p.proname='verified_listing_phone' and has_function_privilege(current_user,p.oid,'EXECUTE')) THEN
  RAISE EXCEPTION 'arbitrary owner phone helper must not be callable';
 END IF;
END;
$test$;

RESET ROLE;
SET LOCAL ROLE anon;
DO $test$
BEGIN
 IF EXISTS(select 1 from listings where id='41000000-0000-0000-0000-000000000001') THEN
  RAISE EXCEPTION 'private draft exposed';
 END IF;
 IF NOT EXISTS(select 1 from listings where id='40000000-0000-0000-0000-000000000001' and seller_phone='+989111234567') THEN
  RAISE EXCEPTION 'migration rewrote existing record';
 END IF;
END;
$test$;

RESET ROLE;
SELECT set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',true);
UPDATE public.listings SET listing_status='published',seller_phone='+989199999999',seller_contact_consent=true,seller_whatsapp=true WHERE id='42000000-0000-0000-0000-000000000002';
SET LOCAL ROLE anon;
DO $test$
BEGIN
 IF NOT EXISTS(select 1 from listings where id='42000000-0000-0000-0000-000000000002' and listing_status='published' and seller_phone IS NULL and not seller_contact_consent and not seller_whatsapp) THEN
  RAISE EXCEPTION 'email-only listing did not publish without contact';
 END IF;
END;
$test$;
RESET ROLE;
UPDATE public.listings SET listing_status='published',seller_phone='+989199999999'
 WHERE id='41000000-0000-0000-0000-000000000001';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
SELECT public.pelak_update_my_sale_contact('41000000-0000-0000-0000-000000000001',100,false,'IRR','+989188888888',false);
RESET ROLE;
SET LOCAL ROLE anon;
DO $test$
BEGIN
 IF NOT EXISTS(select 1 from listings where id='41000000-0000-0000-0000-000000000001' and seller_phone='+989121234567' and price=100 and not seller_whatsapp) THEN
  RAISE EXCEPTION 'published contact not verified or price RPC allowed a forged phone';
 END IF;
END;
$test$;

RESET ROLE;
UPDATE auth.users SET phone='989131234567',phone_confirmed_at=now() WHERE id='10000000-0000-0000-0000-000000000001';
SET LOCAL ROLE anon;
DO $test$
BEGIN
 IF NOT EXISTS(select 1 from listings where id='41000000-0000-0000-0000-000000000001' and seller_phone IS NULL and not seller_contact_consent and not seller_whatsapp) THEN
  RAISE EXCEPTION 'old public number survived change or replacement was disclosed without consent';
 END IF;
END;
$test$;
ROLLBACK;
