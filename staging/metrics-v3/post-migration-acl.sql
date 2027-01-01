-- Read-only catalog gate: no row values, tokens, identities or customer data.
BEGIN READ ONLY;
SET LOCAL statement_timeout='3s';
DO $$
DECLARE r text; n text; f text; expected boolean; actual boolean;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='pelak_metrics_v3') THEN RAISE EXCEPTION 'private namespace unavailable'; END IF;
 FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF has_schema_privilege(r,'pelak_metrics_v3','USAGE') OR has_schema_privilege(r,'pelak_metrics_v3','CREATE') THEN RAISE EXCEPTION 'private schema exposed to %',r; END IF;
  FOREACH n IN ARRAY ARRAY['settings','unique_events','actor_budget','ingest_budget','daily','catalog'] LOOP
   IF has_table_privilege(r,'pelak_metrics_v3.'||n,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN RAISE EXCEPTION 'private table/view ACL failure'; END IF;
  END LOOP;
  FOREACH f IN ARRAY ARRAY['pelak_metrics_v3.prune_dedupe()','pelak_metrics_v3.prune_dedupe_batch(integer)','pelak_metrics_v3.report(integer,text,text,text,text,jsonb,integer,uuid,text,uuid)'] LOOP
   IF has_function_privilege(r,f,'EXECUTE') THEN RAISE EXCEPTION 'private function execute failure'; END IF;
  END LOOP;
  FOREACH f IN ARRAY ARRAY['public.pelak_metrics_v3_record_batch(jsonb,uuid,text)','public.pelak_metrics_v3_admin_report(integer,text,text,text,text,jsonb,integer,text,uuid)','public.pelak_metrics_v3_owner_report(integer,jsonb,integer,text,uuid)'] LOOP
   expected := r='authenticated' OR f LIKE '%record_batch%';
   actual := has_function_privilege(r,f,'EXECUTE');
   IF expected<>actual THEN RAISE EXCEPTION 'public RPC execute ACL failure'; END IF;
  END LOOP;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='pelak_metrics_v3' AND c.relkind='r' AND NOT c.relrowsecurity) THEN RAISE EXCEPTION 'private table lacks RLS'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE (s.nspname='pelak_metrics_v3' OR s.nspname='public' AND p.proname LIKE 'pelak_metrics_v3_%') AND a.grantee=0 AND a.privilege_type='EXECUTE') THEN RAISE EXCEPTION 'PUBLIC execute unexpectedly exposed'; END IF;
END $$;
SELECT 'PASS no browser public/private ACL exposure (role inheritance checked)' result;
ROLLBACK;
