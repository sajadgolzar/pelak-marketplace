-- Permanently remove only retired private listing chat and its notification events.
-- Do not remove the table: internal listing insights and media cleanup still reference it.
lock table public.pelak_listing_messages in access exclusive mode;
do $guard$
begin
  if (select count(*) from public.pelak_listing_messages) not in (0, 7)
    or exists (select 1 from pg_constraint where confrelid in
      ('public.pelak_listing_messages'::regclass,'public.pelak_push_events'::regclass))
  then raise exception 'Unverified private chat deletion scope'; end if;
end;
$guard$;
drop trigger pelak_push_new_listing_message on public.pelak_listing_messages restrict;
drop function public.pelak_push_on_listing_message() restrict;
drop function public.pelak_send_listing_message(uuid, uuid, text) restrict;
drop policy pelak_chat_participants_read on public.pelak_listing_messages;
revoke all on table public.pelak_listing_messages from public, anon, authenticated;
delete from public.pelak_push_events where kind = 'listing_message';
delete from public.pelak_listing_messages;
do $guard$
begin
  if exists (select 1 from public.pelak_listing_messages)
    or exists (select 1 from public.pelak_push_events where kind='listing_message')
    or has_table_privilege('authenticated','public.pelak_listing_messages','SELECT')
    or not has_table_privilege('authenticated','public.pelak_support_messages','SELECT')
    or not has_function_privilege('authenticated','public.pelak_social_api_v1(text,jsonb)','EXECUTE')
  then raise exception 'Private retirement / unaffected product access verification failed'; end if;
end;
$guard$;
