-- STAGE 8 PROTOTYPE ONLY. Requires separately approved production migration.
-- Visitor-key metrics only; keep historical data, auth owner metrics, crawler and API paths.
BEGIN;
CREATE TABLE pelak_listing_metrics.visitor_budget_v1 (
 family text NOT NULL CHECK (family IN ('analytics','growth','downloads','guest_views')),
 day date NOT NULL,
 admitted integer NOT NULL CHECK (admitted >= 0),
 PRIMARY KEY(family,day)
);
ALTER TABLE pelak_listing_metrics.visitor_budget_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE pelak_listing_metrics.visitor_budget_v1 FROM PUBLIC,anon,authenticated;
-- The owner of these SECURITY DEFINER RPCs owns the private counter.
-- Four rows per calendar day; no visitor keys, IPs, user identifiers, user-agent or retention changes.
CREATE FUNCTION pelak_listing_metrics.acquire_visitor_budget_v1(p_family text,p_day date)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
DECLARE lim integer; existing bigint; n integer;
BEGIN
  lim := CASE p_family WHEN 'analytics' THEN 20000 WHEN 'guest_views' THEN 20000 WHEN 'growth' THEN 5000 WHEN 'downloads' THEN 5000 ELSE NULL END;
  IF lim IS NULL OR p_day IS NULL THEN RETURN false; END IF;
  -- Caller must hold the family/day lock; only private owner code can call.
  IF NOT EXISTS(SELECT 1 FROM pelak_listing_metrics.visitor_budget_v1 WHERE family=p_family AND day=p_day) THEN
    CASE p_family
      WHEN 'analytics' THEN SELECT count(*) INTO existing FROM public.pelak_analytics_visits WHERE visit_day=p_day;
      WHEN 'growth' THEN SELECT count(*) INTO existing FROM public.pelak_growth_events WHERE day=p_day;
      WHEN 'downloads' THEN SELECT count(*) INTO existing FROM public.pelak_android_download_clicks WHERE click_day=p_day;
      WHEN 'guest_views' THEN SELECT count(*) INTO existing FROM pelak_listing_metrics.guest_views WHERE day=p_day;
    END CASE;
    INSERT INTO pelak_listing_metrics.visitor_budget_v1(family,day,admitted)
    VALUES(p_family,p_day,least(existing,lim)::integer) ON CONFLICT(family,day) DO NOTHING;
  END IF;
  UPDATE pelak_listing_metrics.visitor_budget_v1 SET admitted=admitted+1
   WHERE family=p_family AND day=p_day AND admitted<lim RETURNING admitted INTO n;
  RETURN FOUND;
END
$f$;
REVOKE ALL ON FUNCTION pelak_listing_metrics.acquire_visitor_budget_v1(text,date) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.pelak_analytics_record(p_visitor_key uuid,p_listing_id uuid DEFAULT NULL::uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE d date:=(now() AT TIME ZONE 'Asia/Tehran')::date;
BEGIN
  IF p_visitor_key IS NULL THEN RETURN false; END IF;
  IF p_listing_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.listings l WHERE l.id=p_listing_id AND l.listing_status='published') THEN RETURN false; END IF;
  -- Split lookup so both existing partial unique indexes can serve duplicate checks.
  IF (p_listing_id IS NULL AND EXISTS(SELECT 1 FROM public.pelak_analytics_visits v WHERE v.visit_day=d AND v.visitor_key=p_visitor_key AND v.listing_id IS NULL))
   OR (p_listing_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.pelak_analytics_visits v WHERE v.visit_day=d AND v.visitor_key=p_visitor_key AND v.listing_id=p_listing_id)) THEN RETURN true; END IF;
  IF EXISTS(SELECT 1 FROM pelak_listing_metrics.visitor_budget_v1 WHERE family='analytics' AND day=d AND admitted>=20000) THEN
    -- An overlapping duplicate may commit between the first lookup and cap check.
    RETURN (p_listing_id IS NULL AND EXISTS(SELECT 1 FROM public.pelak_analytics_visits v WHERE v.visit_day=d AND v.visitor_key=p_visitor_key AND v.listing_id IS NULL))
      OR (p_listing_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.pelak_analytics_visits v WHERE v.visit_day=d AND v.visitor_key=p_visitor_key AND v.listing_id=p_listing_id));
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(80601,d-date '2000-01-01');
  IF (p_listing_id IS NULL AND EXISTS(SELECT 1 FROM public.pelak_analytics_visits v WHERE v.visit_day=d AND v.visitor_key=p_visitor_key AND v.listing_id IS NULL))
   OR (p_listing_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.pelak_analytics_visits v WHERE v.visit_day=d AND v.visitor_key=p_visitor_key AND v.listing_id=p_listing_id)) THEN RETURN true; END IF;
  IF NOT pelak_listing_metrics.acquire_visitor_budget_v1('analytics',d) THEN RETURN false; END IF;
  INSERT INTO public.pelak_analytics_visits(visitor_key,visit_day,listing_id) VALUES(p_visitor_key,d,p_listing_id) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN
    UPDATE pelak_listing_metrics.visitor_budget_v1 SET admitted=admitted-1 WHERE family='analytics' AND day=d;
  END IF;
  RETURN true;
END
$f$;

CREATE OR REPLACE FUNCTION public.pelak_growth_record(p_event text,p_visitor uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE d date:=(now() AT TIME ZONE 'Asia/Tehran')::date;
BEGIN
  IF p_visitor IS NULL OR p_event IS NULL OR p_event NOT IN ('ios_guide','ios_launch','android_launch','share_open','share_return') THEN RETURN; END IF;
  IF EXISTS(SELECT 1 FROM public.pelak_growth_events WHERE event=p_event AND visitor=p_visitor AND day=d) THEN RETURN; END IF;
  IF EXISTS(SELECT 1 FROM pelak_listing_metrics.visitor_budget_v1 WHERE family='growth' AND day=d AND admitted>=5000) THEN RETURN; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(80602,d-date '2000-01-01');
  IF EXISTS(SELECT 1 FROM public.pelak_growth_events WHERE event=p_event AND visitor=p_visitor AND day=d) THEN RETURN; END IF;
  IF NOT pelak_listing_metrics.acquire_visitor_budget_v1('growth',d) THEN RETURN; END IF;
  INSERT INTO public.pelak_growth_events(event,visitor,day) VALUES(p_event,p_visitor,d) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN UPDATE pelak_listing_metrics.visitor_budget_v1 SET admitted=admitted-1 WHERE family='growth' AND day=d; END IF;
END
$f$;

CREATE OR REPLACE FUNCTION public.pelak_record_android_download_click(p_visitor_key uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE d date:=(now() AT TIME ZONE 'Asia/Tehran')::date;
BEGIN
  IF p_visitor_key IS NULL THEN RETURN; END IF;
  IF EXISTS(SELECT 1 FROM public.pelak_android_download_clicks WHERE click_day=d AND visitor_key=p_visitor_key) THEN RETURN; END IF;
  IF EXISTS(SELECT 1 FROM pelak_listing_metrics.visitor_budget_v1 WHERE family='downloads' AND day=d AND admitted>=5000) THEN RETURN; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(80603,d-date '2000-01-01');
  IF EXISTS(SELECT 1 FROM public.pelak_android_download_clicks WHERE click_day=d AND visitor_key=p_visitor_key) THEN RETURN; END IF;
  IF NOT pelak_listing_metrics.acquire_visitor_budget_v1('downloads',d) THEN RETURN; END IF;
  INSERT INTO public.pelak_android_download_clicks(click_day,visitor_key) VALUES(d,p_visitor_key) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN UPDATE pelak_listing_metrics.visitor_budget_v1 SET admitted=admitted-1 WHERE family='downloads' AND day=d; END IF;
END
$f$;

CREATE OR REPLACE FUNCTION public.pelak_record_listing_view(p_listing uuid,p_visitor uuid,p_source text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
declare v_uid uuid:=auth.uid(); v_day date:=(now() at time zone 'Asia/Tehran')::date; v_owner uuid;
begin
 if p_listing is null or p_source is null or p_source not in ('web_ir','web_com','ios_pwa','other_pwa','android') then return false; end if;
 select l.user_id into v_owner from public.listings l where l.id=p_listing and l.listing_status='published';
 if not found then return false; end if;
 -- Preserve authenticated owner metric/reconciliation exactly; it does not use caller-controlled visitor cap.
 if v_uid is not null then
   if p_visitor is not null then
     delete from pelak_listing_metrics.guest_views g where g.listing_id=p_listing and g.visitor_id=p_visitor and g.day=v_day;
   end if;
   if v_owner=v_uid then return false; end if;
   insert into pelak_listing_metrics.daily_views(listing_id,viewer_id,day,source) values(p_listing,v_uid,v_day,p_source)
   on conflict(listing_id,viewer_id,day) do update set source=excluded.source where daily_views.source='legacy';
   return found;
 end if;
 if p_visitor is null then return false; end if;
 if exists(select 1 from pelak_listing_metrics.guest_views where listing_id=p_listing and visitor_id=p_visitor and day=v_day) then return false; end if;
 if exists(select 1 from pelak_listing_metrics.visitor_budget_v1 where family='guest_views' and day=v_day and admitted>=20000) then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(80604,v_day-date '2000-01-01');
 if exists(select 1 from pelak_listing_metrics.guest_views where listing_id=p_listing and visitor_id=p_visitor and day=v_day) then return false; end if;
 if not pelak_listing_metrics.acquire_visitor_budget_v1('guest_views',v_day) then return false; end if;
 insert into pelak_listing_metrics.guest_views(listing_id,visitor_id,day,source) values(p_listing,p_visitor,v_day,p_source) on conflict do nothing;
 if found then return true; end if;
 update pelak_listing_metrics.visitor_budget_v1 set admitted=admitted-1 where family='guest_views' and day=v_day;
 return false;
end
$f$;
-- CREATE OR REPLACE preserves signatures, owners and EXECUTE ACL of all public RPCs.
COMMIT;
