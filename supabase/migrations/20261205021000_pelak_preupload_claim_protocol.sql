-- Release-gated retention claim protocol for web /preupload/ objects only.
-- A durable row serializes claiming vs attaching the same object; attached rows
-- are never eligible for this cleanup. Existing lifecycle handles listing media.
create table pelak_social.preupload_claims (
 object_path text primary key,
 state text not null check (state in ('attached','claimed','deleted')),
 changed_at timestamptz not null default now()
);
alter table pelak_social.preupload_claims enable row level security;
revoke all on pelak_social.preupload_claims from public,anon,authenticated;
create or replace function pelak_social.guard_preupload_attachment()
returns trigger language plpgsql security definer set search_path='' as $$
declare p text; old_paths text[]:=array[]::text[]; result text;
begin
 if tg_op='UPDATE' then old_paths:=coalesce(old.image_paths,array[]::text[]);end if;
 for p in select distinct x from unnest(coalesce(new.image_paths,array[]::text[])) x
 where x ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/preupload/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
 and not (x=any(old_paths)) order by x loop
  if split_part(p,'/',1)<>new.user_id::text then raise exception 'preupload_owner_mismatch' using errcode='42501';end if;
  result:=null;
  insert into pelak_social.preupload_claims as c(object_path,state) values(p,'attached')
  on conflict(object_path) do update set changed_at=now() where c.state='attached'
  returning state into result;
  if result is distinct from 'attached' then raise exception 'preupload_expired_reselect' using errcode='22023';end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='car-images' and o.name=p) then
   raise exception 'preupload_missing_reselect' using errcode='22023';
  end if;
 end loop;
 return new;
end $$;
revoke all on function pelak_social.guard_preupload_attachment() from public,anon,authenticated;
create trigger pelak_guard_preupload_attachment before insert or update of image_paths on public.listings
for each row execute function pelak_social.guard_preupload_attachment();
-- Service-only wrapper; caller must use Storage API, never SQL deletion.
create or replace function pelak_social.claim_preupload(p_path text)
returns boolean language plpgsql security definer set search_path='' as $$
declare result text;
begin
 if p_path is null or p_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/preupload/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$' then return false;end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='car-images' and o.name=p_path and o.created_at<now()-interval '7 days') then return false;end if;
 if exists(select 1 from public.listings l where l.image_paths @> array[p_path]) then return false;end if;
 insert into pelak_social.preupload_claims as c(object_path,state) values(p_path,'claimed')
 on conflict(object_path) do update set changed_at=now() where c.state='claimed'
 returning state into result;
 return coalesce(result='claimed',false);
end $$;
revoke all on function pelak_social.claim_preupload(text) from public,anon,authenticated;
grant execute on function pelak_social.claim_preupload(text) to service_role;
create or replace function public.pelak_claim_preupload_v1(p_path text)
returns boolean language sql security invoker set search_path='' as $$
 select pelak_social.claim_preupload(p_path)
$$;
revoke all on function public.pelak_claim_preupload_v1(text) from public,anon,authenticated;
grant execute on function public.pelak_claim_preupload_v1(text) to service_role;
create or replace function pelak_social.confirm_preupload_deleted(p_path text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from storage.objects o where o.bucket_id='car-images' and o.name=p_path)
 or exists(select 1 from public.listings l where l.image_paths @> array[p_path]) then return false;end if;
 update pelak_social.preupload_claims set state='deleted',changed_at=now()
 where object_path=p_path and state in ('claimed','deleted');
 return found;
end $$;
revoke all on function pelak_social.confirm_preupload_deleted(text) from public,anon,authenticated;
grant execute on function pelak_social.confirm_preupload_deleted(text) to service_role;
create or replace function public.pelak_confirm_preupload_deleted_v1(p_path text)
returns boolean language sql security invoker set search_path='' as $$
 select pelak_social.confirm_preupload_deleted(p_path)
$$;
revoke all on function public.pelak_confirm_preupload_deleted_v1(text) from public,anon,authenticated;
grant execute on function public.pelak_confirm_preupload_deleted_v1(text) to service_role;
-- Do not schedule destructive work as part of this migration.
