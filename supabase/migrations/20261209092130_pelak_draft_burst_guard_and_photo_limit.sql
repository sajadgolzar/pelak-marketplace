ALTER TABLE public.listings ADD CONSTRAINT pelak_listings_max_eight_photos
CHECK (COALESCE(cardinality(image_paths),0)<=8);
CREATE TABLE pelak_operations.draft_rate_windows (
 account_id uuid NOT NULL,
 window_kind text NOT NULL CHECK (window_kind IN ('minute','hour')),
 window_start timestamptz NOT NULL,
 hits integer NOT NULL CHECK (hits>0),
 PRIMARY KEY (account_id,window_kind,window_start)
);
ALTER TABLE pelak_operations.draft_rate_windows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE pelak_operations.draft_rate_windows FROM PUBLIC, anon, authenticated, service_role;
CREATE INDEX draft_rate_windows_expiry_idx ON pelak_operations.draft_rate_windows(window_start);
CREATE OR REPLACE FUNCTION pelak_operations.consume_draft_budget(p_account uuid, p_now timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE kind text; cutoff timestamptz; max_hits integer; accepted integer;
BEGIN
  IF p_account IS NULL OR p_now IS NULL THEN
    RAISE EXCEPTION 'Invalid draft rate key' USING ERRCODE='22023';
  END IF;
  FOREACH kind IN ARRAY ARRAY['minute','hour']::text[] LOOP
    IF kind='minute' THEN
      cutoff:=date_trunc('minute',p_now,'UTC'); max_hits:=20;
    ELSE
      cutoff:=date_trunc('hour',p_now,'UTC'); max_hits:=100;
    END IF;
    INSERT INTO pelak_operations.draft_rate_windows AS w(account_id,window_kind,window_start,hits)
    VALUES(p_account,kind,cutoff,1)
    ON CONFLICT(account_id,window_kind,window_start) DO UPDATE SET hits=w.hits+1
      WHERE w.hits<max_hits
    RETURNING hits INTO accepted;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'تعداد ثبت آگهی در این بازه زیاد است؛ لطفاً کمی بعد دوباره تلاش کنید.' USING ERRCODE='P0001';
    END IF;
  END LOOP;
END;
$function$
;
REVOKE ALL ON FUNCTION pelak_operations.consume_draft_budget(uuid,timestamptz) FROM PUBLIC, anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION pelak_operations.guard_draft_rate()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF TG_TABLE_SCHEMA <> 'public' OR TG_TABLE_NAME <> 'listings' THEN
    RAISE EXCEPTION 'Unexpected trigger target' USING ERRCODE='42501';
  END IF;
  IF NEW.listing_status='draft' AND auth.uid() IS NOT NULL THEN
    IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Draft owner mismatch' USING ERRCODE='42501';
    END IF;
    PERFORM pelak_operations.consume_draft_budget(NEW.user_id,clock_timestamp());
  END IF;
  RETURN NEW;
END;
$function$
;
REVOKE ALL ON FUNCTION pelak_operations.guard_draft_rate() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER pelak_guard_draft_rate BEFORE INSERT ON public.listings
FOR EACH ROW EXECUTE FUNCTION pelak_operations.guard_draft_rate();
SELECT cron.schedule('pelak-draft-rate-retention-daily','49 3 * * *',
  $job$DELETE FROM pelak_operations.draft_rate_windows WHERE window_start < now()-interval '48 hours'$job$);
