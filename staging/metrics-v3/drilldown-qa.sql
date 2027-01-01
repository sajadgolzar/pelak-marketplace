-- Synthetic isolated fixtures only. The same listing UUID intentionally exists as vehicle AND category.
SET ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.pelak_metrics_v3_admin_report(p_kind=>'vehicle',p_listing_id=>'00000000-0000-0000-0000-000000001001'); RAISE EXCEPTION 'anonymous allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
INSERT INTO pelak_metrics_v3.daily(day,kind,listing_id,impressions,details) VALUES
((now() AT TIME ZONE 'Asia/Tehran')::date,'vehicle','00000000-0000-0000-0000-000000001001',9,2),
((now() AT TIME ZONE 'Asia/Tehran')::date,'category','00000000-0000-0000-0000-000000001001',22,3)
ON CONFLICT(day,kind,listing_id) DO UPDATE SET impressions=excluded.impressions,details=excluded.details;
SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
 r:=public.pelak_metrics_v3_admin_report(p_days=>7,p_kind=>'vehicle',p_listing_id=>'00000000-0000-0000-0000-000000001001',p_limit=>1);
 IF (r#>>'{summary,listing_total}')::int<>1 OR (r#>>'{summary,impressions}')::int<>9 OR (r#>>'{summary,details}')::int<>2 OR (r#>>'{summary,legacy_site_views}')::int<>0 OR (r#>>'{summary,legacy_listing_views}')::int<>1 OR jsonb_array_length(r->'trend')<>7 OR r#>>'{rows,0,kind}'<>'vehicle' OR r#>>'{rows,0,listing_id}'<>'00000000-0000-0000-0000-000000001001' THEN RAISE EXCEPTION 'exact vehicle report wrong'; END IF;
 IF (SELECT sum((v->>'impressions')::int) FROM jsonb_array_elements(r->'trend') v)<>9 THEN RAISE EXCEPTION 'wrong per-item trend'; END IF;
 r:=public.pelak_metrics_v3_admin_report(p_days=>90,p_kind=>'category',p_listing_id=>'00000000-0000-0000-0000-000000001001');
 IF (r#>>'{summary,listing_total}')::int<>1 OR (r#>>'{summary,impressions}')::int<>22 OR (r#>>'{summary,details}')::int<>3 OR (r#>>'{summary,legacy_listing_views}')::int<>0 OR jsonb_array_length(r->'trend')<>90 THEN RAISE EXCEPTION 'exact category report wrong'; END IF;
 r:=public.pelak_metrics_v3_admin_report(p_kind=>'vehicle',p_listing_id=>'00000000-0000-0000-0000-000000009999');
 IF (r#>>'{summary,listing_total}')::int<>0 OR jsonb_array_length(r->'rows')<>0 THEN RAISE EXCEPTION 'missing entity leaked'; END IF;
 BEGIN PERFORM public.pelak_metrics_v3_admin_report(p_kind=>'vehicle'); RAISE EXCEPTION 'partial identity allowed'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.pelak_metrics_v3_admin_report(p_kind=>'other',p_listing_id=>'00000000-0000-0000-0000-000000001001'); RAISE EXCEPTION 'invalid kind allowed'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
RESET ROLE;
SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
SET ROLE authenticated;
DO $$ DECLARE r jsonb; BEGIN
 r:=public.pelak_metrics_v3_owner_report(p_kind=>'vehicle',p_listing_id=>'00000000-0000-0000-0000-000000001001');
 IF (r#>>'{summary,listing_total}')::int<>1 OR (r#>>'{summary,impressions}')::int<>9 OR r#>>'{rows,0,kind}'<>'vehicle' THEN RAISE EXCEPTION 'own drilldown wrong'; END IF;
 r:=public.pelak_metrics_v3_owner_report(p_kind=>'vehicle',p_listing_id=>'00000000-0000-0000-0000-000000001002');
 IF (r#>>'{summary,listing_total}')::int<>0 OR (r#>>'{summary,impressions}')::int<>0 OR jsonb_array_length(r->'rows')<>0 THEN RAISE EXCEPTION 'private cross-owner record leaked'; END IF;
 BEGIN PERFORM public.pelak_metrics_v3_admin_report(p_kind=>'vehicle',p_listing_id=>'00000000-0000-0000-0000-000000001001'); RAISE EXCEPTION 'non-admin allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
