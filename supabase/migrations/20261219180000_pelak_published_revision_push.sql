-- Notify publication staff when a seller submits an edit to a live listing.
-- No backfill: only new transitions into pending generate notifications.
begin;

alter table public.pelak_push_events
  drop constraint if exists pelak_push_events_kind_showroom_check;

alter table public.pelak_push_events
  add constraint pelak_push_events_kind_revision_check
  check (kind in (
    'new_draft',
    'listing_message',
    'support_message',
    'radar_new_listing',
    'radar_price_drop',
    'new_showroom_review',
    'listing_revision_request'
  )) not valid;

alter table public.pelak_push_events
  validate constraint pelak_push_events_kind_revision_check;

create or replace function public.pelak_push_on_published_listing_revision()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.status = 'pending'
     and old.status is distinct from new.status
     and new.review_token is not null then
    insert into public.pelak_push_events(recipient_id, kind, source_id)
    select a.user_id, 'listing_revision_request', new.review_token
    from public.admin_roles a
    where a.role in ('super_admin', 'admin')
      and a.user_id is distinct from new.owner_id
    on conflict (recipient_id, kind, source_id) do nothing;
  end if;
  return new;
exception when others then
  -- A push outage must not block a seller from submitting a valid edit.
  raise warning 'Published listing revision notification queue failed: %', SQLSTATE;
  return new;
end;
$$;

revoke all on function public.pelak_push_on_published_listing_revision()
  from public, anon, authenticated;

drop trigger if exists pelak_push_published_listing_revision
  on pelak_operations.published_listing_revisions;

create trigger pelak_push_published_listing_revision
  after update of status on pelak_operations.published_listing_revisions
  for each row
  when (new.status = 'pending' and old.status is distinct from new.status)
  execute function public.pelak_push_on_published_listing_revision();

commit;
