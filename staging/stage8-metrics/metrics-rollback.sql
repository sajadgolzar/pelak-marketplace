-- Only roll back added code/counter; no old metric records or user records are changed.
BEGIN;
CREATE OR REPLACE FUNCTION public.pelak_analytics_record(p_visitor_key uuid, p_listing_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF p_visitor_key IS NULL THEN RETURN false; END IF;

  IF p_listing_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.listings l
    WHERE l.id = p_listing_id AND l.listing_status = 'published'
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO public.pelak_analytics_visits
    (visitor_key, visit_day, listing_id)
  VALUES
    (p_visitor_key, (now() AT TIME ZONE 'Asia/Tehran')::date, p_listing_id)
  ON CONFLICT DO NOTHING;

  RETURN true;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.pelak_growth_record(p_event text, p_visitor uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into public.pelak_growth_events(event,visitor)
  select p_event,p_visitor
  where p_visitor is not null and p_event in ('ios_guide','ios_launch','android_launch','share_open','share_return')
  on conflict do nothing
$function$
;

CREATE OR REPLACE FUNCTION public.pelak_record_android_download_click(p_visitor_key uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  INSERT INTO public.pelak_android_download_clicks (visitor_key)
  SELECT p_visitor_key WHERE p_visitor_key IS NOT NULL
  ON CONFLICT DO NOTHING;
$function$
;

CREATE OR REPLACE FUNCTION public.pelak_record_listing_view(p_listing uuid, p_visitor uuid, p_source text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid(); v_day date:=(now() at time zone 'Asia/Tehran')::date; v_owner uuid;
begin
 if p_listing is null or p_source is null or p_source not in ('web_ir','web_com','ios_pwa','other_pwa','android') then return false; end if;
 select l.user_id into v_owner from public.listings l where l.id=p_listing and l.listing_status='published';
 if not found then return false; end if;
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
 insert into pelak_listing_metrics.guest_views(listing_id,visitor_id,day,source) values(p_listing,p_visitor,v_day,p_source) on conflict do nothing;
 return found;
end $function$
;

DROP FUNCTION pelak_listing_metrics.acquire_visitor_budget_v1(text,date);
DROP TABLE pelak_listing_metrics.visitor_budget_v1;
COMMIT;
