-- STAGING ONLY: require explicit approval for production. No existing rows, history prices or security rules modified.
BEGIN;
CREATE SCHEMA pelak_history_private;
REVOKE ALL ON SCHEMA pelak_history_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA pelak_history_private TO anon,authenticated;
CREATE TABLE pelak_history_private.controls(
 key text PRIMARY KEY CHECK(key ~ '^(index|moves|index-(overall|domestic|assembled|imported)|[dai]-[a-f0-9]{20})$'),
 disabled boolean NOT NULL,
 reason text NOT NULL CHECK(char_length(btrim(reason)) BETWEEN 4 AND 300),
 source text CHECK(source IS NULL OR (source ~ '^https://' AND char_length(source)<=500)),
 reviewed date NOT NULL DEFAULT current_date,
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp());
ALTER TABLE pelak_history_private.controls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_history_private.controls FROM PUBLIC,anon,authenticated;
CREATE FUNCTION pelak_history_private.public_control() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT jsonb_build_object('disabled',coalesce((SELECT jsonb_agg(key ORDER BY key) FROM pelak_history_private.controls WHERE disabled),'[]'::jsonb)) $$;
CREATE FUNCTION pelak_history_private.admin_report() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.updated_at DESC,c.key) FROM pelak_history_private.controls c),'[]'::jsonb);
END $$;
CREATE FUNCTION pelak_history_private.configure(p_key text,p_disabled boolean,p_reason text,p_source text DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 IF p_key IS NULL OR p_key !~ '^(index|moves|index-(overall|domestic|assembled|imported)|[dai]-[a-f0-9]{20})$' OR p_disabled IS NULL OR char_length(btrim(coalesce(p_reason,''))) NOT BETWEEN 4 AND 300 OR (p_source IS NOT NULL AND(p_source !~ '^https://' OR char_length(p_source)>500)) THEN RAISE invalid_parameter_value; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(74740001);
 IF NOT EXISTS(SELECT 1 FROM pelak_history_private.controls WHERE key=p_key) AND (SELECT count(*) FROM pelak_history_private.controls)>=1000 THEN RAISE program_limit_exceeded; END IF;
 INSERT INTO pelak_history_private.controls(key,disabled,reason,source) VALUES(p_key,p_disabled,btrim(p_reason),p_source)
 ON CONFLICT(key) DO UPDATE SET disabled=EXCLUDED.disabled,reason=EXCLUDED.reason,source=EXCLUDED.source,reviewed=current_date,updated_at=statement_timestamp();
 RETURN true;
END $$;
CREATE FUNCTION public.pelak_history_public_control_v1() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_history_private.public_control() $$;
CREATE FUNCTION public.pelak_history_admin_report_v1() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_history_private.admin_report() $$;
CREATE FUNCTION public.pelak_history_configure_v1(p_key text,p_disabled boolean,p_reason text,p_source text DEFAULT NULL) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_history_private.configure(p_key,p_disabled,p_reason,p_source) $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA pelak_history_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.pelak_history_public_control_v1(),public.pelak_history_admin_report_v1(),public.pelak_history_configure_v1(text,boolean,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_history_private.public_control(),public.pelak_history_public_control_v1() TO anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_history_private.admin_report(),pelak_history_private.configure(text,boolean,text,text),public.pelak_history_admin_report_v1(),public.pelak_history_configure_v1(text,boolean,text,text) TO authenticated;
COMMIT;
