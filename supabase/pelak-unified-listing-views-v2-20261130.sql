alter table pelak_listing_metrics.daily_views add column if not exists source text not null default 'legacy' check (source in ('legacy','web_ir','web_com','ios_pwa','other_pwa','android'));
create table if not exists pelak_listing_metrics.guest_views (
 listing_id uuid not null references public.listings(id) on delete cascade,
 visitor_id uuid not null, day date not null, source text not null check(source in ('web_ir','web_com','ios_pwa','other_pwa','android')),
 primary key(listing_id,visitor_id,day)
);
alter table pelak_listing_metrics.guest_views enable row level security;
revoke all on pelak_listing_metrics.guest_views from public,anon,authenticated;
create index if not exists pelak_guest_views_listing_day on pelak_listing_metrics.guest_views(listing_id,day);
create or replace function public.pelak_record_listing_view(p_listing uuid,p_visitor uuid,p_source text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_day date:=(now() at time zone 'Asia/Tehran')::date; v_owner uuid;
begin
 if p_listing is null or p_source is null or p_source not in ('web_ir','web_com','ios_pwa','other_pwa','android') then return false; end if;
 select l.user_id into v_owner from public.listings l where l.id=p_listing and l.listing_status='published';
 if not found then return false; end if;
 if v_uid is not null then
   if p_visitor is not null then
     delete from pelak_listing_metrics.guest_views g where g.listing_id=p_listing and g.visitor_id=p_visitor and g.day=v_day;
   end if;
   if v_owner=v_uid then return false; end if;
   insert into pelak_listing_metrics.daily_views(listing_id,viewer_id,day,source) values(p_listing,v_uid,v_day,p_source)
   on conflict(listing_id,viewer_id,day) do update set source=excluded.source where daily_views.source='legacy';
   return found;
 end if;
 if p_visitor is null then return false; end if;
 insert into pelak_listing_metrics.guest_views(listing_id,visitor_id,day,source) values(p_listing,p_visitor,v_day,p_source) on conflict do nothing;
 return found;
end $$;
revoke all on function public.pelak_record_listing_view(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.pelak_record_listing_view(uuid,uuid,text) to anon,authenticated,service_role;

create or replace function public.pelak_my_listing_insights(p_offset integer default 0)
returns table(listing_id uuid,title text,listing_status text,views_total bigint,views_today bigint,views_week bigint,favorites_count bigint,buyers_count bigint,incoming_messages bigint)
language sql stable security definer set search_path='' as $$
 select l.id,l.title::text,l.listing_status::text,v.total,v.today,v.week,f.total,m.buyers,m.messages
 from (select x.id,x.title,x.listing_status,x.user_id from public.listings x where auth.uid() is not null and x.user_id=auth.uid() order by x.created_at desc,x.id offset greatest(0,coalesce(p_offset,0)) limit 50) l
 cross join lateral (select count(*) total,count(*) filter(where d.day=(now() at time zone 'Asia/Tehran')::date) today,
 count(*) filter(where d.day between (now() at time zone 'Asia/Tehran')::date-6 and (now() at time zone 'Asia/Tehran')::date) week
 from (select a.day from pelak_listing_metrics.daily_views a where a.listing_id=l.id union all select g.day from pelak_listing_metrics.guest_views g where g.listing_id=l.id) d) v
 cross join lateral (select count(*) total from public.pelak_favorites f where f.listing_id=l.id and f.user_id<>l.user_id) f
 cross join lateral (select count(distinct m.sender_id) buyers,count(*) messages from public.pelak_listing_messages m where m.listing_id=l.id and m.recipient_id=l.user_id and m.sender_id<>l.user_id) m;
$$;
revoke all on function public.pelak_my_listing_insights(integer) from public,anon,authenticated;
grant execute on function public.pelak_my_listing_insights(integer) to authenticated,service_role;

create or replace function public.pelak_my_listing_insights_v2(p_offset integer default 0)
returns table(listing_id uuid,title text,listing_status text,views_total bigint,views_today bigint,views_week bigint,favorites_count bigint,buyers_count bigint,incoming_messages bigint,web_ir bigint,web_com bigint,ios_pwa bigint,android bigint,other_pwa bigint,legacy bigint,guest bigint)
language sql stable security definer set search_path='' as $$
 select i.listing_id,i.title,i.listing_status,i.views_total,i.views_today,i.views_week,i.favorites_count,i.buyers_count,i.incoming_messages,
 v.ir,v.com,v.ios,v.android,v.other,v.legacy,v.guest
 from public.pelak_my_listing_insights(p_offset) i
 cross join lateral (select count(*) filter(where s.source='web_ir') ir,count(*) filter(where s.source='web_com') com,
 count(*) filter(where s.source='ios_pwa') ios,count(*) filter(where s.source='android') android,count(*) filter(where s.source='other_pwa') other,
 count(*) filter(where s.source='legacy') legacy,count(*) filter(where s.guest) guest
 from (select a.source,false guest from pelak_listing_metrics.daily_views a where a.listing_id=i.listing_id union all
 select g.source,true guest from pelak_listing_metrics.guest_views g where g.listing_id=i.listing_id) s) v;
$$;
revoke all on function public.pelak_my_listing_insights_v2(integer) from public,anon,authenticated;
grant execute on function public.pelak_my_listing_insights_v2(integer) to authenticated,service_role;
notify pgrst,'reload schema';