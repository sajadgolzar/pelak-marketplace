-- One row per signed-in account in the owner view. Do not retain individual sign-in events.
BEGIN;
ALTER TABLE pelak_operations.account_sign_in_activity ADD COLUMN first_seen_at timestamptz;
UPDATE pelak_operations.account_sign_in_activity SET first_seen_at=signed_in_at WHERE first_seen_at IS NULL;
ALTER TABLE pelak_operations.account_sign_in_activity ALTER COLUMN first_seen_at SET NOT NULL;
ALTER TABLE pelak_operations.account_sign_in_activity ADD CHECK (first_seen_at<=signed_in_at);

CREATE OR REPLACE FUNCTION public.pelak_record_account_sign_in(p_channel text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
 v_owner uuid := auth.uid();
 v_session text := auth.jwt()->>'session_id';
 v_time timestamptz;
BEGIN
 IF v_owner IS NULL OR p_channel IS NULL OR p_channel NOT IN ('website','pwa','android') THEN RETURN false; END IF;
 IF v_session IS NULL OR v_session !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN RETURN false; END IF;
 SELECT s.created_at INTO v_time FROM auth.sessions s
 JOIN auth.users u ON u.id=s.user_id AND NOT coalesce(u.is_anonymous,false)
 WHERE s.id=v_session::uuid AND s.user_id=v_owner
   AND s.created_at >= now()-interval '10 minutes' AND s.created_at <= now();
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO pelak_operations.account_sign_in_activity AS a(account_id,channel,first_seen_at,signed_in_at)
 VALUES(v_owner,p_channel,v_time,v_time)
 ON CONFLICT (account_id,channel) DO UPDATE
 SET first_seen_at=LEAST(a.first_seen_at,EXCLUDED.first_seen_at),
     signed_in_at=GREATEST(a.signed_in_at,EXCLUDED.signed_in_at)
 WHERE EXCLUDED.signed_in_at>a.signed_in_at OR EXCLUDED.first_seen_at<a.first_seen_at;
 RETURN true;
END;
$$;

CREATE FUNCTION public.pelak_owner_known_accounts(p_channel text DEFAULT NULL, p_offset integer DEFAULT 0)
RETURNS TABLE(account_id uuid, email text, channels text[], first_sign_in_at timestamptz, signed_in_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $body$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role() IS DISTINCT FROM 'super_admin'
    OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id=auth.uid() AND NOT coalesce(u.is_anonymous,false)) THEN
  RAISE EXCEPTION 'Owner account required' USING ERRCODE='42501';
 END IF;
 IF p_channel IS NOT NULL AND p_channel NOT IN ('website','pwa','android') THEN
  RAISE EXCEPTION 'Unsupported sign-in channel' USING ERRCODE='22023';
 END IF;
 RETURN QUERY
 SELECT CASE WHEN nullif(u.email,'') IS NULL THEN u.id END, nullif(u.email,'')::text,
        coalesce(a.sources,ARRAY[]::text[]), a.first_seen, greatest(u.last_sign_in_at,a.last_seen)
 FROM auth.users u
 LEFT JOIN LATERAL (
  SELECT array_agg(x.channel ORDER BY x.channel) AS sources,min(x.first_seen_at) AS first_seen,max(x.signed_in_at) AS last_seen
  FROM pelak_operations.account_sign_in_activity x WHERE x.account_id=u.id
 ) a ON true
 WHERE NOT coalesce(u.is_anonymous,false)
   AND (u.last_sign_in_at IS NOT NULL OR a.last_seen IS NOT NULL)
   AND (p_channel IS NULL OR p_channel=ANY(a.sources))
 ORDER BY greatest(u.last_sign_in_at,a.last_seen) DESC,u.id
 LIMIT 51 OFFSET greatest(coalesce(p_offset,0),0);
END;
$body$;
REVOKE ALL ON FUNCTION public.pelak_owner_known_accounts(text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_owner_known_accounts(text,integer) TO authenticated;
DO $body$
BEGIN
 IF EXISTS (SELECT 1 FROM cron.job WHERE jobname='pelak-account-sign-in-retention') THEN
  PERFORM cron.unschedule('pelak-account-sign-in-retention');
 END IF;
END;
$body$;
COMMIT;
