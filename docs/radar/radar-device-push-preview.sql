-- Draft: deploy after radar clients and dispatcher are ready. No existing alert is replayed.
begin;
alter table public.pelak_radar_rules add column notify_device boolean not null default false;
grant insert(notify_device), update(notify_device) on public.pelak_radar_rules to authenticated;

-- Preserve existing event types; new values use the existing webhook and Android outbox.
alter table public.pelak_push_events add constraint pelak_push_events_kind_radar_check
 check (kind in ('new_draft','listing_message','support_message','radar_new_listing','radar_price_drop')) not valid;
alter table public.pelak_push_events validate constraint pelak_push_events_kind_radar_check;
alter table public.pelak_push_events drop constraint pelak_push_events_kind_check;

create function pelak_radar_private.enqueue_device_alert() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.pelak_radar_rules r where r.id=new.radar_id
   and r.user_id=new.user_id and r.active and r.notify_device) then
  -- Same listing event and recipient can match several radars in one scan.
  -- All alerts from that scan have the same observed_at. Deduplicate in the push queue.
  insert into public.pelak_push_events(recipient_id,kind,source_id)
  values(new.user_id,
    case new.kind when 'new_listing' then 'radar_new_listing' else 'radar_price_drop' end,
    md5('pelak-radar:'||new.listing_id::text||':'||new.kind||':'||extract(epoch from new.observed_at)::text)::uuid)
  on conflict (recipient_id,kind,source_id) do nothing;
 end if;
 return new;
end
$$;
revoke all on function pelak_radar_private.enqueue_device_alert() from public,anon,authenticated;
grant execute on function pelak_radar_private.enqueue_device_alert() to service_role;
create trigger pelak_radar_enqueue_device_alert
 after insert on public.pelak_radar_alerts for each row
 execute function pelak_radar_private.enqueue_device_alert();
commit;
