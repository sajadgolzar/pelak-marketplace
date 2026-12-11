-- Defense in depth for the hosted Auth phone-change lookup.
-- Rollout prerequisite: no conflicting pending destinations. Does not change
-- logins, existing verified phones, OTP expiry, or public listing routes.
BEGIN;
SET LOCAL lock_timeout = '2s';
LOCK TABLE auth.users IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE pelak_operations.auth_phone_change_reservations (
  destination_digest bytea PRIMARY KEY,
  account_id uuid NOT NULL UNIQUE
);
ALTER TABLE pelak_operations.auth_phone_change_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_operations.auth_phone_change_reservations FROM PUBLIC, anon, authenticated;

CREATE FUNCTION pelak_operations.phone_change_digest(p_phone text)
RETURNS bytea LANGUAGE sql IMMUTABLE STRICT SET search_path TO '' AS $$
 SELECT pg_catalog.sha256(pg_catalog.convert_to(
   'pelak-auth-phone-change-v1:' || pg_catalog.ltrim(p_phone,'+'),'UTF8'))
 WHERE pg_catalog.ltrim(p_phone,'+') <> '';
$$;
REVOKE ALL ON FUNCTION pelak_operations.phone_change_digest(text) FROM PUBLIC, anon, authenticated;

-- Abort the transaction rather than choose between pre-existing conflicting
-- reservations. No raw number, provider token, or code is written here.
INSERT INTO pelak_operations.auth_phone_change_reservations(destination_digest,account_id)
 SELECT pelak_operations.phone_change_digest(u.phone_change),u.id
 FROM auth.users AS u
 WHERE pelak_operations.phone_change_digest(u.phone_change) IS NOT NULL;

CREATE FUNCTION pelak_operations.reserve_auth_phone_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
 v_previous bytea;
 v_next bytea;
BEGIN
 IF TG_OP <> 'INSERT' THEN v_previous := pelak_operations.phone_change_digest(OLD.phone_change); END IF;
 IF TG_OP <> 'DELETE' THEN v_next := pelak_operations.phone_change_digest(NEW.phone_change); END IF;

 IF v_previous IS NOT DISTINCT FROM v_next THEN RETURN NULL; END IF;
 IF v_previous IS NOT NULL THEN
  DELETE FROM pelak_operations.auth_phone_change_reservations
   WHERE account_id=OLD.id AND destination_digest=v_previous;
 END IF;
 IF v_next IS NOT NULL THEN
  BEGIN
   INSERT INTO pelak_operations.auth_phone_change_reservations(destination_digest,account_id)
    VALUES (v_next,NEW.id);
  EXCEPTION WHEN unique_violation THEN
   RAISE EXCEPTION 'This phone number already has an active verification request.' USING ERRCODE='23505';
  END;
 END IF;
 RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION pelak_operations.reserve_auth_phone_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER pelak_reserve_auth_phone_change
 AFTER INSERT OR DELETE OR UPDATE OF phone_change ON auth.users
 FOR EACH ROW EXECUTE FUNCTION pelak_operations.reserve_auth_phone_change();
COMMIT;
