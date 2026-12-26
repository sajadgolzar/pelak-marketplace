-- DRAFT ONLY. Apply to a disposable database first. No table or feature is enabled
-- in production without separately approved backup, verification and activation.
BEGIN;
CREATE TABLE IF NOT EXISTS pelak_social.storefront_feature_config(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO pelak_social.storefront_feature_config(singleton,enabled) VALUES(true,false) ON CONFLICT(singleton) DO NOTHING;
CREATE TABLE IF NOT EXISTS pelak_social.storefront_votes(
 kind text NOT NULL CHECK(kind IN ('store','showroom')),target_id uuid NOT NULL,user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 vote smallint NOT NULL CHECK(vote IN (-1,1)), PRIMARY KEY(kind,target_id,user_id));
CREATE TABLE IF NOT EXISTS pelak_social.storefront_bookmarks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),kind text NOT NULL CHECK(kind IN ('store','showroom')),target_id uuid NOT NULL,user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind,target_id,user_id));
CREATE INDEX IF NOT EXISTS storefront_bookmarks_user_order ON pelak_social.storefront_bookmarks(user_id,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS pelak_social.storefront_comments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),kind text NOT NULL CHECK(kind IN ('store','showroom')),target_id uuid NOT NULL,author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 parent_id uuid REFERENCES pelak_social.storefront_comments(id) ON DELETE CASCADE,reply_to_id uuid REFERENCES pelak_social.storefront_comments(id) ON DELETE SET NULL,
 body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 500),
 status text NOT NULL DEFAULT 'visible' CHECK(status IN ('visible','hidden','deleted')),created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS storefront_comment_target_order ON pelak_social.storefront_comments(kind,target_id,parent_id,created_at DESC,id DESC) WHERE status='visible';
CREATE INDEX IF NOT EXISTS storefront_comment_actor_rate ON pelak_social.storefront_comments(author_id,created_at DESC);
CREATE TABLE IF NOT EXISTS pelak_social.storefront_comment_likes(comment_id uuid REFERENCES pelak_social.storefront_comments(id) ON DELETE CASCADE,user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,PRIMARY KEY(comment_id,user_id));
CREATE TABLE IF NOT EXISTS pelak_social.storefront_reports(comment_id uuid REFERENCES pelak_social.storefront_comments(id) ON DELETE CASCADE,reporter_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
 reason text NOT NULL CHECK(reason IN ('spam','abuse','fraud','threat','privacy','off_topic','other')),status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(comment_id,reporter_id));
CREATE INDEX IF NOT EXISTS storefront_reports_open ON pelak_social.storefront_reports(created_at DESC) WHERE status='open';

ALTER TABLE pelak_social.storefront_feature_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.storefront_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.storefront_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.storefront_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.storefront_comment_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE pelak_social.storefront_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_social.storefront_feature_config,pelak_social.storefront_votes,pelak_social.storefront_bookmarks,pelak_social.storefront_comments,pelak_social.storefront_comment_likes,pelak_social.storefront_reports FROM PUBLIC,anon,authenticated;
-- All direct table access is denied. Owner-scoped policies are a secondary guard;
-- the sole exposed RPC also checks the actor and exact public target on every call.
DROP POLICY IF EXISTS storefront_votes_own ON pelak_social.storefront_votes;
CREATE POLICY storefront_votes_own ON pelak_social.storefront_votes TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
DROP POLICY IF EXISTS storefront_bookmarks_own ON pelak_social.storefront_bookmarks;
CREATE POLICY storefront_bookmarks_own ON pelak_social.storefront_bookmarks TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
DROP POLICY IF EXISTS storefront_comments_own ON pelak_social.storefront_comments;
CREATE POLICY storefront_comments_own ON pelak_social.storefront_comments TO authenticated USING(author_id=auth.uid()) WITH CHECK(author_id=auth.uid());
DROP POLICY IF EXISTS storefront_comment_likes_own ON pelak_social.storefront_comment_likes;
CREATE POLICY storefront_comment_likes_own ON pelak_social.storefront_comment_likes TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
DROP POLICY IF EXISTS storefront_reports_own ON pelak_social.storefront_reports;
CREATE POLICY storefront_reports_own ON pelak_social.storefront_reports TO authenticated USING(reporter_id=auth.uid()) WITH CHECK(reporter_id=auth.uid());

-- Stable internal IDs: category storefront id, dealership owner UUID. Only the
-- public id/slug is accepted by the gateway or returned to the browser.
-- Match existing directory visibility; an unpublished/withdrawn row is absent.
CREATE OR REPLACE FUNCTION pelak_social.storefront_targets()
RETURNS TABLE(kind text,target_id uuid,owner_id uuid,public_key text,name text)
LANGUAGE sql STABLE SET search_path=''
AS $f$
 SELECT 'store'::text,p.id,d.owner_id,p.id::text,p.name
 FROM public.pelak_public_category_storefronts p JOIN public.pelak_storefront_drafts d ON d.id=p.id
 UNION ALL
 SELECT 'showroom'::text,p.user_id,p.user_id,p.slug,p.business_name
 FROM public.pelak_dealer_profiles p
 WHERE p.slug ~ '^[A-Za-z0-9-]{4,100}$' AND p.status IN ('pending','approved')
 AND (p.free_profile_public OR (p.status='approved' AND EXISTS(
 SELECT 1 FROM public.pelak_dealer_subscriptions s JOIN public.admin_roles a ON a.user_id=s.payment_verified_by AND a.role='super_admin'
 WHERE s.dealer_id=p.user_id AND s.status='active' AND s.plan IN ('pro','vip') AND s.paid_amount>0 AND s.starts_at<=now() AND s.ends_at>now())));
$f$;
REVOKE ALL ON FUNCTION pelak_social.storefront_targets() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.pelak_storefront_social_api_v1(p_action text,p_data jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 actor uuid:=auth.uid(); k text:=p_data->>'target_kind'; request_key text:=p_data->>'target_key'; t uuid; owner uuid;
 enabled boolean; v integer; want boolean; result jsonb; c pelak_social.storefront_comments%ROWTYPE;
 cid uuid; parent uuid; reply uuid; before_time timestamptz; before_id uuid; txt text; reason text; command text;
BEGIN
 SELECT cfg.enabled INTO enabled FROM pelak_social.storefront_feature_config cfg WHERE cfg.singleton;
 IF p_action='status' THEN RETURN jsonb_build_object('enabled',coalesce(enabled,false));END IF;
 IF enabled IS DISTINCT FROM true THEN RAISE EXCEPTION 'Store interactions unavailable' USING ERRCODE='42501'; END IF;
 IF p_action='showroom_counts' THEN
  IF jsonb_typeof(p_data->'slugs') IS DISTINCT FROM 'array' OR jsonb_array_length(p_data->'slugs')>25 THEN RAISE EXCEPTION 'Invalid showroom batch' USING ERRCODE='22023';END IF;
  SELECT coalesce(jsonb_object_agg(tg.public_key,(SELECT count(*) FROM public.listings l WHERE l.user_id=tg.owner_id AND l.listing_status='published' AND (l.expires_at IS NULL OR l.expires_at>now()))),'{}'::jsonb) INTO result
  FROM pelak_social.storefront_targets() tg WHERE tg.kind='showroom' AND tg.public_key IN (SELECT jsonb_array_elements_text(p_data->'slugs'));
  RETURN result;
 END IF;
 IF p_action NOT IN ('stats','comments') AND (actor IS NULL OR coalesce(auth.jwt()->>'is_anonymous','false')='true') THEN RAISE insufficient_privilege;END IF;
 IF coalesce(auth.jwt()->>'is_anonymous','false')='true' THEN actor:=NULL;END IF;
 IF p_action IN ('moderation_queue','moderate') THEN
  IF public.pelak_my_admin_role()::text NOT IN ('super_admin','admin','moderator') OR public.pelak_my_admin_role() IS NULL THEN RAISE insufficient_privilege; END IF;
  IF p_action='moderation_queue' THEN
   SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO result FROM (
    SELECT c1.id,c1.kind,coalesce(tg.public_key,'') AS key,coalesce(tg.name,'فروشگاه در دسترس نیست') AS name,c1.body,c1.status,count(r.*) AS reports,array_agg(DISTINCT r.reason) AS reasons
    FROM pelak_social.storefront_reports r JOIN pelak_social.storefront_comments c1 ON c1.id=r.comment_id
    LEFT JOIN pelak_social.storefront_targets() tg ON tg.kind=c1.kind AND tg.target_id=c1.target_id
    WHERE r.status='open' GROUP BY c1.id,tg.public_key,tg.name ORDER BY max(r.created_at) DESC LIMIT 50
   ) x; RETURN result;
  END IF;
  cid:=(p_data->>'comment_id')::uuid;command:=p_data->>'action';
  IF command NOT IN ('hide','restore','dismiss') OR command IS NULL THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';END IF;
  PERFORM 1 FROM pelak_social.storefront_reports r WHERE r.comment_id=cid AND r.status='open' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Open report unavailable' USING ERRCODE='22023';END IF;
  IF command='hide' THEN UPDATE pelak_social.storefront_comments SET status='hidden' WHERE id=cid AND status='visible';
  ELSIF command='restore' THEN UPDATE pelak_social.storefront_comments SET status='visible' WHERE id=cid AND status='hidden';END IF;
  UPDATE pelak_social.storefront_reports SET status='closed' WHERE comment_id=cid AND status='open';
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_action='my_bookmarks' THEN
  before_time:=nullif(p_data->>'before','')::timestamptz;before_id:=nullif(p_data->>'before_id','')::uuid;
  IF (before_time IS NULL)<>(before_id IS NULL) THEN RAISE EXCEPTION 'Invalid page' USING ERRCODE='22023';END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.cursor DESC),'[]'::jsonb) INTO result FROM (
   SELECT b.kind,tg.public_key AS key,tg.name,b.created_at,b.id AS cursor
   FROM pelak_social.storefront_bookmarks b JOIN pelak_social.storefront_targets() tg ON tg.kind=b.kind AND tg.target_id=b.target_id
   WHERE b.user_id=actor AND (before_time IS NULL OR (b.created_at,b.id)<(before_time,before_id))
   ORDER BY b.created_at DESC,b.id DESC LIMIT 20
  ) x;RETURN result;
 END IF;
 IF k IS NULL OR request_key IS NULL OR ((k='store' AND request_key !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$') OR (k='showroom' AND request_key !~* '^[a-z0-9-]{4,100}$') OR k NOT IN ('store','showroom')) THEN RAISE EXCEPTION 'Invalid storefront' USING ERRCODE='22023';END IF;
 SELECT tg.target_id,tg.owner_id INTO t,owner FROM pelak_social.storefront_targets() tg WHERE tg.kind=k AND tg.public_key=request_key LIMIT 1;
 IF t IS NULL THEN RAISE EXCEPTION 'Store unavailable' USING ERRCODE='22023';END IF;
 IF p_action='stats' THEN
  SELECT jsonb_build_object('likes',count(*) FILTER(WHERE vote=1),'dislikes',count(*) FILTER(WHERE vote=-1),'my_vote',coalesce(max(vote) FILTER(WHERE user_id=actor),0),
   'bookmarked',EXISTS(SELECT 1 FROM pelak_social.storefront_bookmarks b WHERE b.kind=k AND b.target_id=t AND b.user_id=actor),
   'comments',(SELECT count(*) FROM pelak_social.storefront_comments c1 WHERE c1.kind=k AND c1.target_id=t AND c1.status='visible' AND (c1.parent_id IS NULL OR EXISTS (SELECT 1 FROM pelak_social.storefront_comments parent1 WHERE parent1.id=c1.parent_id AND parent1.status='visible'))),
   'is_owner',coalesce(actor=owner,false))
  INTO result FROM pelak_social.storefront_votes w WHERE w.kind=k AND w.target_id=t; RETURN result;
 ELSIF p_action='vote' THEN
  IF actor IS NOT DISTINCT FROM owner THEN RAISE insufficient_privilege;END IF;
  v:=(p_data->>'vote')::integer;IF v IS NULL OR v NOT IN (-1,0,1) THEN RAISE EXCEPTION 'Invalid vote' USING ERRCODE='22023';END IF;
  IF v=0 THEN DELETE FROM pelak_social.storefront_votes w WHERE w.kind=k AND w.target_id=t AND w.user_id=actor;
  ELSE INSERT INTO pelak_social.storefront_votes(kind,target_id,user_id,vote) VALUES(k,t,actor,v) ON CONFLICT(kind,target_id,user_id) DO UPDATE SET vote=excluded.vote;END IF;
  RETURN jsonb_build_object('ok',true);
 ELSIF p_action='bookmark' THEN
  IF jsonb_typeof(p_data->'saved') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid bookmark' USING ERRCODE='22023';END IF;
  want:=(p_data->>'saved')::boolean;
  IF want THEN INSERT INTO pelak_social.storefront_bookmarks(kind,target_id,user_id) VALUES(k,t,actor) ON CONFLICT(kind,target_id,user_id) DO NOTHING;
  ELSE DELETE FROM pelak_social.storefront_bookmarks b WHERE b.kind=k AND b.target_id=t AND b.user_id=actor;END IF;
  RETURN jsonb_build_object('saved',want);
 ELSIF p_action='comments' THEN
  parent:=nullif(p_data->>'parent_id','')::uuid;before_time:=nullif(p_data->>'before','')::timestamptz;before_id:=nullif(p_data->>'before_id','')::uuid;
  IF (before_time IS NULL)<>(before_id IS NULL) THEN RAISE EXCEPTION 'Invalid page' USING ERRCODE='22023';END IF;
  IF parent IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pelak_social.storefront_comments q WHERE q.id=parent AND q.kind=k AND q.target_id=t AND q.status='visible' AND q.parent_id IS NULL) THEN RETURN '[]'::jsonb;END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id DESC),'[]'::jsonb) INTO result FROM (
   SELECT q.id,q.parent_id,q.reply_to_id,q.body,q.created_at,coalesce(nullif(btrim(p.display_name),''),'کاربر پلاک') AS display_name,p.avatar_path,p.updated_at AS avatar_version,
   q.author_id=owner AS is_seller,coalesce(q.author_id=actor,false) AS is_mine,
   (SELECT count(*) FROM pelak_social.storefront_comment_likes z WHERE z.comment_id=q.id) AS likes,
   EXISTS(SELECT 1 FROM pelak_social.storefront_comment_likes z WHERE z.comment_id=q.id AND z.user_id=actor) AS liked,
   (SELECT count(*) FROM pelak_social.storefront_comments z WHERE z.parent_id=q.id AND z.status='visible') AS replies
   FROM pelak_social.storefront_comments q LEFT JOIN pelak_social.profiles p ON p.user_id=q.author_id
   WHERE q.kind=k AND q.target_id=t AND q.status='visible' AND q.parent_id IS NOT DISTINCT FROM parent
   AND (before_time IS NULL OR (q.created_at,q.id)<(before_time,before_id)) ORDER BY q.created_at DESC,q.id DESC LIMIT 20
  ) x;RETURN result;
 ELSIF p_action='post' THEN
  txt:=btrim(coalesce(p_data->>'body',''));IF char_length(txt) NOT BETWEEN 1 AND 500 OR p_data->'public_confirmed' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Invalid comment' USING ERRCODE='22023';END IF;
  IF EXISTS(SELECT 1 FROM pelak_social.owner_blocks b WHERE b.owner_id=owner AND b.blocked_id=actor) THEN RAISE insufficient_privilege;END IF;
  -- Serialize this user's posting limit across simultaneous requests.
  PERFORM pg_advisory_xact_lock(hashtext('storefront-comments'),hashtext(actor::text));
  IF (SELECT count(*) FROM pelak_social.storefront_comments q WHERE q.author_id=actor AND q.created_at>now()-interval '1 minute')>=5 OR
     (SELECT count(*) FROM pelak_social.storefront_comments q WHERE q.author_id=actor AND q.created_at>now()-interval '1 day')>=50 THEN RAISE EXCEPTION 'Comment limit' USING ERRCODE='22023';END IF;
  reply:=nullif(p_data->>'reply_to_id','')::uuid;parent:=NULL;
  IF reply IS NOT NULL THEN
   SELECT q.* INTO c FROM pelak_social.storefront_comments q WHERE q.id=reply AND q.kind=k AND q.target_id=t AND q.status='visible';
   IF NOT FOUND THEN RAISE EXCEPTION 'Reply unavailable' USING ERRCODE='22023';END IF;
   parent:=coalesce(c.parent_id,c.id);
   IF NOT EXISTS(SELECT 1 FROM pelak_social.storefront_comments q WHERE q.id=parent AND q.kind=k AND q.target_id=t AND q.status='visible' AND q.parent_id IS NULL) THEN RAISE EXCEPTION 'Reply unavailable' USING ERRCODE='22023';END IF;
  END IF;
  INSERT INTO pelak_social.storefront_comments(kind,target_id,author_id,parent_id,reply_to_id,body) VALUES(k,t,actor,parent,reply,txt) RETURNING id INTO cid;
  RETURN jsonb_build_object('ok',true,'id',cid);
 ELSIF p_action IN ('like','report','delete_own','owner_hide','owner_block') THEN
  cid:=(p_data->>'comment_id')::uuid;
  SELECT q.* INTO c FROM pelak_social.storefront_comments q WHERE q.id=cid AND q.kind=k AND q.target_id=t AND q.status='visible' AND (q.parent_id IS NULL OR EXISTS (SELECT 1 FROM pelak_social.storefront_comments z WHERE z.id=q.parent_id AND z.status='visible'));
  IF NOT FOUND THEN RAISE EXCEPTION 'Comment unavailable' USING ERRCODE='22023';END IF;
  IF p_action='like' THEN
   IF jsonb_typeof(p_data->'liked') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid like' USING ERRCODE='22023';END IF;
   IF (p_data->>'liked')::boolean THEN INSERT INTO pelak_social.storefront_comment_likes(comment_id,user_id) VALUES(cid,actor) ON CONFLICT DO NOTHING;
   ELSE DELETE FROM pelak_social.storefront_comment_likes q WHERE q.comment_id=cid AND q.user_id=actor;END IF;
  ELSIF p_action='report' THEN
   reason:=p_data->>'reason';IF actor=c.author_id OR reason IS NULL OR reason NOT IN ('spam','abuse','fraud','threat','privacy','off_topic','other') THEN RAISE insufficient_privilege;END IF;
   INSERT INTO pelak_social.storefront_reports(comment_id,reporter_id,reason) VALUES(cid,actor,reason) ON CONFLICT DO NOTHING;
  ELSIF p_action='delete_own' THEN
   IF actor IS DISTINCT FROM c.author_id THEN RAISE insufficient_privilege;END IF;
   UPDATE pelak_social.storefront_comments SET status='deleted' WHERE id=cid AND author_id=actor;
  ELSIF p_action='owner_hide' THEN
   IF actor IS DISTINCT FROM owner OR actor=c.author_id THEN RAISE insufficient_privilege;END IF;
   UPDATE pelak_social.storefront_comments SET status='hidden' WHERE id=cid;
  ELSE
   IF actor IS DISTINCT FROM owner OR actor=c.author_id OR p_data->'block' IS DISTINCT FROM 'true'::jsonb THEN RAISE insufficient_privilege;END IF;
   INSERT INTO pelak_social.owner_blocks(owner_id,blocked_id) VALUES(owner,c.author_id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN jsonb_build_object('ok',true);
 ELSE RAISE EXCEPTION 'Unknown action' USING ERRCODE='22023';END IF;
END
$f$;
REVOKE ALL ON FUNCTION public.pelak_storefront_social_api_v1(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pelak_storefront_social_api_v1(text,jsonb) TO anon,authenticated;
-- Activation is a separate, explicitly authorized operation, never done by this migration.
COMMIT;
