create schema pelak_listing_audit;
revoke all on schema pelak_listing_audit from public, anon, authenticated, service_role;
create table pelak_listing_audit.events (
 event_id bigint generated always as identity primary key,
 listing_id uuid not null,
 owner_id uuid not null,
 actor_id uuid,
 event_type text not null check(event_type in ('INSERT','UPDATE','DELETE')),
 occurred_at timestamptz not null default clock_timestamp(),
 previous_status text,
 new_status text,
 changed_fields text[] not null default '{}',
 legal_hold boolean not null default false
);
alter table pelak_listing_audit.events enable row level security;
revoke all on all tables in schema pelak_listing_audit from public, anon, authenticated, service_role;
revoke all on all sequences in schema pelak_listing_audit from public, anon, authenticated, service_role;
create index pelak_audit_listing_time_idx on pelak_listing_audit.events(listing_id,occurred_at desc);
create index pelak_audit_retention_idx on pelak_listing_audit.events(occurred_at) where not legal_hold;
create function pelak_listing_audit.capture() returns trigger
language plpgsql security definer set search_path = pg_catalog
as $$
declare fields text[] := '{}'; prior jsonb; current_row jsonb;
begin
 if tg_relid <> 'public.listings'::regclass then raise exception 'Unexpected audit source'; end if;
 if tg_op = 'UPDATE' then
  prior := to_jsonb(old); current_row := to_jsonb(new);
  select coalesce(array_agg(k order by k), '{}'::text[]) into fields
  from jsonb_object_keys(current_row) as keys(k)
  where k <> 'updated_at' and prior->k is distinct from current_row->k;
  if cardinality(fields)=0 then return new; end if;
 end if;
 if tg_op = 'DELETE' then
  insert into pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status)
  values(old.id,old.user_id,auth.uid(),tg_op,old.listing_status);
  return old;
 end if;
 insert into pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status,new_status,changed_fields)
 values(new.id,new.user_id,auth.uid(),tg_op,case when tg_op='UPDATE' then old.listing_status end,new.listing_status,fields);
 return new;
end;
$$;
revoke all on function pelak_listing_audit.capture() from public, anon, authenticated, service_role;
create trigger pelak_listing_audit_capture after insert or update or delete on public.listings for each row execute function pelak_listing_audit.capture();
select cron.schedule('pelak-listing-audit-retention-daily','43 3 * * *',$job$delete from pelak_listing_audit.events where not legal_hold and occurred_at < now() - interval '6 months'$job$);
