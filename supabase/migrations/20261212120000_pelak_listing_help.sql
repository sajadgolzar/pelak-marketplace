-- Quarantined first-party listing help signals. No form contents, phone, IP, device or guest identifiers.
create table pelak_operations.listing_help_attempt (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 attempt_id uuid not null unique default gen_random_uuid(),
 opened_at timestamptz not null default now(),
 last_active_at timestamptz not null default now(),
 draft_id uuid references public.listings(id) on delete cascade,
 dismissed_at timestamptz
);
alter table pelak_operations.listing_help_attempt enable row level security;
revoke all on pelak_operations.listing_help_attempt from public, anon, authenticated;

create function public.pelak_listing_help_open()
returns uuid language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); token uuid;
begin
 if uid is null then raise insufficient_privilege; end if;
 insert into pelak_operations.listing_help_attempt as a(owner_id) values(uid)
 on conflict(owner_id) do update set
  attempt_id=case when a.draft_id is not null or a.last_active_at<now()-interval '1 hour' then excluded.attempt_id else a.attempt_id end,
  opened_at=case when a.draft_id is not null or a.last_active_at<now()-interval '1 hour' then excluded.opened_at else a.opened_at end,
  dismissed_at=case when a.draft_id is not null or a.last_active_at<now()-interval '1 hour' then null else a.dismissed_at end,
  last_active_at=now(), draft_id=null
 returning attempt_id into token;
 return token;
end;
$$;

create function public.pelak_listing_help_touch(p_attempt uuid, p_saved_draft uuid default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
 if uid is null then raise insufficient_privilege; end if;
 if p_saved_draft is not null and not exists(
  select 1 from public.listings l where l.id=p_saved_draft and l.user_id=uid and l.listing_status='draft'
 ) then return; end if;
 update pelak_operations.listing_help_attempt a
 set last_active_at=now(), draft_id=coalesce(p_saved_draft,a.draft_id)
 where a.owner_id=uid and a.attempt_id=p_attempt and a.dismissed_at is null
   and (p_saved_draft is not null or (a.draft_id is null and a.last_active_at<=now()-interval '1 minute'));
end;
$$;

create function pelak_operations.finish_listing_help()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
 delete from pelak_operations.listing_help_attempt a
 where a.owner_id=new.user_id and (a.draft_id=new.listing_id or (a.draft_id is null and a.opened_at<=new.submitted_at));
 return new;
end;
$$;
create trigger pelak_listing_help_on_submission after insert on public.pelak_listing_submissions
for each row execute function pelak_operations.finish_listing_help();

-- Authoritative review queue suppresses attempts superseded by a real same-owner submission,
-- even when the device had closed before recording its link to a saved draft.
create view pelak_operations.listing_help_waiting as
select a.attempt_id, a.owner_id, a.last_active_at, a.draft_id
from pelak_operations.listing_help_attempt a
where a.dismissed_at is null
  and a.last_active_at<=now()-interval '1 hour'
  and a.last_active_at>now()-interval '7 days'
  and (a.draft_id is null or exists(select 1 from public.listings d where d.id=a.draft_id and d.user_id=a.owner_id and d.listing_status='draft'))
  and not exists(
   select 1 from public.pelak_listing_submissions s
   where s.user_id=a.owner_id and s.submitted_at>=a.opened_at
    and (a.draft_id is null or s.listing_id=a.draft_id)
  );
revoke all on pelak_operations.listing_help_waiting from public, anon, authenticated;

create function public.pelak_listing_help_queue()
returns table(attempt_id uuid,last_active_at timestamptz,has_draft boolean,can_contact boolean)
language plpgsql security definer set search_path = ''
as $$
begin
 if public.pelak_my_admin_role()::text is distinct from 'super_admin' then raise insufficient_privilege; end if;
 return query select w.attempt_id,w.last_active_at,w.draft_id is not null,
  (u.email_confirmed_at is not null and coalesce(u.email,'') ~ '^[^[:space:]@]+@[^[:space:]@]+$')
 from pelak_operations.listing_help_waiting w
 join auth.users u on u.id=w.owner_id
 order by w.last_active_at desc limit 50;
end;
$$;

create function public.pelak_listing_help_contact(p_attempt uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare address text;
begin
 if public.pelak_my_admin_role()::text is distinct from 'super_admin' then raise insufficient_privilege; end if;
 select u.email into address from pelak_operations.listing_help_waiting w join auth.users u on u.id=w.owner_id
 where w.attempt_id=p_attempt and u.email_confirmed_at is not null
 and coalesce(u.email,'') ~ '^[^[:space:]@]+@[^[:space:]@]+$';
 return address;
end;
$$;

create function public.pelak_listing_help_dismiss(p_attempt uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
 if public.pelak_my_admin_role()::text is distinct from 'super_admin' then raise insufficient_privilege; end if;
 update pelak_operations.listing_help_attempt a set dismissed_at=now()
 where a.attempt_id=p_attempt and exists(select from pelak_operations.listing_help_waiting w where w.attempt_id=p_attempt);
end;
$$;

revoke all on function public.pelak_listing_help_open(), public.pelak_listing_help_touch(uuid,uuid),
 public.pelak_listing_help_queue(), public.pelak_listing_help_contact(uuid), public.pelak_listing_help_dismiss(uuid),
 pelak_operations.finish_listing_help() from public, anon, authenticated;
grant execute on function public.pelak_listing_help_open(), public.pelak_listing_help_touch(uuid,uuid),
 public.pelak_listing_help_queue(), public.pelak_listing_help_contact(uuid), public.pelak_listing_help_dismiss(uuid) to authenticated;

-- Require pg_cron rather than silently retain expired tracking rows. Supabase supports
-- enabling this extension in advance if this staged migration's prerequisites are absent.
do $$
begin
 if not exists(select 1 from pg_extension where extname='pg_cron') then
  raise exception 'Listing help requires pg_cron for seven-day data retention';
 end if;
 perform cron.schedule('pelak-listing-help-expiry','15 * * * *',
  'delete from pelak_operations.listing_help_attempt where last_active_at<=now()-interval ''7 days''');
end;
$$;
