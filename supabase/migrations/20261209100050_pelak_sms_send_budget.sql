CREATE TABLE pelak_operations.sms_send_reservations (
 event_key text PRIMARY KEY CHECK (event_key ~ '^[0-9a-f]{64}$'),
 phone_key text NOT NULL CHECK (phone_key ~ '^[0-9a-f]{64}$'),
 reserved_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE pelak_operations.sms_send_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_operations.sms_send_reservations FROM PUBLIC, anon, authenticated, service_role;
CREATE INDEX sms_reservations_phone_time_idx ON pelak_operations.sms_send_reservations(phone_key,reserved_at DESC);
CREATE INDEX sms_reservations_time_idx ON pelak_operations.sms_send_reservations(reserved_at);
CREATE OR REPLACE FUNCTION public.pelak_reserve_sms_send(p_phone_key text, p_event_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE t timestamptz;
BEGIN
  IF p_phone_key IS NULL OR p_event_key IS NULL OR p_phone_key !~ '^[0-9a-f]{64}$' OR p_event_key !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid SMS reservation' USING ERRCODE='22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(726210, 901);
  t:=clock_timestamp();
  IF EXISTS(SELECT 1 FROM pelak_operations.sms_send_reservations WHERE event_key=p_event_key)
    OR EXISTS(SELECT 1 FROM pelak_operations.sms_send_reservations WHERE phone_key=p_phone_key AND reserved_at>t-interval '60 seconds')
    OR (SELECT count(*) FROM pelak_operations.sms_send_reservations WHERE phone_key=p_phone_key AND reserved_at>t-interval '1 hour')>=5
    OR (SELECT count(*) FROM pelak_operations.sms_send_reservations WHERE phone_key=p_phone_key AND reserved_at>t-interval '24 hours')>=10
    OR (SELECT count(*) FROM pelak_operations.sms_send_reservations WHERE reserved_at>t-interval '1 hour')>=100
    OR (SELECT count(*) FROM pelak_operations.sms_send_reservations WHERE reserved_at>t-interval '24 hours')>=500
  THEN RETURN false; END IF;
  INSERT INTO pelak_operations.sms_send_reservations(event_key,phone_key,reserved_at) VALUES(p_event_key,p_phone_key,t);
  RETURN true;
END;
$function$
;
REVOKE ALL ON FUNCTION public.pelak_reserve_sms_send(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_reserve_sms_send(text,text) TO service_role;
SELECT cron.schedule('pelak-sms-reservation-retention-daily','53 3 * * *',
  $job$DELETE FROM pelak_operations.sms_send_reservations WHERE reserved_at < now()-interval '48 hours'$job$);
NOTIFY pgrst,'reload schema';
