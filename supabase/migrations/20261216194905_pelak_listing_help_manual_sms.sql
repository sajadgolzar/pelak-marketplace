begin;

-- Additive rollout: older web clients retain their email-only queue and contact.
-- The new queue returns eligibility only, never actual contact information.
create function public.pelak_listing_help_queue_v2()
returns table(attempt_id uuid,last_active_at timestamptz,has_draft boolean,can_contact boolean,can_sms boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
 if public.pelak_my_admin_role()::text is distinct from 'super_admin' then raise insufficient_privilege; end if;
 return query
 select w.attempt_id,w.last_active_at,w.draft_id is not null,c.email_ok,
  (not c.email_ok and u.phone_confirmed_at is not null and coalesce(u.phone,'') ~ '^[+]?[1-9][0-9]{7,14}$')
 from pelak_operations.listing_help_waiting w
 join auth.users u on u.id=w.owner_id
 cross join lateral (select (u.email_confirmed_at is not null and
  coalesce(u.email,'') ~ '^[^[:space:]@,;<>?]+@[^[:space:]@,;<>?]+$') as email_ok) c
 order by w.last_active_at desc,w.attempt_id desc limit 50;
end;
$$;

-- An explicitly selected attempt must still be eligible at reveal time.
-- Read directly from the verified Auth account, never from form input.
create function public.pelak_listing_help_sms_contact(p_attempt uuid)
returns text language plpgsql stable security definer set search_path = ''
as $$
declare address text;
begin
 if public.pelak_my_admin_role()::text is distinct from 'super_admin' then raise insufficient_privilege; end if;
 select '+' || ltrim(u.phone,'+') into address
 from pelak_operations.listing_help_waiting w join auth.users u on u.id=w.owner_id
 where w.attempt_id=p_attempt and u.phone_confirmed_at is not null
 and coalesce(u.phone,'') ~ '^[+]?[1-9][0-9]{7,14}$'
 and not (u.email_confirmed_at is not null and coalesce(u.email,'') ~ '^[^[:space:]@,;<>?]+@[^[:space:]@,;<>?]+$');
 return address;
end;
$$;

revoke all on function public.pelak_listing_help_queue_v2(), public.pelak_listing_help_sms_contact(uuid)
 from public, anon, authenticated, service_role;
grant execute on function public.pelak_listing_help_queue_v2(), public.pelak_listing_help_sms_contact(uuid)
 to authenticated;

notify pgrst, 'reload schema';
commit;
