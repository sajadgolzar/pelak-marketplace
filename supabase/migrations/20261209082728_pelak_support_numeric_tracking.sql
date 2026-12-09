alter table public.pelak_support_threads add column tracking_number bigint generated always as identity (start with 10000000 minvalue 10000000 maxvalue 99999999 no cycle);
alter table public.pelak_support_threads add constraint pelak_support_tracking_number_unique unique (tracking_number), add constraint pelak_support_tracking_number_range check (tracking_number between 10000000 and 99999999);
create or replace function public.pelak_guard_support_thread() returns trigger language plpgsql set search_path to '' as $function$
begin
 if new.user_id is distinct from old.user_id then raise exception 'Changing conversation owner is forbidden' using errcode='42501'; end if;
 if new.tracking_number is distinct from old.tracking_number then raise exception 'Changing tracking number is forbidden' using errcode='42501'; end if;
 if new.hidden_for_user is distinct from old.hidden_for_user and auth.uid() is distinct from old.user_id then raise exception 'Only conversation owner can change visibility' using errcode='42501'; end if;
 return new;
end;
$function$;
notify pgrst, 'reload schema';
