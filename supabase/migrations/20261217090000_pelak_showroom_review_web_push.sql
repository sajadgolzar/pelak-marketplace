-- New pending showroom registrations only. No backfill and no Android push.
begin;
alter table public.pelak_push_events
  add constraint pelak_push_events_kind_showroom_check check
  (kind in ('new_draft','listing_message','support_message','radar_new_listing','radar_price_drop','new_showroom_review')) not valid;
alter table public.pelak_push_events validate constraint pelak_push_events_kind_showroom_check;
alter table public.pelak_push_events drop constraint pelak_push_events_kind_radar_check;

create or replace function public.pelak_android_enqueue_from_push()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.recipient_id is not null and new.kind is distinct from 'new_showroom_review' then
    insert into public.pelak_android_push_outbox(recipient_id,kind,source_id)
    values(new.recipient_id,left(coalesce(new.kind,'general'),80),new.source_id);
  end if;
  return new;
end;
$$;

create function public.pelak_push_on_new_showroom_review()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  registration_id uuid := pg_catalog.gen_random_uuid();
begin
  if new.status = 'pending' then
    insert into public.pelak_push_events(recipient_id,kind,source_id)
    select a.user_id,'new_showroom_review',registration_id
    from public.admin_roles a
    where a.role='super_admin' and a.user_id is distinct from new.user_id
    on conflict(recipient_id,kind,source_id) do nothing;
  end if;
  return new;
exception when others then
  -- A notification failure must not stop a showroom registering.
  raise warning 'Showroom review notification queue failed: %', SQLSTATE;
  return new;
end;
$$;
revoke all on function public.pelak_push_on_new_showroom_review() from public, anon, authenticated;
create trigger pelak_push_new_showroom_review after insert on public.pelak_dealer_profiles
  for each row execute function public.pelak_push_on_new_showroom_review();
commit;
