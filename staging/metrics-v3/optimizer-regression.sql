-- SYNTHETIC disposable PG only, after fixture + exact three migrations + native-single-qa.sql.
-- Prevent the previous generic-plan raw-legacy nested loop from silently regressing.
SET statement_timeout='8s';
SET plan_cache_mode=force_generic_plan;
SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
 r:=public.pelak_metrics_v3_admin_report(30,'','','','impressions',NULL,20);
 IF (r#>>'{summary,listing_total}')::int<>100007 OR (r#>>'{summary,legacy_listing_views}')::bigint<>100001 OR (r#>>'{summary,legacy_site_views}')::bigint<>1 OR (r#>>'{summary,impressions}')::bigint<>5050031 OR jsonb_array_length(r->'rows')<>20 THEN RAISE EXCEPTION 'generic large report regression';END IF;
END $$;
DO $$ DECLARE r jsonb; BEGIN
 r:=public.pelak_metrics_v3_admin_report(30,'','City 1','','details',NULL,20);
 IF (r#>>'{summary,listing_total}')::int<>2000 OR (r#>>'{summary,legacy_listing_views}')::bigint<>2000 OR (r#>>'{summary,legacy_site_views}')::bigint<>1 THEN RAISE EXCEPTION 'filtered report regression';END IF;
END $$;
RESET ROLE;
SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
SET ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
 r:=public.pelak_metrics_v3_owner_report(30,NULL,20);
 IF (r#>>'{summary,listing_total}')::int<>100005 OR (r#>>'{summary,legacy_listing_views}')::bigint<>100001 OR (r#>>'{summary,legacy_site_views}')::bigint<>0 OR (r->>'legacy_owner_views')::bigint<>1 THEN RAISE EXCEPTION 'owner legacy scope regression';END IF;
END $$;
RESET ROLE;
-- Intentional duplicate same visitor/day/id and NULL site rows: old metrics counted raw rows.
INSERT INTO public.pelak_analytics_visits VALUES
('00000000-0000-0000-0000-000000009020',(now() AT TIME ZONE 'Asia/Tehran')::date,'00000000-0000-0000-0000-000000001001'),
('00000000-0000-0000-0000-000000009020',(now() AT TIME ZONE 'Asia/Tehran')::date,'00000000-0000-0000-0000-000000001001'),
('00000000-0000-0000-0000-000000009021',(now() AT TIME ZONE 'Asia/Tehran')::date,NULL),
('00000000-0000-0000-0000-000000009021',(now() AT TIME ZONE 'Asia/Tehran')::date,NULL);
SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
DO $$ DECLARE v jsonb;c jsonb;r jsonb; BEGIN
 v:=public.pelak_metrics_v3_admin_report(p_days=>7,p_kind=>'vehicle',p_listing_id=>'00000000-0000-0000-0000-000000001001',p_limit=>1);
 c:=public.pelak_metrics_v3_admin_report(p_days=>90,p_kind=>'category',p_listing_id=>'00000000-0000-0000-0000-000000001001',p_limit=>1);
 r:=public.pelak_metrics_v3_admin_report(30,'','Rasht','','details',NULL,20);
 IF (v#>>'{summary,legacy_listing_views}')::int<>3 OR (v#>>'{summary,legacy_site_views}')::int<>0 OR (SELECT sum((x->>'legacy_listing_views')::int) FROM jsonb_array_elements(v->'trend') x)<>3 OR (c#>>'{summary,legacy_listing_views}')::int<>0 OR (c#>>'{summary,legacy_site_views}')::int<>0 OR (r#>>'{summary,legacy_listing_views}')::int<>3 OR (r#>>'{summary,legacy_site_views}')::int<>3 THEN RAISE EXCEPTION 'duplicate and site NULL legacy semantics regression';END IF;
END $$;
RESET ROLE;
SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
SET ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
 r:=public.pelak_metrics_v3_owner_report(p_kind=>'vehicle',p_listing_id=>'00000000-0000-0000-0000-000000001001');
 IF (r#>>'{summary,legacy_listing_views}')::int<>3 OR (r#>>'{summary,legacy_site_views}')::int<>0 THEN RAISE EXCEPTION 'owner exact legacy regression';END IF;
END $$;
RESET ROLE;
SET plan_cache_mode=force_custom_plan;
SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
 r:=public.pelak_metrics_v3_admin_report(30,'','','','impressions',NULL,20);
 IF (r#>>'{summary,legacy_listing_views}')::bigint<>100003 OR (r#>>'{summary,legacy_site_views}')::bigint<>3 THEN RAISE EXCEPTION 'custom plan legacy totals regression';END IF;
END $$;
RESET ROLE;
SELECT 'PASS optimized native generic/custom, scope, legacy duplicate and site NULL semantics' AS result;
