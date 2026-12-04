CREATE OR REPLACE FUNCTION pelak_social.post_comment(p_listing uuid, p_body text, p_reply_to uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a uuid:=pelak_social.require_actor(); target pelak_social.comments%rowtype; root uuid; new_id uuid; v_owner uuid; recipient uuid;
begin
 if p_body is null or char_length(btrim(p_body)) not between 1 and 500 then raise exception 'invalid_comment';end if;
 select l.user_id into v_owner from public.listings l where l.id=p_listing and l.listing_status='published' for share;
 if not found then raise exception 'listing_unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('pelak-owner-block:'||v_owner::text||':'||a::text,0));
 if exists(select 1 from pelak_social.owner_blocks b where b.owner_id=v_owner and b.blocked_id=a) then raise exception 'comment_blocked' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('pelak-comment:'||a::text,0));
 if (select count(*) from pelak_social.comments c where c.author_id=a and c.created_at>now()-interval '1 minute')>=5 or (select count(*) from pelak_social.comments c where c.author_id=a and c.created_at>now()-interval '24 hours')>=100 then raise exception 'rate_limit';end if;
 recipient:=v_owner;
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
end $function$
;
