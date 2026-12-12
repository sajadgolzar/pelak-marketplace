-- Latest successful sign-in reported by each instrumented client, per account/channel.
-- Apply before deploying instrumented clients; no historical rows are backfilled.
BEGIN;
CREATE TABLE pelak_operations.account_sign_in_activity (
 account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 channel text NOT NULL CHECK (channel IN ('website','pwa','android')),
 signed_in_at timestamptz NOT NULL,
 PRIMARY KEY (account_id, channel)
);
ALTER TABLE pelak_operations.account_sign_in_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_operations.account_sign_in_activity FROM PUBLIC, anon, authenticated;
CREATE INDEX account_sign_in_activity_order ON pelak_operations.account_sign_in_activity (signed_in_at DESC, account_id, channel);

CREATE FUNCTION public.pelak_record_account_sign_in(p_channel text)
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
 INSERT INTO pelak_operations.account_sign_in_activity AS a(account_id,channel,signed_in_at)
 VALUES(v_owner,p_channel,v_time)
 ON CONFLICT (account_id,channel) DO UPDATE SET signed_in_at=EXCLUDED.signed_in_at
 WHERE EXCLUDED.signed_in_at>a.signed_in_at;
 RETURN true;
END;
$$;

CREATE FUNCTION public.pelak_owner_account_sign_ins(p_channel text DEFAULT NULL, p_offset integer DEFAULT 0)
RETURNS TABLE(account_id uuid, email text, channel text, signed_in_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role() IS DISTINCT FROM 'super_admin'
    OR NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id=auth.uid() AND NOT coalesce(u.is_anonymous,false)) THEN
  RAISE EXCEPTION 'Owner account required' USING ERRCODE='42501';
 END IF;
 IF p_channel IS NOT NULL AND p_channel NOT IN ('website','pwa','android') THEN
  RAISE EXCEPTION 'Unsupported sign-in channel' USING ERRCODE='22023';
 END IF;
 RETURN QUERY
 SELECT CASE WHEN nullif(u.email,'') IS NULL THEN a.account_id END,nullif(u.email,'')::text,a.channel,a.signed_in_at
 FROM pelak_operations.account_sign_in_activity a JOIN auth.users u ON u.id=a.account_id
 WHERE (p_channel IS NULL OR a.channel=p_channel) AND NOT coalesce(u.is_anonymous,false)
 AND a.signed_in_at >= now()-interval '90 days'
 ORDER BY a.signed_in_at DESC,a.account_id,a.channel LIMIT 51 OFFSET greatest(coalesce(p_offset,0),0);
END;
$$;
REVOKE ALL ON FUNCTION public.pelak_record_account_sign_in(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pelak_owner_account_sign_ins(text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_record_account_sign_in(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_owner_account_sign_ins(text,integer) TO authenticated;
SELECT cron.schedule('pelak-account-sign-in-retention','23 1 * * *',
 $job$ DELETE FROM pelak_operations.account_sign_in_activity WHERE signed_in_at < now()-interval '90 days' $job$);
COMMIT;
