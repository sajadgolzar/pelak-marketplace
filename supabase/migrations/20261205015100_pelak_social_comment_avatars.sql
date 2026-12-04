CREATE OR REPLACE FUNCTION pelak_social.read_comments(p_listing uuid, p_parent uuid DEFAULT NULL::uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc,page.id desc),'[]'::jsonb) from (
 select c.id,c.parent_id,c.reply_to_id,c.body,c.created_at,coalesce(p.display_name,'کاربر پلاک') as display_name,
 o.name as avatar_path,o.updated_at as avatar_version,
 c.author_id=l.user_id as is_seller,coalesce(c.author_id=auth.uid(),false) as is_mine,
 (select count(*) from pelak_social.comment_likes k where k.comment_id=c.id) as likes,
 exists(select 1 from pelak_social.comment_likes k where k.comment_id=c.id and k.user_id=auth.uid()) as liked,
 (select count(*) from pelak_social.comments r where r.parent_id=c.id and r.status='visible') as replies
 from pelak_social.comments c join public.listings l on l.id=c.listing_id left join pelak_social.profiles p on p.user_id=c.author_id left join storage.objects o on o.bucket_id='pelak-social-avatars' and o.name=p.public_id::text||'/avatar.jpg'
 where c.listing_id=p_listing and l.listing_status='published' and c.status='visible' and c.parent_id is not distinct from p_parent
 and (p_parent is null or exists(select 1 from pelak_social.comments r where r.id=p_parent and r.listing_id=p_listing and r.status='visible' and r.parent_id is null))
 and (p_before is null or (p_before_id is not null and (c.created_at,c.id)<(p_before,p_before_id)))
 order by c.created_at desc,c.id desc limit 20
 ) page
$function$
;
