-- Owner-only display identity. This does not change public listing contacts.
BEGIN;
CREATE FUNCTION public.pelak_owner_account_directory(p_channel text DEFAULT NULL, p_offset integer DEFAULT 0)
RETURNS TABLE(email text, phone text, channels text[], first_sign_in_at timestamptz, signed_in_at timestamptz)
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
 SELECT nullif(btrim(u.email), '')::text,
        CASE WHEN nullif(btrim(u.email), '') IS NULL
          AND u.phone_confirmed_at IS NOT NULL AND btrim(u.phone) ~ '^[+]?[1-9][0-9]{7,14}$'
          THEN '+' || ltrim(btrim(u.phone), '+') END,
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
REVOKE ALL ON FUNCTION public.pelak_owner_account_directory(text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_owner_account_directory(text,integer) TO authenticated;
COMMIT;
