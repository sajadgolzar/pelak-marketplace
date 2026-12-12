-- Retire only the private listing-message send RPC. Keep existing rows, reads by
-- participants on old builds, support messaging and public comments unchanged.
revoke execute on function public.pelak_send_listing_message(uuid, uuid, text) from authenticated;
do $guard$
begin
  if has_function_privilege('authenticated', 'public.pelak_send_listing_message(uuid,uuid,text)', 'EXECUTE')
    or has_function_privilege('anon', 'public.pelak_send_listing_message(uuid,uuid,text)', 'EXECUTE')
    or has_table_privilege('authenticated', 'public.pelak_listing_messages', 'INSERT')
    or not has_table_privilege('authenticated', 'public.pelak_listing_messages', 'SELECT')
  then raise exception 'Unexpected legacy chat role grants'; end if;
end;
$guard$;
