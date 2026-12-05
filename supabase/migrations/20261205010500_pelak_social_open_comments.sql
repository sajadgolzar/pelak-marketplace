-- Immediate publication; listing owners may hide comments and block/unblock authors on their own listings.
alter table pelak_social.comments alter column status set default 'visible';
create table pelak_social.owner_blocks (
 owner_id uuid not null references auth.users(id) on delete cascade,
 blocked_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(owner_id,blocked_id),
 check(owner_id<>blocked_id)
);
create index social_blocked_user_idx on pelak_social.owner_blocks(blocked_id);
alter table pelak_social.owner_blocks enable row level security;
revoke all on pelak_social.owner_blocks from public,anon,authenticated;
grant select,insert,delete on pelak_social.owner_blocks to service_role;
create or replace function pelak_social.post_comment(p_listing uuid,p_body text,p_reply_to uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid:=pelak_social.require_actor(); target pelak_social.comments%rowtype; root uuid; new_id uuid; owner_id uuid; recipient uuid;
begin
 if p_body is null or char_length(btrim(p_body)) not between 1 and 500 then raise exception 'invalid_comment';end if;
 select l.user_id into owner_id from public.listings l where l.id=p_listing and l.listing_status='published' for share;
 if not found then raise exception 'listing_unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('pelak-owner-block:'||owner_id::text||':'||a::text,0));
 if exists(select 1 from pelak_social.owner_blocks b where b.owner_id=post_comment.owner_id and b.blocked_id=a) then raise exception 'comment_blocked' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('pelak-comment:'||a::text,0));
 if (select count(*) from pelak_social.comments c where c.author_id=a and c.created_at>now()-interval '1 minute')>=5 or (select count(*) from pelak_social.comments c where c.author_id=a and c.created_at>now()-interval '24 hours')>=100 then raise exception 'rate_limit';end if;
 recipient:=owner_id;
 if p_reply_to is not null then
  select * into target from pelak_social.comments c where c.id=p_reply_to and c.listing_id=p_listing and c.status='visible';
  if not found then raise exception 'reply_unavailable';end if;
  root:=coalesce(target.parent_id,target.id);
  if not exists(select 1 from pelak_social.comments c where c.id=root and c.status='visible' and c.parent_id is null) then raise exception 'reply_unavailable';end if;
  recipient:=target.author_id;
 end if;
 insert into pelak_social.comments(listing_id,author_id,parent_id,reply_to_id,body,status) values(p_listing,a,root,p_reply_to,btrim(p_body),'visible') returning id into new_id;
 if recipient is not null and recipient<>a then
 insert into pelak_social.notification_queue(recipient_id,actor_id,comment_id,kind) values(recipient,a,new_id,case when p_reply_to is null then 'comment' else 'reply' end) on conflict do nothing;
 end if;
 return new_id;
end $$;
create or replace function pelak_social.owner_hide_comment(p_comment uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare a uuid:=pelak_social.require_actor();
begin
 update pelak_social.comments c set status='hidden',updated_at=now() from public.listings l where c.id=p_comment and c.listing_id=l.id and l.user_id=a and c.status='visible';
 if not found then return false;end if;
 insert into pelak_social.moderation_log(comment_id,moderator_id,action,reason) values(p_comment,a,'hide','listing_owner');
 delete from pelak_social.notification_queue q where q.delivered_at is null and (q.comment_id=p_comment or q.comment_id in(select r.id from pelak_social.comments r where r.parent_id=p_comment));
 return true;
end $$;
create or replace function pelak_social.owner_block_author(p_comment uuid,p_block boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare a uuid:=pelak_social.require_actor(); target uuid;
begin
 if p_block is null then raise exception 'invalid_block';end if;
 select c.author_id into target from pelak_social.comments c join public.listings l on l.id=c.listing_id where c.id=p_comment and l.user_id=a and c.author_id<>a;
 if not found then raise exception 'forbidden' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('pelak-owner-block:'||a::text||':'||target::text,0));
 if p_block then insert into pelak_social.owner_blocks(owner_id,blocked_id) values(a,target) on conflict do nothing;
 else delete from pelak_social.owner_blocks b where b.owner_id=a and b.blocked_id=target;end if;
 return p_block;
end $$;
-- Server-only operations remain unavailable to direct client calls.
revoke all on function pelak_social.post_comment(uuid,text,uuid),pelak_social.owner_hide_comment(uuid),pelak_social.owner_block_author(uuid,boolean) from public,anon,authenticated;
grant execute on function pelak_social.post_comment(uuid,text,uuid),pelak_social.owner_hide_comment(uuid),pelak_social.owner_block_author(uuid,boolean) to service_role;
