-- Aggregate first-party measurement for instrumented Google-referred web tabs.
-- Raw rows contain ONLY a random per-tab token, dates and the furthest phase.
create schema pelak_search_reporting;
revoke all on schema pelak_search_reporting from public;
grant usage on schema pelak_search_reporting to anon, authenticated;

create table pelak_search_reporting.google_sale_sessions(
  day date not null,
  tab uuid not null,
  arrived_at timestamptz not null default statement_timestamp(),
  phase smallint not null default 0 check (phase between 0 and 5),
  primary key(day,tab)
);
alter table pelak_search_reporting.google_sale_sessions enable row level security;
revoke all on table pelak_search_reporting.google_sale_sessions from public, anon, authenticated;

create table pelak_search_reporting.funnel_config(
  singleton boolean primary key default true check(singleton),
  enabled_at timestamptz not null default statement_timestamp()
);
insert into pelak_search_reporting.funnel_config default values;
alter table pelak_search_reporting.funnel_config enable row level security;
revoke all on table pelak_search_reporting.funnel_config from public, anon, authenticated;

create function pelak_search_reporting.record_google_sale(p_tab uuid,p_phase integer,p_listing uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  stamp timestamptz:=statement_timestamp();
  today date:=(stamp at time zone 'Asia/Tehran')::date;
  actor uuid:=auth.uid();
  entry timestamptz;
begin
  if p_tab is null or p_tab::text !~ '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'
     or p_phase is null or p_phase not between 0 and 5 then return false; end if;
  if p_phase=0 then
    if p_listing is not null then return false; end if;
    insert into pelak_search_reporting.google_sale_sessions(day,tab) values(today,p_tab)
    on conflict(day,tab) do nothing;
    return true;
  end if;
  if actor is null or public.pelak_my_admin_role() is not null then return false; end if;
  if p_phase=5 then
    select arrived_at into entry from pelak_search_reporting.google_sale_sessions where day=today and tab=p_tab;
    if not found or p_listing is null or not exists(
      select 1 from public.pelak_listing_submissions s
      where s.listing_id=p_listing and s.user_id=actor
        and s.submitted_at>=greatest(entry,stamp-interval '15 minutes')
        and s.submitted_at<=stamp
    ) then return false; end if;
  elsif p_listing is not null then return false;
  end if;
  update pelak_search_reporting.google_sale_sessions
  set phase=greatest(phase,p_phase)::smallint where day=today and tab=p_tab;
  return found;
end;
$$;
revoke all on function pelak_search_reporting.record_google_sale(uuid,integer,uuid) from public;
grant execute on function pelak_search_reporting.record_google_sale(uuid,integer,uuid) to anon,authenticated;

create function public.pelak_record_google_sale_funnel(p_tab uuid,p_phase integer,p_listing uuid default null)
returns boolean language sql security invoker set search_path='' as $$
  select pelak_search_reporting.record_google_sale(p_tab,p_phase,p_listing);
$$;
revoke all on function public.pelak_record_google_sale_funnel(uuid,integer,uuid) from public;
grant execute on function public.pelak_record_google_sale_funnel(uuid,integer,uuid) to anon,authenticated;

create function pelak_search_reporting.google_sale_totals(p_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  today date:=(statement_timestamp() at time zone 'Asia/Tehran')::date;
  window_days integer:=case when p_days=7 then 7 else 30 end;
  enabled timestamptz;
  result jsonb;
begin
  if auth.uid() is null or public.pelak_my_admin_role() is distinct from 'super_admin'
  then raise insufficient_privilege; end if;
  select enabled_at into enabled from pelak_search_reporting.funnel_config where singleton;
  select jsonb_build_object(
    'since', greatest(today-window_days+1,(enabled at time zone 'Asia/Tehran')::date),
    'arrived', count(*),
    'started', count(*) filter(where phase>=1),
    'submitted', count(*) filter(where phase=5),
    'at_photos', count(*) filter(where phase=1),
    'at_details', count(*) filter(where phase=2),
    'at_price', count(*) filter(where phase=3),
    'at_review', count(*) filter(where phase=4)
  ) into result from pelak_search_reporting.google_sale_sessions
  where day between today-window_days+1 and today;
  return result;
end;
$$;
revoke all on function pelak_search_reporting.google_sale_totals(integer) from public,anon;
grant execute on function pelak_search_reporting.google_sale_totals(integer) to authenticated;

create function public.pelak_google_sale_funnel_report(p_days integer default 30)
returns jsonb language sql stable security invoker set search_path='' as $$
  select pelak_search_reporting.google_sale_totals(p_days);
$$;
revoke all on function public.pelak_google_sale_funnel_report(integer) from public,anon;
grant execute on function public.pelak_google_sale_funnel_report(integer) to authenticated;

-- The report is at most 30 days; remove session tokens outside that window.
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('pelak-google-sale-funnel-retention','17 0 * * *',
      $retention$delete from pelak_search_reporting.google_sale_sessions where day < (now() at time zone 'Asia/Tehran')::date-29$retention$);
  end if;
end;
$$;
NOTIFY pgrst,'reload schema';
