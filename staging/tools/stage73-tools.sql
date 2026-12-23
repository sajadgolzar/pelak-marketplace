-- Stage 7.3 STAGING ONLY. Do not execute against production until design and limited DB change are approved.
BEGIN;
CREATE SCHEMA pelak_tools_private;
REVOKE ALL ON SCHEMA pelak_tools_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA pelak_tools_private TO anon,authenticated;
CREATE TABLE pelak_tools_private.gate(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false,last_cleanup date);
INSERT INTO pelak_tools_private.gate(singleton) VALUES(true);
CREATE TABLE pelak_tools_private.config(tool text PRIMARY KEY,enabled boolean NOT NULL DEFAULT true, rate numeric CHECK(rate BETWEEN 0 AND 100),source text CHECK(char_length(source)<=500),checked date, CHECK((rate IS NULL AND source IS NULL AND checked IS NULL) OR (tool='vat' AND rate IS NOT NULL AND source IS NOT NULL AND checked IS NOT NULL)));
INSERT INTO pelak_tools_private.config(tool) VALUES ('car-transfer'),('car-depreciation'),('car-installment'),('fuel-consumption'),('trip-fuel'),('annual-car-cost'),('annual-mileage'),('model-year'),('car-value-change'),('property-unit-price'),('property-total-price'),('rent-conversion'),('rent-yield'),('mortgage-installment'),('loan-installment'),('profit-loss'),('discount'),('price-change'),('investment-return'),('vat');
CREATE TABLE pelak_tools_private.uses(day date NOT NULL,tool text NOT NULL REFERENCES pelak_tools_private.config(tool),tab uuid NOT NULL,first_used timestamptz NOT NULL DEFAULT statement_timestamp(),converted boolean NOT NULL DEFAULT false,PRIMARY KEY(day,tool,tab));
ALTER TABLE pelak_tools_private.gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_tools_private.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_tools_private.uses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA pelak_tools_private FROM PUBLIC,anon,authenticated;
-- No form values, phone, user ID, listing ID, IP or banking details stored.
CREATE FUNCTION pelak_tools_private.public_config() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN (SELECT enabled FROM pelak_tools_private.gate WHERE singleton) THEN coalesce((SELECT jsonb_object_agg(tool,jsonb_build_object('enabled',enabled,'rate',rate,'source',source,'checked',checked)) FROM pelak_tools_private.config),'{}'::jsonb) ELSE '{}'::jsonb END;
$$;
CREATE FUNCTION pelak_tools_private.record_use(p_tool text,p_tab uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE today date:=(statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date;
BEGIN
 IF p_tab IS NULL OR NOT (SELECT enabled FROM pelak_tools_private.gate WHERE singleton) OR NOT EXISTS(SELECT 1 FROM pelak_tools_private.config WHERE tool=p_tool AND enabled) THEN RETURN false; END IF;
 -- bounded collection; no raw identifiers from forms. Existing session counted once per tool/day.
 IF EXISTS(SELECT 1 FROM pelak_tools_private.uses WHERE day=today AND tool=p_tool AND tab=p_tab) THEN RETURN true; END IF;
 -- Cheap serialized cap protects free-tier storage from excessive guest events. Count only current day.
 PERFORM pg_catalog.pg_advisory_xact_lock(73730001);
 IF EXISTS(SELECT 1 FROM pelak_tools_private.gate WHERE singleton AND last_cleanup IS DISTINCT FROM today) THEN
   DELETE FROM pelak_tools_private.uses WHERE day<today-34;
   UPDATE pelak_tools_private.gate SET last_cleanup=today WHERE singleton;
 END IF;
 IF (SELECT count(*) FROM pelak_tools_private.uses WHERE day=today)>=5000 THEN RETURN false; END IF;
 INSERT INTO pelak_tools_private.uses(day,tool,tab) VALUES(today,p_tool,p_tab) ON CONFLICT DO NOTHING;
 RETURN true;
END $$;
CREATE FUNCTION pelak_tools_private.record_conversion(p_tool text,p_tab uuid,p_listing uuid,p_kind text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE today date:=(statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date; actor uuid:=auth.uid(); entry timestamptz;
BEGIN
 IF actor IS NULL OR public.pelak_my_admin_role() IS NOT NULL OR p_tab IS NULL OR p_listing IS NULL OR NOT(SELECT enabled FROM pelak_tools_private.gate WHERE singleton) THEN RETURN false; END IF;
 SELECT first_used INTO entry FROM pelak_tools_private.uses WHERE day=today AND tool=p_tool AND tab=p_tab;
 IF NOT FOUND THEN RETURN false; END IF;
 IF p_kind='auto' THEN
   IF NOT EXISTS(SELECT 1 FROM public.pelak_listing_submissions s WHERE s.listing_id=p_listing AND s.user_id=actor AND s.submitted_at>=greatest(entry,statement_timestamp()-interval '15 minutes') AND s.submitted_at<=statement_timestamp()) THEN RETURN false; END IF;
 ELSIF p_kind='category' THEN
   -- Existing category schema has created_at but no reliable submitted timestamp. Count only fresh, owned, pending drafts created after tool use, not old edits.
   IF NOT EXISTS(SELECT 1 FROM public.pelak_category_listing_drafts d WHERE d.id=p_listing AND d.owner_id=actor AND d.status='pending' AND d.created_at>=greatest(entry,statement_timestamp()-interval '60 minutes') AND d.created_at<=statement_timestamp()) THEN RETURN false; END IF;
 ELSE RETURN false; END IF;
 UPDATE pelak_tools_private.uses SET converted=true WHERE day=today AND tool=p_tool AND tab=p_tab;
 RETURN FOUND;
END $$;
CREATE FUNCTION pelak_tools_private.report(p_days integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE today date:=(statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date; days integer:=CASE WHEN p_days=7 THEN 7 ELSE 30 END;
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 RETURN jsonb_build_object('enabled',(SELECT enabled FROM pelak_tools_private.gate WHERE singleton),'capped',EXISTS(SELECT 1 FROM pelak_tools_private.uses WHERE day BETWEEN today-days+1 AND today GROUP BY day HAVING count(*)>=5000),'rows',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.uses DESC,x.tool) FROM (SELECT c.tool,c.enabled,c.rate,c.source,c.checked,count(u.tab) AS uses,count(u.tab) FILTER(WHERE u.converted) AS conversions FROM pelak_tools_private.config c LEFT JOIN pelak_tools_private.uses u ON u.tool=c.tool AND u.day BETWEEN today-days+1 AND today GROUP BY c.tool,c.enabled,c.rate,c.source,c.checked) x),'[]'::jsonb));
END $$;
CREATE FUNCTION pelak_tools_private.configure(p_tool text,p_enabled boolean,p_rate numeric DEFAULT NULL,p_source text DEFAULT NULL,p_checked date DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 IF p_enabled IS NULL OR (p_rate IS NOT NULL AND (p_tool<>'vat' OR p_rate<0 OR p_rate>100 OR char_length(btrim(coalesce(p_source,''))) NOT BETWEEN 4 AND 500 OR p_checked IS NULL OR p_checked>current_date)) OR (p_rate IS NULL AND (p_source IS NOT NULL OR p_checked IS NOT NULL)) THEN RAISE invalid_parameter_value; END IF;
 UPDATE pelak_tools_private.config SET enabled=p_enabled,rate=coalesce(p_rate,rate),source=CASE WHEN p_rate IS NULL THEN source ELSE btrim(p_source) END,checked=coalesce(p_checked,checked) WHERE tool=p_tool;
 RETURN FOUND;
END $$;
CREATE FUNCTION public.pelak_tools_public_config_v1() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_tools_private.public_config() $$;
CREATE FUNCTION public.pelak_tools_record_use_v1(p_tool text,p_tab uuid) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_tools_private.record_use(p_tool,p_tab) $$;
CREATE FUNCTION public.pelak_tools_conversion_v1(p_tool text,p_tab uuid,p_listing uuid,p_kind text) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_tools_private.record_conversion(p_tool,p_tab,p_listing,p_kind) $$;
CREATE FUNCTION public.pelak_tools_report_v1(p_days integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_tools_private.report(p_days) $$;
CREATE FUNCTION public.pelak_tools_configure_v1(p_tool text,p_enabled boolean,p_rate numeric DEFAULT NULL,p_source text DEFAULT NULL,p_checked date DEFAULT NULL) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_tools_private.configure(p_tool,p_enabled,p_rate,p_source,p_checked) $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA pelak_tools_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.pelak_tools_public_config_v1(),public.pelak_tools_record_use_v1(text,uuid),public.pelak_tools_conversion_v1(text,uuid,uuid,text),public.pelak_tools_report_v1(integer),public.pelak_tools_configure_v1(text,boolean,numeric,text,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_tools_private.public_config(),pelak_tools_private.record_use(text,uuid),public.pelak_tools_public_config_v1(),public.pelak_tools_record_use_v1(text,uuid) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_tools_private.record_conversion(text,uuid,uuid,text),pelak_tools_private.report(integer),pelak_tools_private.configure(text,boolean,numeric,text,date),public.pelak_tools_conversion_v1(text,uuid,uuid,text),public.pelak_tools_report_v1(integer),public.pelak_tools_configure_v1(text,boolean,numeric,text,date) TO authenticated;
COMMIT;
