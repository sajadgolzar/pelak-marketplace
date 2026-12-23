-- STAGING ONLY. Explicit production authorization and successful isolated QA required.
-- Retain all vehicle social tables/RPCs unchanged. Shared profile and blocked-author controls.
BEGIN;
CREATE TABLE pelak_social.category_feature_config(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO pelak_social.category_feature_config DEFAULT VALUES;
CREATE TABLE pelak_social.category_votes(listing_id uuid NOT NULL REFERENCES public.pelak_category_listing_drafts(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,vote smallint NOT NULL CHECK(vote IN(-1,1)),PRIMARY KEY(listing_id,user_id));
CREATE TABLE pelak_social.category_bookmarks(listing_id uuid NOT NULL REFERENCES public.pelak_category_listing_drafts(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(listing_id,user_id));
CREATE INDEX category_bookmarks_actor ON pelak_social.category_bookmarks(user_id,created_at DESC,listing_id);
CREATE TABLE pelak_social.category_comments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),listing_id uuid NOT NULL REFERENCES public.pelak_category_listing_drafts(id) ON DELETE CASCADE,author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,parent_id uuid,reply_to_id uuid,body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 500),status text NOT NULL DEFAULT 'visible' CHECK(status IN('visible','hidden','deleted')),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(listing_id,id),FOREIGN KEY(listing_id,parent_id) REFERENCES pelak_social.category_comments(listing_id,id) ON DELETE CASCADE,FOREIGN KEY(listing_id,reply_to_id) REFERENCES pelak_social.category_comments(listing_id,id) ON DELETE SET NULL(reply_to_id),CHECK(parent_id IS DISTINCT FROM id));
CREATE INDEX category_social_page ON pelak_social.category_comments(listing_id,parent_id,created_at DESC,id DESC) WHERE status='visible';
CREATE INDEX category_social_rate ON pelak_social.category_comments(author_id,created_at DESC);
CREATE TABLE pelak_social.category_comment_likes(comment_id uuid NOT NULL REFERENCES pelak_social.category_comments(id) ON DELETE CASCADE,user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,PRIMARY KEY(comment_id,user_id));
CREATE TABLE pelak_social.category_reports(comment_id uuid NOT NULL REFERENCES pelak_social.category_comments(id) ON DELETE CASCADE,reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,reason text NOT NULL CHECK(reason IN('spam','abuse','fraud','threat','privacy','off_topic','other')),status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','resolved','dismissed')),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(comment_id,reporter_id));
CREATE INDEX category_report_rate ON pelak_social.category_reports(reporter_id,created_at DESC);
CREATE TABLE pelak_social.category_moderation_log(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,comment_id uuid NOT NULL REFERENCES pelak_social.category_comments(id) ON DELETE CASCADE,actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,action text NOT NULL CHECK(action IN('hide','restore','delete','dismiss')),created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE pelak_social.category_feature_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.category_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.category_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.category_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.category_comment_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.category_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.category_moderation_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_social.category_feature_config,pelak_social.category_votes,pelak_social.category_bookmarks,pelak_social.category_comments,pelak_social.category_comment_likes,pelak_social.category_reports,pelak_social.category_moderation_log FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SEQUENCE pelak_social.category_moderation_log_id_seq FROM PUBLIC,anon,authenticated;
CREATE FUNCTION pelak_social.category_owner(p_listing uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT d.owner_id FROM public.pelak_category_public_listings p JOIN public.pelak_category_listing_drafts d ON d.id=p.id WHERE p.id=p_listing AND d.status='approved' AND (p.expires_at>now() OR (p.expires_at IS NULL AND p.storefront_id IS NOT NULL))
$$;
REVOKE ALL ON FUNCTION pelak_social.category_owner(uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION pelak_social.category_client_api(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; lid uuid; cid uuid; own uuid; c pelak_social.category_comments%ROWTYPE; tgt pelak_social.category_comments%ROWTYPE; parent uuid; before_time timestamptz; before_id uuid; v integer; want boolean; enabled boolean; body_text text; reason_text text; mode text;
BEGIN
 IF p_data IS NULL OR jsonb_typeof(p_data)<>'object' OR octet_length(p_data::text)>8192 THEN RAISE EXCEPTION 'invalid_payload'; END IF;
 SELECT f.enabled INTO enabled FROM pelak_social.category_feature_config f WHERE singleton;
 IF p_action='status' THEN RETURN jsonb_build_object('enabled',coalesce(enabled,false)); END IF;
 IF NOT coalesce(enabled,false) THEN RAISE EXCEPTION 'social_not_enabled' USING errcode='42501'; END IF;
 IF p_action IN('stats','comments') THEN
  lid:=(p_data->>'listing_id')::uuid;own:=pelak_social.category_owner(lid);
  IF own IS NULL THEN RETURN CASE WHEN p_action='stats' THEN '{}'::jsonb ELSE '[]'::jsonb END; END IF;
  IF p_action='stats' THEN
   RETURN jsonb_build_object('likes',(SELECT count(*) FROM pelak_social.category_votes WHERE listing_id=lid AND vote=1),'dislikes',(SELECT count(*) FROM pelak_social.category_votes WHERE listing_id=lid AND vote=-1),'comments',(SELECT count(*) FROM pelak_social.category_comments x WHERE x.listing_id=lid AND x.status='visible' AND (x.parent_id IS NULL OR EXISTS(SELECT 1 FROM pelak_social.category_comments r WHERE r.id=x.parent_id AND r.status='visible'))),'my_vote',coalesce((SELECT vote FROM pelak_social.category_votes WHERE listing_id=lid AND user_id=auth.uid()),0),'bookmarked',EXISTS(SELECT 1 FROM pelak_social.category_bookmarks WHERE listing_id=lid AND user_id=auth.uid()),'is_owner',coalesce(own=auth.uid(),false));
  END IF;
  parent:=(p_data->>'parent_id')::uuid;before_time:=(p_data->>'before')::timestamptz;before_id:=(p_data->>'before_id')::uuid;
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY page.created_at DESC,page.id DESC) FROM (
   SELECT x.id,x.parent_id,x.reply_to_id,x.body,x.created_at,coalesce(pr.display_name,'کاربر پلاک') AS display_name,x.author_id=own AS is_seller,coalesce(x.author_id=auth.uid(),false) AS is_mine,
   (SELECT count(*) FROM pelak_social.category_comment_likes k WHERE k.comment_id=x.id) AS likes,EXISTS(SELECT 1 FROM pelak_social.category_comment_likes k WHERE k.comment_id=x.id AND k.user_id=auth.uid()) AS liked,(SELECT count(*) FROM pelak_social.category_comments r WHERE r.parent_id=x.id AND r.status='visible') AS replies
   FROM pelak_social.category_comments x LEFT JOIN pelak_social.profiles pr ON pr.user_id=x.author_id
   WHERE x.listing_id=lid AND x.status='visible' AND x.parent_id IS NOT DISTINCT FROM parent
   AND (parent IS NULL OR EXISTS(SELECT 1 FROM pelak_social.category_comments r WHERE r.id=parent AND r.listing_id=lid AND r.status='visible' AND r.parent_id IS NULL))
   AND (before_time IS NULL OR (before_id IS NOT NULL AND (x.created_at,x.id)<(before_time,before_id))) ORDER BY x.created_at DESC,x.id DESC LIMIT 20
  ) page),'[]'::jsonb);
 END IF;
 a:=pelak_social.require_actor();
 IF p_action='my_bookmarks' THEN
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY page.created_at DESC,page.id DESC) FROM (
 SELECT p.id,p.category,p.title,p.city,p.amount_toman,b.created_at FROM pelak_social.category_bookmarks b JOIN public.pelak_category_public_listings p ON p.id=b.listing_id WHERE b.user_id=a AND pelak_social.category_owner(p.id) IS NOT NULL
 AND ((p_data->>'before') IS NULL OR ((p_data->>'before_id') IS NOT NULL AND (b.created_at,b.listing_id)<((p_data->>'before')::timestamptz,(p_data->>'before_id')::uuid))) ORDER BY b.created_at DESC,b.listing_id DESC LIMIT 20
 ) page),'[]'::jsonb);
 END IF;
 IF p_action IN('vote','bookmark','post') THEN
 lid:=(p_data->>'listing_id')::uuid;PERFORM 1 FROM public.pelak_category_public_listings p WHERE p.id=lid FOR SHARE;own:=pelak_social.category_owner(lid);
 IF own IS NULL THEN RAISE EXCEPTION 'listing_unavailable';END IF;
 IF p_action='vote' THEN
 v:=(p_data->>'vote')::integer;IF v IS NULL OR v NOT IN(-1,0,1) OR own=a THEN RAISE EXCEPTION 'vote_unavailable';END IF;
 IF v=0 THEN DELETE FROM pelak_social.category_votes WHERE listing_id=lid AND user_id=a;ELSE INSERT INTO pelak_social.category_votes(listing_id,user_id,vote) VALUES(lid,a,v) ON CONFLICT(listing_id,user_id) DO UPDATE SET vote=excluded.vote;END IF;
 RETURN jsonb_build_object('vote',v);
 ELSIF p_action='bookmark' THEN
 IF jsonb_typeof(p_data->'saved') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'invalid_bookmark';END IF;want:=(p_data->>'saved')::boolean;
 IF want THEN INSERT INTO pelak_social.category_bookmarks(listing_id,user_id) VALUES(lid,a) ON CONFLICT DO NOTHING;ELSE DELETE FROM pelak_social.category_bookmarks WHERE listing_id=lid AND user_id=a;END IF;
 RETURN jsonb_build_object('saved',want);
 END IF;
 body_text:=btrim(p_data->>'body');IF body_text IS NULL OR char_length(body_text) NOT BETWEEN 1 AND 500 OR p_data->'public_confirmed' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'invalid_comment';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('pelak-owner-block:'||own::text||':'||a::text,0));
 IF EXISTS(SELECT 1 FROM pelak_social.owner_blocks b WHERE b.owner_id=own AND b.blocked_id=a) THEN RAISE EXCEPTION 'comment_blocked' USING errcode='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('pelak-comment:'||a::text,0));
 IF (SELECT count(*) FROM (SELECT created_at FROM pelak_social.comments WHERE author_id=a AND created_at>now()-interval '1 minute' UNION ALL SELECT created_at FROM pelak_social.category_comments WHERE author_id=a AND created_at>now()-interval '1 minute') q)>=5 OR (SELECT count(*) FROM (SELECT created_at FROM pelak_social.comments WHERE author_id=a AND created_at>now()-interval '24 hours' UNION ALL SELECT created_at FROM pelak_social.category_comments WHERE author_id=a AND created_at>now()-interval '24 hours') q)>=100 THEN RAISE EXCEPTION 'rate_limit';END IF;
 cid:=(p_data->>'reply_to_id')::uuid;parent:=NULL;
 IF cid IS NOT NULL THEN SELECT * INTO tgt FROM pelak_social.category_comments x WHERE x.id=cid AND x.listing_id=lid AND x.status='visible';IF NOT FOUND THEN RAISE EXCEPTION 'reply_unavailable';END IF;parent:=coalesce(tgt.parent_id,tgt.id);IF NOT EXISTS(SELECT 1 FROM pelak_social.category_comments r WHERE r.id=parent AND r.listing_id=lid AND r.parent_id IS NULL AND r.status='visible') THEN RAISE EXCEPTION 'reply_unavailable';END IF;END IF;
 INSERT INTO pelak_social.category_comments(listing_id,author_id,parent_id,reply_to_id,body) VALUES(lid,a,parent,cid,body_text) RETURNING id INTO cid;
 RETURN jsonb_build_object('id',cid);
 END IF;
 IF p_action='moderation_queue' THEN
 IF NOT EXISTS(SELECT 1 FROM public.admin_roles WHERE user_id=a AND role IN('super_admin','admin','moderator')) THEN RAISE EXCEPTION 'forbidden' USING errcode='42501';END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(q)) FROM (SELECT x.id,x.listing_id,x.body,x.status,min(r.created_at) AS first_report,count(*) AS reports,array_agg(DISTINCT r.reason) AS reasons FROM pelak_social.category_comments x JOIN pelak_social.category_reports r ON r.comment_id=x.id AND r.status='pending' GROUP BY x.id ORDER BY min(r.created_at),x.id LIMIT 30) q),'[]'::jsonb);
 END IF;
 cid:=(p_data->>'comment_id')::uuid;SELECT * INTO c FROM pelak_social.category_comments x WHERE x.id=cid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'comment_unavailable';END IF;own:=pelak_social.category_owner(c.listing_id);
 IF p_action='moderate' THEN
 IF NOT EXISTS(SELECT 1 FROM public.admin_roles WHERE user_id=a AND role IN('super_admin','admin','moderator')) THEN RAISE EXCEPTION 'forbidden' USING errcode='42501';END IF;
 mode:=p_data->>'action';IF mode IS NULL OR mode NOT IN('hide','restore','delete','dismiss') OR (mode='restore' AND (own IS NULL OR c.status='deleted' OR (c.parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pelak_social.category_comments r WHERE r.id=c.parent_id AND r.status='visible')))) THEN RAISE EXCEPTION 'invalid_action';END IF;
 IF mode<>'dismiss' AND c.status<>'deleted' THEN UPDATE pelak_social.category_comments SET status=CASE mode WHEN 'hide' THEN 'hidden' WHEN 'delete' THEN 'deleted' ELSE 'visible' END WHERE id=cid;END IF;
 UPDATE pelak_social.category_reports SET status=CASE WHEN mode='dismiss' THEN 'dismissed' ELSE 'resolved' END WHERE comment_id=cid AND status='pending';INSERT INTO pelak_social.category_moderation_log(comment_id,actor_id,action) VALUES(cid,a,mode);RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_action='delete_own' THEN IF c.author_id<>a OR c.status='deleted' THEN RETURN jsonb_build_object('ok',false);END IF;UPDATE pelak_social.category_comments SET status='deleted' WHERE id=cid;RETURN jsonb_build_object('ok',true);END IF;
 IF own IS NULL OR c.status<>'visible' OR (c.parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pelak_social.category_comments r WHERE r.id=c.parent_id AND r.status='visible')) THEN RAISE EXCEPTION 'comment_unavailable';END IF;
 CASE p_action
 WHEN 'like' THEN
 IF jsonb_typeof(p_data->'liked') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'invalid_like';END IF;want:=(p_data->>'liked')::boolean;
 IF want THEN INSERT INTO pelak_social.category_comment_likes VALUES(cid,a) ON CONFLICT DO NOTHING;ELSE DELETE FROM pelak_social.category_comment_likes WHERE comment_id=cid AND user_id=a;END IF;RETURN jsonb_build_object('liked',want);
 WHEN 'report' THEN
 reason_text:=p_data->>'reason';IF a=c.author_id OR reason_text IS NULL OR reason_text NOT IN('spam','abuse','fraud','threat','privacy','off_topic','other') THEN RAISE EXCEPTION 'invalid_report';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('pelak-report:'||a::text,0));IF (SELECT count(*) FROM pelak_social.category_reports WHERE reporter_id=a AND created_at>now()-interval '24 hours')>=30 THEN RAISE EXCEPTION 'rate_limit';END IF;
 INSERT INTO pelak_social.category_reports(comment_id,reporter_id,reason) VALUES(cid,a,reason_text) ON CONFLICT DO NOTHING;RETURN jsonb_build_object('ok',true);
 WHEN 'owner_hide' THEN
 IF own<>a OR c.author_id=a THEN RAISE EXCEPTION 'forbidden' USING errcode='42501';END IF;UPDATE pelak_social.category_comments SET status='hidden' WHERE id=cid;INSERT INTO pelak_social.category_moderation_log(comment_id,actor_id,action) VALUES(cid,a,'hide');RETURN jsonb_build_object('ok',true);
 WHEN 'owner_block' THEN
 IF own<>a OR c.author_id=a OR jsonb_typeof(p_data->'block') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'forbidden' USING errcode='42501';END IF;
 want:=(p_data->>'block')::boolean;PERFORM pg_advisory_xact_lock(hashtextextended('pelak-owner-block:'||own::text||':'||c.author_id::text,0));IF want THEN INSERT INTO pelak_social.owner_blocks(owner_id,blocked_id) VALUES(a,c.author_id) ON CONFLICT DO NOTHING;ELSE DELETE FROM pelak_social.owner_blocks WHERE owner_id=a AND blocked_id=c.author_id;END IF;RETURN jsonb_build_object('blocked',want);
 ELSE RAISE EXCEPTION 'unknown_action';
 END CASE;
END $$;
REVOKE ALL ON FUNCTION pelak_social.category_client_api(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_social.category_client_api(text,jsonb) TO anon,authenticated,service_role;
CREATE FUNCTION public.pelak_category_social_api_v1(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_social.category_client_api(p_action,p_data) $$;
REVOKE ALL ON FUNCTION public.pelak_category_social_api_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_category_social_api_v1(text,jsonb) TO anon,authenticated,service_role;
COMMIT;
