-- Draft only. Existing Storage schema remains unchanged. New bucket managed with Storage API, private.
CREATE OR REPLACE FUNCTION public.pelak_card_thumb_resolve_v1(
 p_kind text,p_listing_id uuid,p_slot integer,p_width integer)
RETURNS TABLE(source_bucket text,source_path text,source_id uuid,source_version text,
 source_owner text, source_bytes bigint, thumb_path text, thumb_id uuid, thumb_version text, thumb_bytes bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $f$
 WITH target AS (
  SELECT 'car-images'::text bucket,l.image_paths[p_slot] path,l.user_id owner,l.id
  FROM public.listings l WHERE p_kind='car' AND l.id=p_listing_id
    AND l.listing_status='published' AND (l.expires_at IS NULL OR l.expires_at>now())
  UNION ALL
  SELECT 'pelak-category-photos'::text,p.photo_paths[p_slot],d.owner_id,p.id
  FROM public.pelak_category_public_listings p JOIN public.pelak_category_listing_drafts d ON d.id=p.id
  WHERE p_kind='category' AND p.id=p_listing_id
    AND p.category IN ('services','motor','property','parts','car_wanted','newspaper','jobs')
    AND p.intent IN ('offer','wanted') AND p.published_at<=now() AND btrim(p.title)<>'' AND btrim(p.city)<>''
    AND (p.expires_at>now() OR (p.expires_at IS NULL AND p.intent='offer' AND EXISTS(
      SELECT 1 FROM public.pelak_public_category_storefronts s
      WHERE s.id=p.storefront_id AND s.published_at<=now()
      AND s.category IN ('business','motor','parts','property')
      AND (s.category=p.category OR (p.category='services' AND s.category='business')))))
 ), source AS (
  SELECT t.bucket,t.path,o.id,o.version,o.owner_id,(CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,10}$' THEN (o.metadata->>'size')::bigint ELSE 0 END) source_bytes,
    ('v1/'||o.id::text||'/'||o.version||'/'||p_width::text||'.webp') key
  FROM target t JOIN storage.objects o ON o.bucket_id=t.bucket AND o.name=t.path
  WHERE p_slot BETWEEN 1 AND 8 AND p_width IN (320,400)
    AND o.version ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    AND o.owner_id ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
    AND o.metadata->>'mimetype' IN ('image/jpeg','image/webp','image/png')
    AND (CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,10}$' THEN (o.metadata->>'size')::bigint ELSE 0 END) BETWEEN 1 AND 10485760
    AND (
      (t.bucket='car-images' AND split_part(t.path,'/',1)=o.owner_id
       AND (o.owner_id=t.owner::text OR split_part(t.path,'/',2)=t.id::text))
      OR (t.bucket='pelak-category-photos' AND split_part(t.path,'/',1)=t.id::text AND t.path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.]jpg$' AND o.owner_id=t.owner::text)
    )
 )
 SELECT s.bucket,s.path,s.id,s.version,s.owner_id,s.source_bytes,s.key,d.id,d.version,
  CASE WHEN d.id IS NOT NULL THEN (d.metadata->>'size')::bigint ELSE NULL END
 FROM source s LEFT JOIN storage.objects d ON d.bucket_id='pelak-card-thumbs' AND d.name=s.key
   AND d.metadata->>'mimetype'='image/webp'
   AND d.version ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   AND (CASE WHEN d.metadata->>'size' ~ '^[0-9]{1,7}$' THEN (d.metadata->>'size')::bigint ELSE 0 END)
       BETWEEN 1 AND (CASE WHEN p_width=320 THEN 65536 ELSE 98304 END)
 LIMIT 1
$f$;
REVOKE ALL ON FUNCTION public.pelak_card_thumb_resolve_v1(text,uuid,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_card_thumb_resolve_v1(text,uuid,integer,integer) TO service_role;

CREATE SCHEMA IF NOT EXISTS pelak_thumb_private;
REVOKE ALL ON SCHEMA pelak_thumb_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA pelak_thumb_private TO service_role;
CREATE TABLE pelak_thumb_private.claims(
 thumb_path text PRIMARY KEY,lease_token uuid NOT NULL,lease_until timestamptz NOT NULL,
 CHECK (thumb_path ~ '^v1/[a-f0-9-]{36}/[a-f0-9-]{36}/(320|400)[.]webp$')
);
ALTER TABLE pelak_thumb_private.claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_thumb_private.claims FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON pelak_thumb_private.claims TO service_role;
CREATE OR REPLACE FUNCTION public.pelak_card_thumb_claim_v1(
 p_kind text,p_listing_id uuid,p_slot integer,p_width integer,p_path text,p_token uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
DECLARE target record; claimed text; total_bytes bigint; thumb_bytes bigint; reserved bigint; unknown_count bigint; need bigint;
BEGIN
 SELECT * INTO target FROM public.pelak_card_thumb_resolve_v1(p_kind,p_listing_id,p_slot,p_width);
 IF NOT FOUND OR target.source_bytes>5242880 OR target.thumb_id IS NOT NULL OR EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='pelak-card-thumbs' AND o.name=target.thumb_path) OR p_token IS NULL OR target.thumb_path IS DISTINCT FROM p_path THEN RETURN false; END IF;
 -- Serialize cap reservation only, never hold DB lock across HTTP/download.
 PERFORM pg_advisory_xact_lock(58340017);
 SELECT count(*) FILTER(WHERE NOT coalesce(metadata->>'size' ~ '^[0-9]{1,14}$',false)),
   coalesce(sum(CASE WHEN metadata->>'size' ~ '^[0-9]{1,14}$' THEN (metadata->>'size')::bigint ELSE 0 END),0),
   coalesce(sum(CASE WHEN bucket_id='pelak-card-thumbs' AND metadata->>'size' ~ '^[0-9]{1,14}$' THEN (metadata->>'size')::bigint ELSE 0 END),0)
 INTO unknown_count,total_bytes,thumb_bytes FROM storage.objects;
 SELECT coalesce(sum(CASE WHEN thumb_path LIKE '%/320.webp' THEN 65536 ELSE 98304 END),0) INTO reserved
 FROM pelak_thumb_private.claims WHERE lease_until>clock_timestamp();
 need := CASE WHEN p_width=320 THEN 65536 ELSE 98304 END;
 IF unknown_count>0 OR thumb_bytes+reserved+need>30000000 OR total_bytes+reserved+need>800000000 THEN RETURN false; END IF;
 INSERT INTO pelak_thumb_private.claims(thumb_path,lease_token,lease_until)
 VALUES(target.thumb_path,p_token,clock_timestamp()+interval '5 minutes')
 ON CONFLICT(thumb_path) DO UPDATE SET lease_token=excluded.lease_token,lease_until=excluded.lease_until
 WHERE claims.lease_until<=clock_timestamp()
 RETURNING thumb_path INTO claimed;
 RETURN claimed IS NOT NULL;
END;
$f$;
CREATE OR REPLACE FUNCTION public.pelak_card_thumb_release_v1(p_path text,p_token uuid)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $f$
 WITH released AS (DELETE FROM pelak_thumb_private.claims WHERE thumb_path=p_path AND lease_token=p_token RETURNING 1)
 SELECT EXISTS(SELECT 1 FROM released)
$f$;
REVOKE ALL ON FUNCTION public.pelak_card_thumb_claim_v1(text,uuid,integer,integer,text,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.pelak_card_thumb_release_v1(text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_card_thumb_claim_v1(text,uuid,integer,integer,text,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.pelak_card_thumb_release_v1(text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.pelak_card_thumb_defer_v1(p_path text,p_token uuid)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $f$
 WITH deferred AS (UPDATE pelak_thumb_private.claims SET lease_until=clock_timestamp()+interval '24 hours' WHERE thumb_path=p_path AND lease_token=p_token RETURNING 1)
 SELECT EXISTS(SELECT 1 FROM deferred)
$f$;
REVOKE ALL ON FUNCTION public.pelak_card_thumb_defer_v1(text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_card_thumb_defer_v1(text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.pelak_card_thumb_candidates_v1(p_limit integer DEFAULT 1)
RETURNS TABLE(kind text,listing_id uuid,slot integer,width integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $f$
 WITH ids AS (
  SELECT 'car'::text kind,l.id,cardinality(l.image_paths) slots FROM public.listings l
  WHERE l.listing_status='published' AND (l.expires_at IS NULL OR l.expires_at>now())
  UNION ALL SELECT 'category',p.id,cardinality(p.photo_paths) FROM public.pelak_category_public_listings p
  WHERE p.category IN ('services','motor','property','parts','car_wanted','newspaper','jobs')
    AND (p.expires_at IS NULL OR p.expires_at>now())
 ), variants AS (
  SELECT i.kind,i.id,s.n slot,w.n width FROM ids i CROSS JOIN LATERAL generate_series(1,least(i.slots,8)) s(n) CROSS JOIN (VALUES(320),(400)) w(n)
 )
 SELECT v.kind,v.id,v.slot,v.width FROM variants v CROSS JOIN LATERAL public.pelak_card_thumb_resolve_v1(v.kind,v.id,v.slot,v.width) r
 WHERE r.thumb_id IS NULL AND r.source_bytes<=5242880 AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='pelak-card-thumbs' AND o.name=r.thumb_path) AND NOT EXISTS(SELECT 1 FROM pelak_thumb_private.claims c WHERE c.thumb_path=r.thumb_path AND c.lease_until>now())
 ORDER BY v.slot,v.width,v.kind,v.id LIMIT greatest(0,least(coalesce(p_limit,1),3))
$f$;
CREATE OR REPLACE FUNCTION public.pelak_card_thumb_stale_v1(p_path text DEFAULT NULL,p_limit integer DEFAULT 3)
RETURNS TABLE(thumb_path text,thumb_id uuid,thumb_version text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $f$
 SELECT t.name,t.id,t.version FROM storage.objects t
 WHERE t.bucket_id='pelak-card-thumbs' AND t.updated_at<now()-interval '24 hours'
 AND t.name ~ '^v1/[a-f0-9-]{36}/[a-f0-9-]{36}/(320|400)[.]webp$'
 AND (p_path IS NULL OR t.name=p_path)
 AND NOT EXISTS(
  SELECT 1 FROM storage.objects s
  WHERE s.id::text=split_part(t.name,'/',2) AND s.version=split_part(t.name,'/',3)
  AND ((s.bucket_id='car-images' AND EXISTS(SELECT 1 FROM public.listings l WHERE l.listing_status='published' AND (l.expires_at IS NULL OR l.expires_at>now()) AND l.image_paths @> ARRAY[s.name]))
    OR (s.bucket_id='pelak-category-photos' AND EXISTS(SELECT 1 FROM public.pelak_category_public_listings p WHERE (p.expires_at IS NULL OR p.expires_at>now()) AND p.photo_paths @> ARRAY[s.name])))
 )
 ORDER BY t.updated_at,t.name LIMIT greatest(0,least(coalesce(p_limit,3),3))
$f$;
REVOKE ALL ON FUNCTION public.pelak_card_thumb_candidates_v1(integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.pelak_card_thumb_stale_v1(text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_card_thumb_candidates_v1(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.pelak_card_thumb_stale_v1(text,integer) TO service_role;

CREATE TABLE pelak_thumb_private.read_budget(
 utc_day date PRIMARY KEY,requests integer NOT NULL CHECK(requests>=0 AND requests<=500),
 reserved_bytes bigint NOT NULL CHECK(reserved_bytes>=0 AND reserved_bytes<=50000000)
);
ALTER TABLE pelak_thumb_private.read_budget ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_thumb_private.read_budget FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON pelak_thumb_private.read_budget TO service_role;
CREATE OR REPLACE FUNCTION public.pelak_card_thumb_reserve_read_v1(p_width integer)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
DECLARE day date:=(clock_timestamp() AT TIME ZONE 'UTC')::date; need bigint; reserved date;
BEGIN
 IF p_width NOT IN (320,400) OR p_width IS NULL THEN RETURN false; END IF;
 need:=CASE WHEN p_width=320 THEN 65536 ELSE 98304 END;
 INSERT INTO pelak_thumb_private.read_budget(utc_day,requests,reserved_bytes) VALUES(day,1,need)
 ON CONFLICT(utc_day) DO UPDATE SET requests=read_budget.requests+1,reserved_bytes=read_budget.reserved_bytes+need
 WHERE read_budget.requests<500 AND read_budget.reserved_bytes+need<=50000000
 RETURNING utc_day INTO reserved;
 RETURN reserved IS NOT NULL;
END;
$f$;
CREATE OR REPLACE FUNCTION public.pelak_card_thumb_prune_bookkeeping_v1()
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $f$
 DELETE FROM pelak_thumb_private.read_budget WHERE utc_day<(now() AT TIME ZONE 'UTC')::date-40;
 DELETE FROM pelak_thumb_private.claims WHERE lease_until<now()-interval '2 days';
$f$;
REVOKE ALL ON FUNCTION public.pelak_card_thumb_reserve_read_v1(integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.pelak_card_thumb_prune_bookkeeping_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_card_thumb_reserve_read_v1(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.pelak_card_thumb_prune_bookkeeping_v1() TO service_role;
