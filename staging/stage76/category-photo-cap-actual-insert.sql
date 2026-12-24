-- Stage 7.6 preview only. Existing RLS stays in place. Supabase Storage API can
-- authorize in one transaction and write metadata in another, so policy-only
-- locks are insufficient. Guard the actual INSERT only for unmaterialized
-- category reservations. Never mutate/delete storage metadata from SQL.
-- See https://supabase.com/docs/guides/storage/uploads/faq (prevent writes with a trigger).
BEGIN;
CREATE FUNCTION pelak_category_private.enforce_reserved_photo_cap_on_insert_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d_id uuid; r pelak_category_private.draft_reservations_v2;
BEGIN
 IF NEW.bucket_id IS DISTINCT FROM 'pelak-category-photos' OR NEW.name IS NULL OR NEW.name !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jpg$' THEN RETURN NEW; END IF;
 d_id:=pg_catalog.split_part(NEW.name,'/',1)::uuid;
 SELECT * INTO r FROM pelak_category_private.draft_reservations_v2 WHERE id=d_id;
 -- Existing materialized or unrelated paths keep their original RLS behavior.
 IF NOT FOUND OR r.materialized_at IS NOT NULL THEN RETURN NEW; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-owner:'||r.owner_id::text,0));
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-photo:'||d_id::text,0));
 SELECT * INTO r FROM pelak_category_private.draft_reservations_v2 WHERE id=d_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'PELAK_RESERVATION_UNAVAILABLE' USING ERRCODE='22023'; END IF;
 IF r.materialized_at IS NOT NULL THEN RETURN NEW; END IF;
 IF r.canceled_at IS NOT NULL OR r.expires_at<=pg_catalog.clock_timestamp() OR r.category='lost_documents' THEN RAISE EXCEPTION 'PELAK_RESERVATION_UNAVAILABLE' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id=NEW.bucket_id AND o.name=NEW.name) THEN RETURN NEW; END IF;
 IF (SELECT count(*) FROM storage.objects o WHERE o.bucket_id=NEW.bucket_id AND pg_catalog.split_part(o.name,'/',1)=d_id::text)>=8 OR (SELECT count(*) FROM storage.objects o JOIN pelak_category_private.draft_reservations_v2 x ON pg_catalog.split_part(o.name,'/',1)=x.id::text WHERE o.bucket_id=NEW.bucket_id AND x.owner_id=r.owner_id AND x.materialized_at IS NULL)>=24 THEN RAISE EXCEPTION 'PELAK_RESERVATION_PHOTO_LIMIT' USING ERRCODE='22023'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION pelak_category_private.enforce_reserved_photo_cap_on_insert_v1() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER pelak_reserved_photo_actual_insert_cap_v1 BEFORE INSERT ON storage.objects FOR EACH ROW WHEN(NEW.bucket_id='pelak-category-photos') EXECUTE FUNCTION pelak_category_private.enforce_reserved_photo_cap_on_insert_v1();
COMMIT;
