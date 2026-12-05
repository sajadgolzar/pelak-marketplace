-- Read-only retention audit for the new web preupload namespace.
-- NEVER delete from storage.objects directly. Actual deletion must use Storage API,
-- after a race-safe claim protocol and a final reference check.
create or replace function public.pelak_preupload_retention_candidates(p_limit integer default 50)
returns table(object_path text, created_at timestamptz)
language sql stable security invoker set search_path=''
as $$
 select o.name,o.created_at
 from storage.objects o
 where o.bucket_id='car-images'
   and o.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/preupload/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
   and o.created_at < now()-interval '7 days'
   and not exists(select 1 from public.listings l where l.image_paths @> array[o.name])
 order by o.created_at,o.name
 limit least(greatest(coalesce(p_limit,50),1),100)
$$;
revoke all on function public.pelak_preupload_retention_candidates(integer) from public,anon,authenticated;
grant execute on function public.pelak_preupload_retention_candidates(integer) to service_role;
