-- Only run after loading fixture and migration into a disposable isolated cluster.
INSERT INTO public.listings SELECT md5('listing'||n)::uuid,'00000000-0000-0000-0000-000000000002'::uuid,'synthetic vehicle '||n,'City '||(n%50),'published',now()-n*interval '1 second',NULL,'Brand','Model' FROM generate_series(1,100000) n;
INSERT INTO pelak_metrics_v3.daily SELECT (now() AT TIME ZONE 'Asia/Tehran')::date,'vehicle',md5('listing'||n)::uuid,n%100,n%10 FROM generate_series(1,100000) n;
INSERT INTO pelak_metrics_v3.unique_events SELECT (now() AT TIME ZONE 'Asia/Tehran')::date-1,'vehicle',md5('listing'||n)::uuid,'impression',md5('actor'||n),md5('browser'||n),NULL,'web_ir' FROM generate_series(1,100000) n;
INSERT INTO pelak_metrics_v3.daily SELECT (now() AT TIME ZONE 'Asia/Tehran')::date-1,'vehicle',md5('listing'||n)::uuid,1,0 FROM generate_series(1,100000) n;
INSERT INTO public.pelak_analytics_visits SELECT gen_random_uuid(),(now() AT TIME ZONE 'Asia/Tehran')::date-2,md5('listing'||n)::uuid FROM generate_series(1,100000) n;
ANALYZE public.listings; ANALYZE pelak_metrics_v3.daily; ANALYZE pelak_metrics_v3.unique_events; ANALYZE public.pelak_analytics_visits;
SELECT version();
SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
SET ROLE authenticated;
DO $$ DECLARE r jsonb; q jsonb; n integer; BEGIN
 r:=public.pelak_metrics_v3_admin_report(30,'','','','impressions',NULL,20);
 IF (r#>>'{summary,listing_total}')::int<>100007 OR (r#>>'{summary,impressions}')::bigint<>5050000 OR jsonb_array_length(r->'rows')<>20 OR (r#>>'{summary,legacy_listing_views}')::bigint<>100001 THEN RAISE EXCEPTION 'native incorrect aggregate'; END IF;
 q:=public.pelak_metrics_v3_admin_report(30,'','','','impressions',r->'cursor',20);
 SELECT count(*) INTO n FROM jsonb_array_elements(r->'rows') a CROSS JOIN jsonb_array_elements(q->'rows') b WHERE a->>'listing_id'=b->>'listing_id' AND a->>'kind'=b->>'kind';
 IF n<>0 OR jsonb_array_length(q->'rows')<>20 THEN RAISE EXCEPTION 'native cursor error'; END IF;
 RAISE NOTICE 'native summary, legacy separation and cursor verified';
END $$;
EXPLAIN (ANALYZE,BUFFERS) SELECT public.pelak_metrics_v3_admin_report(30,'','','','impressions',NULL,20);
EXPLAIN (ANALYZE,BUFFERS) SELECT public.pelak_metrics_v3_admin_report(30,'','Rasht','','impressions',NULL,20);
RESET ROLE;
