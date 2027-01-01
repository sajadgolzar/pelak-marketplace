-- Additive PRIVATE candidate. Apply only after review/backup; legacy tables/functions unchanged.
-- No raw IP, contact, device fingerprint or cross-day visitor IDs.
BEGIN;
CREATE SCHEMA pelak_metrics_v3;
REVOKE ALL ON SCHEMA pelak_metrics_v3 FROM PUBLIC,anon,authenticated;

CREATE TABLE pelak_metrics_v3.unique_events(
 day date NOT NULL, kind text NOT NULL CHECK(kind IN ('vehicle','category','storefront','showroom')),
 listing_id uuid NOT NULL, event text NOT NULL CHECK(event IN ('impression','detail')),
 actor_hash text NOT NULL, browser_hash text, account_hash text, source text NOT NULL,
 PRIMARY KEY(day,kind,listing_id,event,actor_hash)
);
CREATE UNIQUE INDEX metrics_v3_browser_uniq ON pelak_metrics_v3.unique_events(day,kind,listing_id,event,browser_hash) WHERE browser_hash IS NOT NULL;
CREATE UNIQUE INDEX metrics_v3_account_uniq ON pelak_metrics_v3.unique_events(day,kind,listing_id,event,account_hash) WHERE account_hash IS NOT NULL;
CREATE TABLE pelak_metrics_v3.daily(
 day date NOT NULL, kind text NOT NULL CHECK(kind IN ('vehicle','category','storefront','showroom')),
 listing_id uuid NOT NULL,
 impressions bigint NOT NULL DEFAULT 0 CHECK(impressions>=0),
 details bigint NOT NULL DEFAULT 0 CHECK(details>=0),
 PRIMARY KEY(day,kind,listing_id)
);
CREATE INDEX metrics_v3_daily_entity_day ON pelak_metrics_v3.daily(kind,listing_id,day);
CREATE TABLE pelak_metrics_v3.settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),salt uuid NOT NULL DEFAULT gen_random_uuid(),tracking_started_at timestamptz NOT NULL DEFAULT now());
INSERT INTO pelak_metrics_v3.settings(singleton) VALUES(true);
ALTER TABLE pelak_metrics_v3.settings ENABLE ROW LEVEL SECURITY;
CREATE TABLE pelak_metrics_v3.actor_budget(day date NOT NULL, actor_hash text NOT NULL, calls integer NOT NULL CHECK(calls<=3000), PRIMARY KEY(day,actor_hash));
ALTER TABLE pelak_metrics_v3.unique_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_metrics_v3.daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_metrics_v3.actor_budget ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA pelak_metrics_v3 FROM PUBLIC,anon,authenticated;

-- Showroom public slug is exposed, not the underlying user ID. Stable surrogate derives from slug.
-- The showroom directory's same visibility predicate handles existing free and legacy paid profiles.
CREATE VIEW pelak_metrics_v3.catalog AS
SELECT 'vehicle'::text kind,l.id listing_id,'auto'::text category,l.title::text title,l.city::text city,
       l.listing_status::text listing_status,l.created_at,l.user_id owner_id,
       (l.listing_status='published' AND (l.expires_at IS NULL OR l.expires_at>now())) visible,
       concat_ws(' ',l.title,l.make,l.model) search_text
FROM public.listings l
UNION ALL
SELECT 'category',d.id,d.category,d.title,d.city,d.status,d.created_at,d.owner_id,
       p.id IS NOT NULL AND (p.expires_at IS NULL OR p.expires_at>now()),d.title
FROM public.pelak_category_listing_drafts d LEFT JOIN public.pelak_category_public_listings p ON p.id=d.id
UNION ALL
SELECT 'storefront',d.id,d.category,d.name,d.city,d.status,d.created_at,d.owner_id,
       p.id IS NOT NULL,d.name
FROM public.pelak_storefront_drafts d LEFT JOIN public.pelak_public_category_storefronts p ON p.id=d.id
UNION ALL
SELECT 'showroom',md5('pelak-showroom:'||p.slug)::uuid,'showroom',p.business_name,p.city,p.status,
       coalesce(p.updated_at,'1970-01-01'::timestamptz),p.user_id,
       nullif(btrim(p.slug),'') IS NOT NULL AND p.status IN ('pending','approved')
       AND (p.free_profile_public OR (p.status='approved' AND EXISTS (
         SELECT 1 FROM public.pelak_dealer_subscriptions s JOIN public.admin_roles a ON a.user_id=s.payment_verified_by AND a.role='super_admin'
         WHERE s.dealer_id=p.user_id AND s.status='active' AND s.plan IN ('pro','vip') AND s.paid_amount>0 AND s.starts_at<=now() AND s.ends_at>now()
       ))), p.business_name
FROM public.pelak_dealer_profiles p WHERE nullif(btrim(p.slug),'') IS NOT NULL;
REVOKE ALL ON pelak_metrics_v3.catalog FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.pelak_metrics_v3_record_batch(p_events jsonb,p_visitor uuid,p_source text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_uid uuid:=auth.uid(); v_day date:=(now() AT TIME ZONE 'Asia/Tehran')::date;
 bh text; ah text; secret uuid; actor text; e jsonb; k text; ev text; id uuid; own uuid; a text; b text; n integer:=0;
BEGIN
 IF jsonb_typeof(p_events) IS DISTINCT FROM 'array' OR p_source IS NULL OR p_source NOT IN ('web_ir','web_com','ios_pwa','other_pwa','android') THEN
   RETURN jsonb_build_object('accepted',0);
 END IF;
 IF jsonb_array_length(p_events)>50 OR octet_length(p_events::text)>24000 OR (v_uid IS NULL AND p_visitor IS NULL) THEN
   RETURN jsonb_build_object('accepted',0);
 END IF;
 -- Lock identities in deterministic order to make guest->account reconciliation atomic.
 SELECT salt INTO secret FROM pelak_metrics_v3.settings WHERE singleton;
 bh:=CASE WHEN p_visitor IS NOT NULL THEN encode(sha256(convert_to(secret||':browser:'||v_day||':'||p_visitor,'UTF8')),'hex') END;
 ah:=CASE WHEN v_uid IS NOT NULL THEN encode(sha256(convert_to(secret||':account:'||v_day||':'||v_uid,'UTF8')),'hex') END;
 actor:=coalesce(ah,bh);
 PERFORM pg_advisory_xact_lock(hashtextextended(least(coalesce(ah,bh),coalesce(bh,ah)),0));
 IF ah IS NOT NULL AND bh IS NOT NULL AND ah<>bh THEN
   PERFORM pg_advisory_xact_lock(hashtextextended(greatest(ah,bh),0));
 END IF;
 INSERT INTO pelak_metrics_v3.actor_budget(day,actor_hash,calls) VALUES(v_day,actor,jsonb_array_length(p_events))
 ON CONFLICT(day,actor_hash) DO UPDATE SET calls=actor_budget.calls+excluded.calls
 WHERE actor_budget.calls+excluded.calls<=3000;
 IF NOT FOUND THEN RETURN jsonb_build_object('accepted',0,'limited',true); END IF;
 -- Sort entities consistently to avoid competing aggregate-row locks.
 FOR e IN SELECT value FROM jsonb_array_elements(p_events) ORDER BY value->>'kind',coalesce(value->>'listing_id',value->>'slug'),value->>'event' LOOP
   k:=e->>'kind'; ev:=e->>'event'; id:=null; own:=null;
   IF k IS NULL OR k NOT IN ('vehicle','category','storefront','showroom') OR ev IS NULL OR ev NOT IN ('impression','detail') THEN CONTINUE; END IF;
   IF k='showroom' THEN
     IF length(coalesce(e->>'slug','')) NOT BETWEEN 1 AND 160 THEN CONTINUE; END IF;
     id:=md5('pelak-showroom:'||(e->>'slug'))::uuid;
     SELECT p.user_id INTO own FROM public.pelak_dealer_profiles p
     WHERE p.slug=e->>'slug' AND p.status IN ('pending','approved') AND (p.free_profile_public OR (p.status='approved' AND EXISTS (
       SELECT 1 FROM public.pelak_dealer_subscriptions s JOIN public.admin_roles a ON a.user_id=s.payment_verified_by AND a.role='super_admin'
       WHERE s.dealer_id=p.user_id AND s.status='active' AND s.plan IN ('pro','vip') AND s.paid_amount>0 AND s.starts_at<=now() AND s.ends_at>now()
     )));
   ELSE
     IF coalesce(e->>'listing_id','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN CONTINUE; END IF;
     id:=(e->>'listing_id')::uuid;
     SELECT c.owner_id INTO own FROM pelak_metrics_v3.catalog c WHERE c.kind=k AND c.listing_id=id AND c.visible;
   END IF;
   IF own IS NULL THEN CONTINUE; END IF;
   -- A browser view and its authenticated view represent the same unique daily event.
   SELECT x.actor_hash INTO a FROM pelak_metrics_v3.unique_events x
    WHERE x.day=v_day AND x.kind=k AND x.listing_id=id AND x.event=ev AND x.account_hash=ah;
   SELECT x.actor_hash INTO b FROM pelak_metrics_v3.unique_events x
    WHERE x.day=v_day AND x.kind=k AND x.listing_id=id AND x.event=ev AND x.browser_hash=bh;
   IF own=v_uid THEN
     -- Remove only an anonymous event from this browser, never another authenticated account's event.
     IF b IS NOT NULL THEN
       DELETE FROM pelak_metrics_v3.unique_events x WHERE x.day=v_day AND x.kind=k AND x.listing_id=id AND x.event=ev AND x.actor_hash=b AND x.account_hash IS NULL;
       IF FOUND THEN UPDATE pelak_metrics_v3.daily d SET impressions=impressions-(ev='impression')::int,details=details-(ev='detail')::int WHERE d.day=v_day AND d.kind=k AND d.listing_id=id; END IF;
     END IF;
     CONTINUE;
   END IF;
   IF a IS NOT NULL THEN
     IF b IS NOT NULL AND b<>a THEN
       DELETE FROM pelak_metrics_v3.unique_events x WHERE x.day=v_day AND x.kind=k AND x.listing_id=id AND x.event=ev AND x.actor_hash=b AND x.account_hash IS NULL;
       IF FOUND THEN UPDATE pelak_metrics_v3.daily d SET impressions=impressions-(ev='impression')::int, details=details-(ev='detail')::int WHERE d.day=v_day AND d.kind=k AND d.listing_id=id; END IF;
     END IF;
     CONTINUE;
   END IF;
   IF b IS NOT NULL THEN
     IF ah IS NOT NULL THEN
       UPDATE pelak_metrics_v3.unique_events x SET account_hash=ah WHERE x.day=v_day AND x.kind=k AND x.listing_id=id AND x.event=ev AND x.actor_hash=b AND x.account_hash IS NULL;
     END IF;
     CONTINUE;
   END IF;
   INSERT INTO pelak_metrics_v3.unique_events(day,kind,listing_id,event,actor_hash,browser_hash,account_hash,source)
   VALUES(v_day,k,id,ev,actor,bh,ah,p_source) ON CONFLICT DO NOTHING;
   IF FOUND THEN
     INSERT INTO pelak_metrics_v3.daily(day,kind,listing_id,impressions,details)
     VALUES(v_day,k,id,(ev='impression')::int,(ev='detail')::int)
     ON CONFLICT(day,kind,listing_id) DO UPDATE SET impressions=daily.impressions+excluded.impressions,details=daily.details+excluded.details;
     n:=n+1;
   END IF;
 END LOOP;
 RETURN jsonb_build_object('accepted',n);
END $$;
REVOKE ALL ON FUNCTION public.pelak_metrics_v3_record_batch(jsonb,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_metrics_v3_record_batch(jsonb,uuid,text) TO anon,authenticated;

-- Reporting uses summarized daily counts, not raw visitor-event records.
-- Legacy site/ad visits remain separately labeled; authenticated owner legacy views are distinct.
CREATE FUNCTION pelak_metrics_v3.report(p_days integer,p_category text,p_city text,p_search text,p_sort text,p_after jsonb,p_limit integer,p_owner uuid,p_kind text,p_listing_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
WITH cfg AS (
 SELECT (now() AT TIME ZONE 'Asia/Tehran')::date today, least(greatest(coalesce(p_days,30),1),90) days,
 least(greatest(coalesce(p_limit,20),1),50) lim,
 CASE WHEN p_sort IN ('impressions','details','newest','details_asc','impressions_asc') THEN p_sort ELSE 'details' END sort,
 left(btrim(coalesce(p_category,'')),80) cat,left(btrim(coalesce(p_city,'')),80) city,left(btrim(coalesce(p_search,'')),80) term
), entities AS MATERIALIZED (
 SELECT c.* FROM pelak_metrics_v3.catalog c CROSS JOIN cfg
 WHERE (p_owner IS NULL OR c.owner_id=p_owner)
 AND (p_listing_id IS NULL OR (c.kind=p_kind AND c.listing_id=p_listing_id))
 AND (cfg.cat='' OR c.category=cfg.cat OR c.kind=cfg.cat)
 AND (cfg.city='' OR c.city=cfg.city)
 AND (cfg.term='' OR strpos(lower(coalesce(c.search_text,'')),lower(cfg.term))>0)
), agg AS MATERIALIZED (
 SELECT d.kind,d.listing_id,sum(d.impressions)::bigint impressions,sum(d.details)::bigint details
 FROM pelak_metrics_v3.daily d JOIN entities e USING(kind,listing_id) CROSS JOIN cfg
 WHERE d.day BETWEEN cfg.today-cfg.days+1 AND cfg.today GROUP BY d.kind,d.listing_id
), legacy_by_day AS MATERIALIZED (
 -- Date-bounded, one scan and aggregation. Do not perform a raw legacy visit
 -- index scan per entity: its leading key is visit_day, not listing_id.
 SELECT v.visit_day AS day,v.listing_id,count(*)::bigint n
 FROM public.pelak_analytics_visits v CROSS JOIN cfg
 WHERE v.visit_day BETWEEN cfg.today-cfg.days+1 AND cfg.today
 AND (p_listing_id IS NULL OR (p_kind='vehicle' AND v.listing_id=p_listing_id))
 GROUP BY v.visit_day,v.listing_id
), legacy AS MATERIALIZED (
 SELECT v.listing_id,sum(v.n)::bigint n FROM legacy_by_day v
 WHERE v.listing_id IS NOT NULL GROUP BY v.listing_id
), rowset AS MATERIALIZED (
 SELECT e.kind,e.listing_id,e.category,e.title,e.city,e.listing_status,e.created_at,
 coalesce(a.impressions,0) impressions,coalesce(a.details,0) details,coalesce(l.n,0) legacy_views,
 CASE cfg.sort WHEN 'impressions' THEN coalesce(a.impressions,0) WHEN 'details' THEN coalesce(a.details,0)
 WHEN 'impressions_asc' THEN -coalesce(a.impressions,0) WHEN 'details_asc' THEN -coalesce(a.details,0) ELSE 0 END score
 FROM entities e LEFT JOIN agg a USING(kind,listing_id) LEFT JOIN legacy l ON e.kind='vehicle' AND l.listing_id=e.listing_id CROSS JOIN cfg
), page AS MATERIALIZED (
 SELECT r.* FROM rowset r
 WHERE p_after IS NULL OR (r.score,r.created_at,r.listing_id,r.kind) <
 (CASE WHEN coalesce(p_after->>'score','') ~ '^-?[0-9]{1,18}$' THEN (p_after->>'score')::bigint END,
 CASE WHEN pg_input_is_valid(p_after->>'created_at','timestamptz') THEN (p_after->>'created_at')::timestamptz END,
 CASE WHEN pg_input_is_valid(p_after->>'listing_id','uuid') THEN (p_after->>'listing_id')::uuid END,p_after->>'kind')
 ORDER BY score DESC,created_at DESC,listing_id DESC,kind DESC LIMIT (SELECT lim+1 FROM cfg)
), shown AS (
 SELECT * FROM page ORDER BY score DESC,created_at DESC,listing_id DESC,kind DESC LIMIT (SELECT lim FROM cfg)
), fresh_trend AS (
 SELECT d.day,sum(d.impressions)::bigint impressions,sum(d.details)::bigint details
 FROM pelak_metrics_v3.daily d JOIN entities e USING(kind,listing_id) CROSS JOIN cfg
 WHERE d.day BETWEEN cfg.today-cfg.days+1 AND cfg.today GROUP BY d.day
), old_trend AS (
 SELECT v.day,coalesce(sum(v.n) FILTER(WHERE v.listing_id IS NULL),0)::bigint site_views,
 coalesce(sum(v.n) FILTER(WHERE v.listing_id IS NOT NULL),0)::bigint listing_views
 FROM legacy_by_day v LEFT JOIN entities e ON e.kind='vehicle' AND e.listing_id=v.listing_id
 WHERE ((v.listing_id IS NULL AND p_owner IS NULL AND p_listing_id IS NULL) OR e.listing_id IS NOT NULL) GROUP BY v.day
), days AS (
 SELECT (cfg.today-i)::date AS day FROM cfg CROSS JOIN LATERAL generate_series(0,cfg.days-1) i
)
SELECT jsonb_build_object(
 'tracking_started_at',(SELECT tracking_started_at FROM pelak_metrics_v3.settings WHERE singleton),
 'summary',(SELECT jsonb_build_object('listing_total',count(*),'impressions',coalesce(sum(impressions),0),'details',coalesce(sum(details),0),
 'legacy_listing_views',coalesce(sum(legacy_views),0),'legacy_site_views',(SELECT coalesce(sum(site_views),0) FROM old_trend)) FROM rowset),
 'trend',(SELECT coalesce(jsonb_agg(jsonb_build_object('day',d.day,'impressions',coalesce(f.impressions,0),'details',coalesce(f.details,0),
 'legacy_site_views',coalesce(o.site_views,0),'legacy_listing_views',coalesce(o.listing_views,0)) ORDER BY d.day),'[]') FROM days d LEFT JOIN fresh_trend f USING(day) LEFT JOIN old_trend o USING(day)),
 'categories',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.listing_total DESC,x.category),'[]') FROM
   (SELECT category,count(*) listing_total,sum(impressions) impressions,sum(details) details FROM rowset GROUP BY category) x),
 'cities',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.listing_total DESC,x.city),'[]') FROM
   (SELECT coalesce(city,'') city,count(*) listing_total,sum(impressions) impressions,sum(details) details FROM rowset GROUP BY coalesce(city,'') ORDER BY count(*) DESC,coalesce(city,'') LIMIT 100) x),
 'rows',(SELECT coalesce(jsonb_agg(to_jsonb(s) - 'score' ORDER BY score DESC,created_at DESC,listing_id DESC,kind DESC),'[]') FROM shown s),
 'cursor',CASE WHEN (SELECT count(*) FROM page)>(SELECT lim FROM cfg) THEN
   (SELECT jsonb_build_object('score',score,'created_at',created_at,'listing_id',listing_id,'kind',kind) FROM shown ORDER BY score,created_at,listing_id,kind LIMIT 1) ELSE NULL END,
 'legacy_owner_views',CASE WHEN p_owner IS NOT NULL THEN
   (SELECT count(*) FROM (SELECT d.listing_id,d.day FROM pelak_listing_metrics.daily_views d UNION ALL SELECT g.listing_id,g.day FROM pelak_listing_metrics.guest_views g) v JOIN entities e ON e.kind='vehicle' AND e.listing_id=v.listing_id CROSS JOIN cfg WHERE v.day BETWEEN cfg.today-cfg.days+1 AND cfg.today) ELSE NULL END
);
$$;
REVOKE ALL ON FUNCTION pelak_metrics_v3.report(integer,text,text,text,text,jsonb,integer,uuid,text,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.pelak_metrics_v3_admin_report(p_days integer DEFAULT 30,p_category text DEFAULT '',p_city text DEFAULT '',p_search text DEFAULT '',p_sort text DEFAULT 'details',p_after jsonb DEFAULT NULL,p_limit integer DEFAULT 20,p_kind text DEFAULT NULL,p_listing_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.admin_roles a WHERE a.user_id=auth.uid() AND a.role='super_admin') THEN RAISE insufficient_privilege; END IF;
 IF (p_kind IS NULL) <> (p_listing_id IS NULL) OR (p_kind IS NOT NULL AND p_kind NOT IN ('vehicle','category','storefront','showroom')) THEN RAISE invalid_parameter_value; END IF;
 RETURN pelak_metrics_v3.report(p_days,p_category,p_city,p_search,p_sort,p_after,p_limit,NULL,p_kind,p_listing_id);
END $$;
CREATE FUNCTION public.pelak_metrics_v3_owner_report(p_days integer DEFAULT 30,p_after jsonb DEFAULT NULL,p_limit integer DEFAULT 20,p_kind text DEFAULT NULL,p_listing_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
 IF (p_kind IS NULL) <> (p_listing_id IS NULL) OR (p_kind IS NOT NULL AND p_kind NOT IN ('vehicle','category','storefront','showroom')) THEN RAISE invalid_parameter_value; END IF;
 RETURN pelak_metrics_v3.report(p_days,'','','','details',p_after,p_limit,auth.uid(),p_kind,p_listing_id);
END $$;
REVOKE ALL ON FUNCTION public.pelak_metrics_v3_admin_report(integer,text,text,text,text,jsonb,integer,text,uuid),public.pelak_metrics_v3_owner_report(integer,jsonb,integer,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_metrics_v3_admin_report(integer,text,text,text,text,jsonb,integer,text,uuid),public.pelak_metrics_v3_owner_report(integer,jsonb,integer,text,uuid) TO authenticated;

-- Optional maintenance hook, not automatically scheduled. No access for app clients.
CREATE FUNCTION pelak_metrics_v3.prune_dedupe() RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE removed bigint;
BEGIN
 DELETE FROM pelak_metrics_v3.unique_events WHERE day<(now() AT TIME ZONE 'Asia/Tehran')::date-2;
 GET DIAGNOSTICS removed=ROW_COUNT;
 DELETE FROM pelak_metrics_v3.actor_budget WHERE day<(now() AT TIME ZONE 'Asia/Tehran')::date-2;
 RETURN removed;
END $$;
REVOKE ALL ON FUNCTION pelak_metrics_v3.prune_dedupe() FROM PUBLIC,anon,authenticated;
COMMIT;
