BEGIN;
-- CANDIDATE ONLY: additive private category preupload and idempotent first save.
-- Deploy only after inspecting exact active policy/schema, verified DB/Storage backup,
-- review and explicit permission for new Storage ACL/RPC. Never apply during local QA.
CREATE TABLE pelak_category_private.draft_reservations_v2 (
 id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 attempt_id uuid NOT NULL,
 category text NOT NULL CHECK(category IN ('services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates')),
 created_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT (pg_catalog.clock_timestamp()+interval '24 hours'),
 canceled_at timestamptz,
 materialized_at timestamptz,
 UNIQUE(owner_id,attempt_id),
 CHECK(canceled_at IS NULL OR materialized_at IS NULL));
ALTER TABLE pelak_category_private.draft_reservations_v2 ENABLE ROW LEVEL SECURITY;
-- No direct SELECT/UPDATE/INSERT/DELETE privilege nor table RLS policy, even for admins.
REVOKE ALL ON pelak_category_private.draft_reservations_v2 FROM PUBLIC,anon,authenticated;
CREATE INDEX pelak_category_reservation_owner_v2_idx ON pelak_category_private.draft_reservations_v2(owner_id,created_at);

CREATE FUNCTION pelak_category_private.reservation_state_v2(p_id uuid,p_category text,p_expires timestamptz,p_canceled timestamptz,p_materialized timestamptz)
 RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT pg_catalog.jsonb_build_object('id',p_id,'category',p_category,'expires_at',p_expires,
 'materialized',p_materialized IS NOT NULL,'state',CASE WHEN p_materialized IS NOT NULL THEN 'materialized'
 WHEN p_canceled IS NOT NULL THEN 'cancelled' WHEN p_expires<=pg_catalog.clock_timestamp() THEN 'expired' ELSE 'reserved' END)
 $$;
REVOKE ALL ON FUNCTION pelak_category_private.reservation_state_v2(uuid,text,timestamptz,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION pelak_category_private.reserve_draft_v2(p_category text,p_attempt_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); r pelak_category_private.draft_reservations_v2;
BEGIN
 IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
 IF p_attempt_id IS NULL OR p_category IS NULL OR p_category NOT IN ('services','car_wanted','motor','parts','property','newspaper','jobs','lost_items','lost_documents','roommates') THEN
  RAISE EXCEPTION 'PELAK_RESERVATION_INVALID' USING errcode='22023'; END IF;
 -- Lock owner before reservation/photo: same namespace as existing draft quota.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-owner:'||actor::text,0));
 SELECT * INTO r FROM pelak_category_private.draft_reservations_v2 WHERE owner_id=actor AND attempt_id=p_attempt_id;
 IF FOUND THEN
  IF r.category IS DISTINCT FROM p_category THEN RAISE EXCEPTION 'PELAK_RESERVATION_INVALID' USING errcode='22023'; END IF;
  RETURN pelak_category_private.reservation_state_v2(r.id,r.category,r.expires_at,r.canceled_at,r.materialized_at);
 END IF;
 IF (SELECT count(*) FROM pelak_category_private.draft_reservations_v2
     WHERE owner_id=actor AND created_at>=pg_catalog.clock_timestamp()-interval '24 hours')>=10 OR
    (SELECT count(*) FROM pelak_category_private.draft_reservations_v2 WHERE owner_id=actor
      AND canceled_at IS NULL AND materialized_at IS NULL AND expires_at>pg_catalog.clock_timestamp())>=3 THEN
  RAISE EXCEPTION 'PELAK_RESERVATION_LIMIT' USING errcode='22023'; END IF;
 INSERT INTO pelak_category_private.draft_reservations_v2(owner_id,attempt_id,category) VALUES(actor,p_attempt_id,p_category) RETURNING * INTO r;
 RETURN pelak_category_private.reservation_state_v2(r.id,r.category,r.expires_at,r.canceled_at,r.materialized_at);
END $$;

CREATE FUNCTION public.pelak_category_reservation_ready_v2()
 RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT auth.uid() IS NOT NULL $$;
CREATE FUNCTION public.pelak_category_reserve_draft_v2(p_category text,p_attempt_id uuid)
 RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.reserve_draft_v2(p_category,p_attempt_id) $$;

CREATE FUNCTION pelak_category_private.reserved_photo_insert_v2(p_name text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); d_id uuid; r pelak_category_private.draft_reservations_v2;
BEGIN
 -- No casts on untrusted path unless exact canonical UUID syntax passes.
 IF actor IS NULL OR p_name IS NULL OR p_name !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jpg$' THEN RETURN false; END IF;
 d_id:=pg_catalog.split_part(p_name,'/',1)::uuid;
 -- Fast ownership check before expensive locks. Recheck after obtaining locks.
 IF NOT EXISTS(SELECT 1 FROM pelak_category_private.draft_reservations_v2 WHERE id=d_id AND owner_id=actor AND materialized_at IS NULL) THEN RETURN false; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-owner:'||actor::text,0));
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-photo:'||d_id::text,0));
 SELECT * INTO r FROM pelak_category_private.draft_reservations_v2 WHERE id=d_id AND owner_id=actor;
 IF NOT FOUND OR r.materialized_at IS NOT NULL OR r.canceled_at IS NOT NULL OR r.expires_at<=pg_catalog.clock_timestamp() OR r.category='lost_documents'
  OR EXISTS(SELECT 1 FROM public.pelak_category_listing_drafts WHERE id=d_id) THEN RETURN false; END IF;
 RETURN (SELECT count(*)<8 FROM storage.objects o WHERE o.bucket_id='pelak-category-photos' AND pg_catalog.split_part(o.name,'/',1)=d_id::text)
 AND (SELECT count(*)<24 FROM storage.objects o JOIN pelak_category_private.draft_reservations_v2 x ON pg_catalog.split_part(o.name,'/',1)=x.id::text
      WHERE o.bucket_id='pelak-category-photos' AND x.owner_id=actor AND x.materialized_at IS NULL);
END $$;

CREATE FUNCTION pelak_category_private.reserved_photo_read_v2(p_name text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND COALESCE(p_name ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jpg$',false)
 AND EXISTS(SELECT 1 FROM pelak_category_private.draft_reservations_v2 r WHERE r.id::text=pg_catalog.split_part(p_name,'/',1)
 AND r.owner_id=auth.uid() AND r.materialized_at IS NULL AND r.category<>'lost_documents')
 $$;

CREATE FUNCTION pelak_category_private.reserved_photo_remove_v2(p_name text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();d_id uuid;
BEGIN
 IF actor IS NULL OR NOT pelak_category_private.reserved_photo_read_v2(p_name) THEN RETURN false; END IF;
 d_id:=pg_catalog.split_part(p_name,'/',1)::uuid;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-owner:'||actor::text,0));
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-photo:'||d_id::text,0));
 -- To allow explicit owner cleanup, expired/cancelled reservations retain private read/delete.
 RETURN pelak_category_private.reserved_photo_read_v2(p_name)
 AND NOT EXISTS(SELECT 1 FROM public.pelak_category_listing_drafts WHERE id=d_id);
END $$;
-- These are new permissive policies for the previously forbidden reservation namespace
-- ONLY; existing draft/approved/public read policies are untouched.
CREATE POLICY pelak_reserved_photo_insert_v2 ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='pelak-category-photos' AND pelak_category_private.reserved_photo_insert_v2(name));
CREATE POLICY pelak_reserved_photo_read_v2 ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='pelak-category-photos' AND pelak_category_private.reserved_photo_read_v2(name));
CREATE POLICY pelak_reserved_photo_remove_v2 ON storage.objects FOR DELETE TO authenticated
 USING(bucket_id='pelak-category-photos' AND pelak_category_private.reserved_photo_remove_v2(name));

CREATE FUNCTION pelak_category_private.reservation_draft_json_v2(p_id uuid,p_owner uuid)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT pg_catalog.jsonb_build_object('id',d.id,'category',d.category,'title',d.title,'city',d.city,'details',d.details,
   'status',d.status,'created_at',d.created_at,'intent',d.intent,'amount_toman',d.amount_toman,
   'photo_paths',d.photo_paths,'share_verified_phone',d.share_verified_phone)
 FROM public.pelak_category_listing_drafts d WHERE id=p_id AND owner_id=p_owner
 $$;
REVOKE ALL ON FUNCTION pelak_category_private.reservation_draft_json_v2(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION pelak_category_private.materialize_draft_v2(p_reservation_id uuid,p_category text,p_title text,p_city text,p_details text,
 p_intent text,p_amount_toman numeric,p_share_verified_phone boolean,p_photo_paths text[])
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();r pelak_category_private.draft_reservations_v2;outrow jsonb;
BEGIN
 IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
 -- Deny unknown/other-user IDs identically and avoid locking an attacker-chosen ID.
 IF p_reservation_id IS NULL OR NOT EXISTS(SELECT 1 FROM pelak_category_private.draft_reservations_v2 WHERE id=p_reservation_id AND owner_id=actor) THEN
  RAISE EXCEPTION 'PELAK_RESERVATION_INVALID' USING errcode='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-owner:'||actor::text,0));
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-photo:'||p_reservation_id::text,0));
 SELECT * INTO r FROM pelak_category_private.draft_reservations_v2 WHERE id=p_reservation_id AND owner_id=actor FOR UPDATE;
 IF NOT FOUND OR p_category IS DISTINCT FROM r.category THEN RAISE EXCEPTION 'PELAK_RESERVATION_INVALID' USING errcode='22023'; END IF;
 IF r.materialized_at IS NOT NULL THEN
  -- Retry never modifies fields/status or creates a second row. If the real draft
  -- disappeared, fail closed; NEVER recreate the consumed reservation.
  outrow:=pelak_category_private.reservation_draft_json_v2(r.id,actor);
  IF outrow IS NULL THEN RAISE EXCEPTION 'PELAK_RESERVATION_CONSUMED' USING errcode='22023'; END IF;
  RETURN outrow;
 END IF;
 IF r.canceled_at IS NOT NULL OR r.expires_at<=pg_catalog.clock_timestamp() THEN RAISE EXCEPTION 'PELAK_RESERVATION_EXPIRED' USING errcode='22023'; END IF;
 -- Match existing INSERT restrictions including the 30 drafts/24h rule; explicitly
 -- enforce since SECURITY DEFINER would otherwise bypass RLS.
 IF NOT pelak_category_private.allow_draft_insert(actor) THEN RAISE EXCEPTION 'PELAK_CATEGORY_DRAFT_LIMIT' USING errcode='22023'; END IF;
 IF p_title IS NULL OR pg_catalog.char_length(pg_catalog.btrim(p_title)) NOT BETWEEN 1 AND 100
 OR p_city IS NULL OR pg_catalog.char_length(pg_catalog.btrim(p_city)) NOT BETWEEN 1 AND 80
 OR p_details IS NULL OR pg_catalog.char_length(p_details)>1500
 OR p_intent IS NULL OR p_intent NOT IN('offer','wanted') OR p_share_verified_phone IS NULL
 OR p_photo_paths IS NULL OR pg_catalog.cardinality(p_photo_paths)>8 OR coalesce(pg_catalog.array_ndims(p_photo_paths),1)>1
 OR (r.category='lost_documents' AND pg_catalog.cardinality(p_photo_paths)<>0) THEN
 RAISE EXCEPTION 'PELAK_DRAFT_FIELDS_REQUIRED' USING errcode='22023'; END IF;
 -- Base table enforces category-specific intent/amount. Existing private assertion
 -- rejects absent or duplicate/cross-ID photos and matches existing review path.
 IF pg_catalog.cardinality(p_photo_paths)>0 THEN
  IF EXISTS(SELECT 1 FROM pg_catalog.unnest(p_photo_paths) p WHERE p IS NULL OR p !~ ('^'||r.id::text||'/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jpg$')) THEN
   RAISE EXCEPTION 'PELAK_RESERVATION_PHOTO_INVALID' USING errcode='22023'; END IF;
  PERFORM pelak_category_private.assert_photos(r.id,p_photo_paths);
 END IF;
 INSERT INTO public.pelak_category_listing_drafts(id,owner_id,category,title,city,details,intent,amount_toman,photo_paths,share_verified_phone,status)
 VALUES(r.id,actor,r.category,pg_catalog.btrim(p_title),pg_catalog.btrim(p_city),p_details,p_intent,p_amount_toman,p_photo_paths,p_share_verified_phone,'draft');
 UPDATE pelak_category_private.draft_reservations_v2 SET materialized_at=pg_catalog.clock_timestamp() WHERE id=r.id;
 RETURN pelak_category_private.reservation_draft_json_v2(r.id,actor);
END $$;
CREATE FUNCTION public.pelak_category_materialize_draft_v2(p_reservation_id uuid,p_category text,p_title text,p_city text,p_details text,
 p_intent text,p_amount_toman numeric,p_share_verified_phone boolean,p_photo_paths text[])
 RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT pelak_category_private.materialize_draft_v2(p_reservation_id,p_category,p_title,p_city,p_details,p_intent,p_amount_toman,p_share_verified_phone,p_photo_paths)
 $$;

CREATE FUNCTION pelak_category_private.cancel_reservation_v2(p_reservation_id uuid)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
 IF NOT EXISTS(SELECT 1 FROM pelak_category_private.draft_reservations_v2 WHERE id=p_reservation_id AND owner_id=actor) THEN RETURN false; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-owner:'||actor::text,0));
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-photo:'||p_reservation_id::text,0));
 UPDATE pelak_category_private.draft_reservations_v2 SET canceled_at=coalesce(canceled_at,pg_catalog.clock_timestamp())
 WHERE id=p_reservation_id AND owner_id=actor AND materialized_at IS NULL;
 RETURN FOUND;
END $$;
CREATE FUNCTION public.pelak_category_reservation_cancel_v2(p_reservation_id uuid)
 RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_category_private.cancel_reservation_v2(p_reservation_id) $$;

-- Offer owner-only recovery of abandoned uploads even if browser lost its attempt ID.
-- No data is removed automatically; the Storage SDK (not SQL) must explicitly
-- delete only the returned object's path on user action. Include cancelled/expired
-- reservations only; never expose or remove attached/real-draft files.
CREATE FUNCTION pelak_category_private.abandoned_reservation_photos_v2()
 RETURNS TABLE(reservation_id uuid,category text,path text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT r.id,r.category,o.name FROM pelak_category_private.draft_reservations_v2 r
 JOIN storage.objects o ON o.bucket_id='pelak-category-photos' AND pg_catalog.split_part(o.name,'/',1)=r.id::text
 WHERE auth.uid() IS NOT NULL AND r.owner_id=auth.uid() AND r.materialized_at IS NULL
 AND (r.canceled_at IS NOT NULL OR r.expires_at<=pg_catalog.clock_timestamp())
 AND NOT EXISTS(SELECT 1 FROM public.pelak_category_listing_drafts d WHERE d.id=r.id)
 ORDER BY r.created_at,o.name LIMIT 24
 $$;
CREATE FUNCTION public.pelak_category_abandoned_photos_v2()
 RETURNS TABLE(reservation_id uuid,category text,path text)
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM pelak_category_private.abandoned_reservation_photos_v2() $$;

REVOKE ALL ON FUNCTION
 pelak_category_private.reserve_draft_v2(text,uuid),public.pelak_category_reservation_ready_v2(),public.pelak_category_reserve_draft_v2(text,uuid),
 pelak_category_private.reserved_photo_insert_v2(text),pelak_category_private.reserved_photo_read_v2(text),pelak_category_private.reserved_photo_remove_v2(text),
 pelak_category_private.materialize_draft_v2(uuid,text,text,text,text,text,numeric,boolean,text[]),public.pelak_category_materialize_draft_v2(uuid,text,text,text,text,text,numeric,boolean,text[]),
 pelak_category_private.cancel_reservation_v2(uuid),public.pelak_category_reservation_cancel_v2(uuid),
 pelak_category_private.abandoned_reservation_photos_v2(),public.pelak_category_abandoned_photos_v2()
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION
 pelak_category_private.reserve_draft_v2(text,uuid),public.pelak_category_reservation_ready_v2(),public.pelak_category_reserve_draft_v2(text,uuid),
 pelak_category_private.reserved_photo_insert_v2(text),pelak_category_private.reserved_photo_read_v2(text),pelak_category_private.reserved_photo_remove_v2(text),
 pelak_category_private.materialize_draft_v2(uuid,text,text,text,text,text,numeric,boolean,text[]),public.pelak_category_materialize_draft_v2(uuid,text,text,text,text,text,numeric,boolean,text[]),
 pelak_category_private.cancel_reservation_v2(uuid),public.pelak_category_reservation_cancel_v2(uuid),
 pelak_category_private.abandoned_reservation_photos_v2(),public.pelak_category_abandoned_photos_v2()
 TO authenticated;
COMMIT;
