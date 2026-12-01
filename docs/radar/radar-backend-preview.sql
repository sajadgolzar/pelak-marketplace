-- PELAK Radar v2 preview. Review and test before deploying. Not a live migration.
begin;
create schema if not exists pelak_radar_private;
revoke all on schema pelak_radar_private from public, anon, authenticated;
grant usage on schema pelak_radar_private to service_role;

create table public.pelak_radar_rules (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 make text not null default '' check (char_length(make)<=80),
 model text not null default '' check (char_length(model)<=80),
 city text not null default '' check (char_length(city)<=80),
 max_budget_toman bigint check (max_budget_toman between 1 and 1000000000000),
 slot smallint not null default 1 check (slot between 1 and 20),
 unique(user_id,slot),
 active boolean not null default true,
 notify_new boolean not null default true,
 notify_price_drop boolean not null default true,
 created_at timestamptz not null default now(),
 check (notify_new or notify_price_drop)
);
alter table public.pelak_radar_rules enable row level security;
revoke all on public.pelak_radar_rules from public, anon, authenticated;
grant select, delete on public.pelak_radar_rules to authenticated;
grant insert(make,model,city,max_budget_toman,slot,active,notify_new,notify_price_drop)
 on public.pelak_radar_rules to authenticated;
grant update(make,model,city,max_budget_toman,active,notify_new,notify_price_drop)
 on public.pelak_radar_rules to authenticated;
grant select on public.pelak_radar_rules to service_role;
create policy radar_rules_select on public.pelak_radar_rules for select to authenticated using ((select auth.uid())=user_id);
create policy radar_rules_insert on public.pelak_radar_rules for insert to authenticated with check ((select auth.uid())=user_id);
create policy radar_rules_update on public.pelak_radar_rules for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy radar_rules_delete on public.pelak_radar_rules for delete to authenticated using ((select auth.uid())=user_id);
create index radar_rules_owner_idx on public.pelak_radar_rules(user_id);
create index radar_rules_active_idx on public.pelak_radar_rules(id) where active;

create table public.pelak_radar_alerts (
 id uuid primary key default gen_random_uuid(),
 radar_id uuid not null references public.pelak_radar_rules(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 source text not null default 'pelak' check (source='pelak'),
 listing_id uuid not null,
 kind text not null check (kind in ('new_listing','price_drop')),
 old_price numeric,
 new_price numeric,
 currency text,
 observed_at timestamptz not null,
 read_at timestamptz,
 unique(radar_id,source,listing_id,kind,observed_at)
);
alter table public.pelak_radar_alerts enable row level security;
revoke all on public.pelak_radar_alerts from public, anon, authenticated;
grant select on public.pelak_radar_alerts to authenticated;
grant update(read_at) on public.pelak_radar_alerts to authenticated;
grant select,insert,delete on public.pelak_radar_alerts to service_role;
create policy radar_alerts_select on public.pelak_radar_alerts for select to authenticated using ((select auth.uid())=user_id);
create policy radar_alerts_read on public.pelak_radar_alerts for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create index radar_alerts_inbox_idx on public.pelak_radar_alerts(user_id,observed_at desc);

create table pelak_radar_private.snapshot (
 listing_id uuid primary key,
 price numeric,
 currency text,
 negotiable boolean,
 published_at timestamptz
);
create table pelak_radar_private.scan_state (
 singleton boolean primary key default true check(singleton),
 initialized boolean not null default false
);
insert into pelak_radar_private.scan_state(singleton) values(true);
alter table pelak_radar_private.snapshot enable row level security;
alter table pelak_radar_private.scan_state enable row level security;
revoke all on pelak_radar_private.snapshot,pelak_radar_private.scan_state from public,anon,authenticated;
grant select,insert,update,delete on pelak_radar_private.snapshot,pelak_radar_private.scan_state to service_role;

create function pelak_radar_private.normalize(t text) returns text
language sql immutable strict security invoker set search_path='' as $$
 select lower(btrim(regexp_replace(translate(t,'يكى۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','یکی01234567890123456789'),'[[:space:]]+',' ','g')))
$$;
revoke all on function pelak_radar_private.normalize(text) from public,anon,authenticated;
grant execute on function pelak_radar_private.normalize(text) to service_role;

-- Called by a trusted server/cron only. Initial scan establishes baseline without alerts.
-- Snapshot-based detection: intermediate changes between scans can be missed.
create function public.pelak_radar_scan() returns integer
language plpgsql security invoker set search_path='' as $$
declare initialized_before boolean; inserted_count integer:=0; scan_time timestamptz:=clock_timestamp();
begin
 if not pg_try_advisory_xact_lock(82731411) then return 0; end if;
 select initialized into initialized_before from pelak_radar_private.scan_state where singleton;
 -- Single snapshot of the active listing population for this scan.
 create temporary table pelak_radar_scan_rows on commit drop as
 select id,make,model,city,price,currency,coalesce(price_negotiable,false) as negotiable,published_at,updated_at
 from public.listings where listing_status='published' and (expires_at is null or expires_at>scan_time);
 if initialized_before then
  insert into public.pelak_radar_alerts(radar_id,user_id,listing_id,kind,old_price,new_price,currency,observed_at)
  select r.id,r.user_id,l.id,
   case when s.listing_id is null or l.published_at is distinct from s.published_at then 'new_listing' else 'price_drop' end,
   case when s.listing_id is not null and l.published_at is not distinct from s.published_at then s.price end,
   l.price,l.currency,scan_time
  from pg_temp.pelak_radar_scan_rows l
  left join pelak_radar_private.snapshot s on s.listing_id=l.id
  join public.pelak_radar_rules r on r.active
   and (r.make='' or strpos(pelak_radar_private.normalize(coalesce(l.make,'')),pelak_radar_private.normalize(r.make))>0)
   and (r.model='' or strpos(pelak_radar_private.normalize(coalesce(l.model,'')),pelak_radar_private.normalize(r.model))>0)
   and (r.city='' or strpos(pelak_radar_private.normalize(coalesce(l.city,'')),pelak_radar_private.normalize(r.city))>0)
   and (r.max_budget_toman is null or (l.currency='IRR' and not l.negotiable and l.price>0 and l.price<=r.max_budget_toman::numeric*10))
  where
   ((s.listing_id is null or l.published_at is distinct from s.published_at)
     and r.notify_new and l.published_at is not null and r.created_at<=l.published_at)
   or
   (s.listing_id is not null and l.published_at is not distinct from s.published_at
     and r.notify_price_drop and l.currency=s.currency and not l.negotiable and not s.negotiable
     and l.price>0 and s.price>l.price and r.created_at<=l.updated_at)
  on conflict do nothing;
  get diagnostics inserted_count = row_count;
 end if;
 insert into pelak_radar_private.snapshot(listing_id,price,currency,negotiable,published_at)
 select id,price,currency,negotiable,published_at from pg_temp.pelak_radar_scan_rows
 on conflict(listing_id) do update set price=excluded.price,currency=excluded.currency,negotiable=excluded.negotiable,published_at=excluded.published_at;
 delete from pelak_radar_private.snapshot s where not exists(select 1 from pg_temp.pelak_radar_scan_rows l where l.id=s.listing_id);
 update pelak_radar_private.scan_state set initialized=true where singleton;
 drop table pg_temp.pelak_radar_scan_rows;
 return inserted_count;
end
$$;
revoke all on function public.pelak_radar_scan() from public,anon,authenticated;
grant execute on function public.pelak_radar_scan() to service_role;
commit;
