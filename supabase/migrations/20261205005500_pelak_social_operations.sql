-- Server-side social operations, held private until API and UI review.
alter table pelak_social.comments add column reply_to_id uuid;
alter table pelak_social.comments add constraint social_reply_target_fk foreign key(listing_id,reply_to_id) references pelak_social.comments(listing_id,id) on delete set null (reply_to_id);
create index social_reply_target on pelak_social.comments(listing_id,reply_to_id);
create or replace function pelak_social.require_actor() returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid();
begin
 if a is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or not exists(select 1 from auth.users u where u.id=a and (u.banned_until is null or u.banned_until<=now())) then raise exception 'login_required' using errcode='42501';end if;
 return a;
end $$;
create or replace function pelak_social.post_comment(p_listing uuid,p_body text,p_reply_to uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid:=pelak_social.require_actor(); target pelak_social.comments%rowtype; root uuid; new_id uuid;
begin
 if p_body is null or char_length(btrim(p_body)) not between 1 and 500 then raise exception 'invalid_comment';end if;
 if not exists(select 1 from public.listings l where l.id=p_listing and l.listing_status='published') then raise exception 'listing_unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('pelak-comment:'||a::text,0));
 if (select count(*) from pelak_social.comments c where c.author_id=a and c.created_at>now()-interval '1 minute')>=5 or (select count(*) from pelak_social.comments c where c.author_id=a and c.created_at>now()-interval '24 hours')>=100 then raise exception 'rate_limit';end if;
 if p_reply_to is not null then
  select * into target from pelak_social.comments c where c.id=p_reply_to and c.listing_id=p_listing and c.status='visible';
  if not found then raise exception 'reply_unavailable';end if;
  root:=coalesce(target.parent_id,target.id);
  if not exists(select 1 from pelak_social.comments c where c.id=root and c.status='visible' and c.parent_id is null) then raise exception 'reply_unavailable';end if;
 end if;
 insert into pelak_social.comments(listing_id,author_id,parent_id,reply_to_id,body) values(p_listing,a,root,p_reply_to,btrim(p_body)) returning id into new_id;
 return new_id;
end $$;
create or replace function pelak_social.set_comment_like(p_comment uuid,p_liked boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare a uuid:=pelak_social.require_actor(); c pelak_social.comments%rowtype; inserted integer;
begin
 if p_liked is null then raise exception 'invalid_like';end if;
 select x.* into c from pelak_social.comments x join public.listings l on l.id=x.listing_id where x.id=p_comment and x.status='visible' and l.listing_status='published' and (x.parent_id is null or exists(select 1 from pelak_social.comments r where r.id=x.parent_id and r.status='visible'));
 if not found then raise exception 'comment_unavailable';end if;
 if p_liked then
  insert into pelak_social.comment_likes(comment_id,user_id) values(p_comment,a) on conflict do nothing;
  get diagnostics inserted=row_count;
  if inserted=1 and a<>c.author_id then insert into pelak_social.notification_queue(recipient_id,actor_id,comment_id,kind) values(c.author_id,a,p_comment,'like') on conflict do nothing;end if;
 else delete from pelak_social.comment_likes x where x.comment_id=p_comment and x.user_id=a;
  delete from pelak_social.notification_queue q where q.comment_id=p_comment and q.actor_id=a and q.kind='like' and q.delivered_at is null;
 end if;
 return p_liked;
end $$;
create or replace function pelak_social.set_listing_vote(p_listing uuid,p_vote integer) returns integer language plpgsql security definer set search_path='' as $$
declare a uuid:=pelak_social.require_actor();
begin
 if p_vote is null or p_vote not in (-1,0,1) then raise exception 'invalid_vote';end if;
 if not exists(select 1 from public.listings l where l.id=p_listing and l.listing_status='published' and l.user_id<>a) then raise exception 'vote_unavailable';end if;
 if p_vote=0 then delete from pelak_social.listing_votes v where v.listing_id=p_listing and v.user_id=a;
 else insert into pelak_social.listing_votes(listing_id,user_id,vote) values(p_listing,a,p_vote) on conflict(listing_id,user_id) do update set vote=excluded.vote,updated_at=now();
 end if;
 return p_vote;
end $$;
create or replace function pelak_social.read_comments(p_listing uuid,p_parent uuid default null,p_before timestamptz default null,p_before_id uuid default null) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc,page.id desc),'[]'::jsonb) from (
 select c.id,c.parent_id,c.reply_to_id,c.body,c.created_at,coalesce(p.display_name,'کاربر پلاک') as display_name,
 c.author_id=l.user_id as is_seller,coalesce(c.author_id=auth.uid(),false) as is_mine,
 (select count(*) from pelak_social.comment_likes k where k.comment_id=c.id) as likes,
 exists(select 1 from pelak_social.comment_likes k where k.comment_id=c.id and k.user_id=auth.uid()) as liked,
 (select count(*) from pelak_social.comments r where r.parent_id=c.id and r.status='visible') as replies
 from pelak_social.comments c join public.listings l on l.id=c.listing_id left join pelak_social.profiles p on p.user_id=c.author_id
 where c.listing_id=p_listing and l.listing_status='published' and c.status='visible' and c.parent_id is not distinct from p_parent
 and (p_parent is null or exists(select 1 from pelak_social.comments r where r.id=p_parent and r.listing_id=p_listing and r.status='visible' and r.parent_id is null))
 and (p_before is null or (p_before_id is not null and (c.created_at,c.id)<(p_before,p_before_id)))
 order by c.created_at desc,c.id desc limit 20
 ) page
$$;
create or replace function pelak_social.read_listing_stats(p_listing uuid) returns jsonb language sql stable security definer set search_path='' as $$
select coalesce((select jsonb_build_object('likes',(select count(*) from pelak_social.listing_votes v where v.listing_id=l.id and v.vote=1),'dislikes',(select count(*) from pelak_social.listing_votes v where v.listing_id=l.id and v.vote=-1),'comments',(select count(*) from pelak_social.comments c where c.listing_id=l.id and c.status='visible' and (c.parent_id is null or exists(select 1 from pelak_social.comments r where r.id=c.parent_id and r.status='visible'))),'my_vote',coalesce((select v.vote from pelak_social.listing_votes v where v.listing_id=l.id and v.user_id=auth.uid()),0)) from public.listings l where l.id=p_listing and l.listing_status='published'),'{}'::jsonb)
$$;
create or replace function pelak_social.report_comment(p_comment uuid,p_reason text,p_detail text default null) returns boolean language plpgsql security definer set search_path='' as $$
declare a uuid:=pelak_social.require_actor();
begin
 if p_reason is null or p_reason not in ('spam','abuse','fraud','threat','privacy','off_topic','other') or char_length(coalesce(p_detail,''))>500 then raise exception 'invalid_report';end if;
 if not exists(select 1 from pelak_social.comments c join public.listings l on l.id=c.listing_id where c.id=p_comment and c.author_id<>a and c.status='visible' and l.listing_status='published' and (c.parent_id is null or exists(select 1 from pelak_social.comments r where r.id=c.parent_id and r.status='visible'))) then raise exception 'comment_unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('pelak-report:'||a::text,0));
 if (select count(*) from pelak_social.reports r where r.reporter_id=a and r.created_at>now()-interval '24 hours')>=30 then raise exception 'rate_limit';end if;
 insert into pelak_social.reports(comment_id,reporter_id,reason,detail) values(p_comment,a,p_reason,p_detail) on conflict do nothing;return true;
end $$;
create or replace function pelak_social.delete_own_comment(p_comment uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare a uuid:=pelak_social.require_actor();
begin
 update pelak_social.comments c set status='deleted',updated_at=now() where c.id=p_comment and c.author_id=a and c.status<>'deleted';
 if not found then return false;end if;
 delete from pelak_social.notification_queue q where q.delivered_at is null and (q.comment_id=p_comment or q.comment_id in(select c.id from pelak_social.comments c where c.parent_id=p_comment));return true;
end $$;
create or replace function pelak_social.moderate_comment(p_comment uuid,p_action text,p_reason text default null) returns boolean language plpgsql security definer set search_path='' as $$
declare a uuid:=pelak_social.require_actor();c pelak_social.comments%rowtype; target uuid; next_status text;
begin
 if not exists(select 1 from public.admin_roles r where r.user_id=a and r.role in ('super_admin','admin','moderator')) then raise exception 'forbidden' using errcode='42501';end if;
 if p_action is null or p_action not in ('approve','hide','restore','delete') or char_length(coalesce(p_reason,''))>500 then raise exception 'invalid_action';end if;
 select * into c from pelak_social.comments x where x.id=p_comment for update;
 if not found or c.status='deleted' then return false;end if;
 next_status:=case when p_action in ('approve','restore') then 'visible' when p_action='hide' then 'hidden' else 'deleted' end;
 if c.status=next_status then return true;end if;
 if next_status='visible' and (not exists(select 1 from public.listings l where l.id=c.listing_id and l.listing_status='published') or (c.parent_id is not null and not exists(select 1 from pelak_social.comments r where r.id=c.parent_id and r.status='visible'))) then raise exception 'comment_unavailable';end if;
 update pelak_social.comments x set status=next_status,updated_at=now() where x.id=p_comment;
 insert into pelak_social.moderation_log(comment_id,moderator_id,action,reason) values(p_comment,a,p_action,p_reason);
 if next_status='visible' and c.status='pending' then
 if c.reply_to_id is null then select l.user_id into target from public.listings l where l.id=c.listing_id;
 else select r.author_id into target from pelak_social.comments r where r.id=c.reply_to_id and r.status='visible';end if;
 if target is not null and target<>c.author_id then insert into pelak_social.notification_queue(recipient_id,actor_id,comment_id,kind) values(target,c.author_id,c.id,case when c.reply_to_id is null then 'comment' else 'reply' end) on conflict do nothing;end if;
 elsif next_status<>'visible' then delete from pelak_social.notification_queue q where q.delivered_at is null and (q.comment_id=p_comment or q.comment_id in(select r.id from pelak_social.comments r where r.parent_id=p_comment));end if;
 return true;
end $$;
revoke all on all functions in schema pelak_social from public,anon,authenticated;
grant execute on all functions in schema pelak_social to service_role;
