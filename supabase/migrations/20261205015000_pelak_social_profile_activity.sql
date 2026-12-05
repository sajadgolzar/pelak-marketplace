-- Profile media: one public JPEG per opt-in profile, opaque public ID, owner-only mutations.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('pelak-social-avatars','pelak-social-avatars',true,262144,array['image/jpeg']);
create or replace function pelak_social.owns_avatar(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from pelak_social.profiles p join auth.users u on u.id=p.user_id
 where p.user_id=auth.uid() and p_path=p.public_id::text||'/avatar.jpg'
 and coalesce(auth.jwt()->>'is_anonymous','false')<>'true'
 and (u.banned_until is null or u.banned_until<=now())
 and exists(select 1 from pelak_social.feature_config f where f.singleton and f.enabled))
$$;
revoke all on function pelak_social.owns_avatar(text) from public,anon,authenticated;
grant execute on function pelak_social.owns_avatar(text) to authenticated;
create policy pelak_social_avatar_insert on storage.objects for insert to authenticated with check(bucket_id='pelak-social-avatars' and pelak_social.owns_avatar(name));
create policy pelak_social_avatar_select on storage.objects for select to authenticated using(bucket_id='pelak-social-avatars' and pelak_social.owns_avatar(name));
create policy pelak_social_avatar_update on storage.objects for update to authenticated using(bucket_id='pelak-social-avatars' and pelak_social.owns_avatar(name)) with check(bucket_id='pelak-social-avatars' and pelak_social.owns_avatar(name));
create policy pelak_social_avatar_delete on storage.objects for delete to authenticated using(bucket_id='pelak-social-avatars' and pelak_social.owns_avatar(name));
-- Read state is separate from delivery state; this does not dispatch push.
alter table pelak_social.notification_queue add column read_at timestamptz;
create or replace function pelak_social.profile_activity(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid; result jsonb;
begin
 if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>4096 then raise exception 'invalid_payload' using errcode='22023';end if;
 if not exists(select 1 from pelak_social.feature_config f where f.singleton and f.enabled) then raise exception 'social_not_enabled' using errcode='42501';end if;
 a:=pelak_social.require_actor();
 case p_action
 when 'avatar' then
 select jsonb_build_object('upload_path',p.public_id::text||'/avatar.jpg','avatar_path',o.name,'version',o.updated_at) into result from pelak_social.profiles p left join storage.objects o on o.bucket_id='pelak-social-avatars' and o.name=p.public_id::text||'/avatar.jpg' where p.user_id=a;
 return coalesce(result,'{}'::jsonb);
 when 'inbox' then
 return coalesce((select jsonb_agg(to_jsonb(page) order by page.id desc) from (
 select q.id::text as notification_id,q.kind,q.created_at,q.read_at,c.listing_id,c.id as comment_id,l.title as listing_title,coalesce(p.display_name,'کاربر پلاک') as actor_name,q.id
 from pelak_social.notification_queue q join pelak_social.comments c on c.id=q.comment_id join public.listings l on l.id=c.listing_id left join pelak_social.profiles p on p.user_id=q.actor_id
 where q.recipient_id=a and c.status='visible' and l.listing_status='published' and (l.expires_at is null or l.expires_at>now())
 and (c.parent_id is null or exists(select 1 from pelak_social.comments root where root.id=c.parent_id and root.status='visible'))
 and (p_data->>'before' is null or q.id<(p_data->>'before')::bigint)
 order by q.id desc limit 20
 ) page),'[]'::jsonb);
 when 'mark_read' then
 update pelak_social.notification_queue q set read_at=coalesce(q.read_at,now()) where q.recipient_id=a and q.id=(p_data->>'notification_id')::bigint;
 return jsonb_build_object('ok',found);
 else raise exception 'unknown_action' using errcode='22023';
 end case;
end $$;
revoke all on function pelak_social.profile_activity(text,jsonb) from public,anon,authenticated;
grant execute on function pelak_social.profile_activity(text,jsonb) to authenticated,service_role;
create or replace function public.pelak_social_profile_v1(p_action text,p_data jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select pelak_social.profile_activity(p_action,p_data)
$$;
revoke all on function public.pelak_social_profile_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.pelak_social_profile_v1(text,jsonb) to authenticated,service_role;
