-- Client gateway. Feature remains disabled until web/native integration and release checks.
create table pelak_social.feature_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into pelak_social.feature_config(singleton,enabled) values(true,false);
alter table pelak_social.feature_config enable row level security;
revoke all on pelak_social.feature_config from public,anon,authenticated;
grant select,update on pelak_social.feature_config to service_role;
create or replace function pelak_social.client_api(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid; lid uuid; cid uuid; is_enabled boolean; result jsonb; nm text;
begin
 if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>8192 then raise exception 'invalid_payload' using errcode='22023';end if;
 select enabled into is_enabled from pelak_social.feature_config where singleton;
 if p_action='status' then return jsonb_build_object('enabled',coalesce(is_enabled,false));end if;
 if not coalesce(is_enabled,false) then raise exception 'social_not_enabled' using errcode='42501';end if;
 if p_action in ('comments','stats') then
  lid:=(p_data->>'listing_id')::uuid;
  if p_action='comments' then
   return pelak_social.read_comments(lid,(p_data->>'parent_id')::uuid,(p_data->>'before')::timestamptz,(p_data->>'before_id')::uuid);
  end if;
  result:=pelak_social.read_listing_stats(lid);
  if result='{}'::jsonb then return result;end if;
  return result||jsonb_build_object('is_owner',exists(select 1 from public.listings l where l.id=lid and l.user_id=auth.uid() and l.listing_status='published'));
 end if;
 a:=pelak_social.require_actor();
 case p_action
 when 'post' then
  if p_data->'public_confirmed' is distinct from 'true'::jsonb then raise exception 'public_confirmation_required' using errcode='22023';end if;
  cid:=pelak_social.post_comment((p_data->>'listing_id')::uuid,p_data->>'body',(p_data->>'reply_to_id')::uuid);
  return jsonb_build_object('id',cid);
 when 'like' then return jsonb_build_object('liked',pelak_social.set_comment_like((p_data->>'comment_id')::uuid,(p_data->>'liked')::boolean));
 when 'vote' then return jsonb_build_object('vote',pelak_social.set_listing_vote((p_data->>'listing_id')::uuid,(p_data->>'vote')::integer));
 when 'report' then return jsonb_build_object('ok',pelak_social.report_comment((p_data->>'comment_id')::uuid,p_data->>'reason',p_data->>'detail'));
 when 'delete_own' then return jsonb_build_object('ok',pelak_social.delete_own_comment((p_data->>'comment_id')::uuid));
 when 'owner_hide' then return jsonb_build_object('ok',pelak_social.owner_hide_comment((p_data->>'comment_id')::uuid));
 when 'owner_block' then return jsonb_build_object('blocked',pelak_social.owner_block_author((p_data->>'comment_id')::uuid,(p_data->>'block')::boolean));
 when 'my_blocks' then
  return coalesce((select jsonb_agg(to_jsonb(t)) from (select b.blocked_id as block_key,coalesce(p.display_name,'کاربر پلاک') as display_name,b.created_at from pelak_social.owner_blocks b left join pelak_social.profiles p on p.user_id=b.blocked_id where b.owner_id=a order by b.created_at desc limit 100) t),'[]'::jsonb);
 when 'unblock' then
  perform pg_advisory_xact_lock(hashtextextended('pelak-owner-block:'||a::text||':'||(p_data->>'block_key'),0));
  delete from pelak_social.owner_blocks b where b.owner_id=a and b.blocked_id=(p_data->>'block_key')::uuid;
  return jsonb_build_object('ok',true);
 when 'my_profile' then
  return coalesce((select jsonb_build_object('display_name',p.display_name,'public_id',p.public_id,'show_phone',p.show_phone) from pelak_social.profiles p where p.user_id=a),'{}'::jsonb);
 when 'save_profile' then
  nm:=btrim(p_data->>'display_name');
  if nm is null or char_length(nm) not between 1 and 60 then raise exception 'invalid_name';end if;
  insert into pelak_social.profiles(user_id,display_name) values(a,nm) on conflict(user_id) do update set display_name=excluded.display_name,updated_at=now();
  return jsonb_build_object('ok',true);
 else raise exception 'unknown_action' using errcode='22023';
 end case;
end $$;
revoke all on function pelak_social.client_api(text,jsonb) from public,anon,authenticated;
grant usage on schema pelak_social to anon,authenticated;
grant execute on function pelak_social.client_api(text,jsonb) to anon,authenticated,service_role;
-- Public RPC is invoker-only. All authorization checks live in the private gateway.
create or replace function public.pelak_social_api_v1(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
select pelak_social.client_api(p_action,p_data)
$$;
revoke all on function public.pelak_social_api_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.pelak_social_api_v1(text,jsonb) to anon,authenticated,service_role;
