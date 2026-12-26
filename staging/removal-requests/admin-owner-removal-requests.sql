-- CANDIDATE ONLY. Explicit owner approval and a recoverable scoped backup
-- are required before applying to the operational project.
BEGIN;
ALTER TABLE pelak_listing_audit.events
 ADD COLUMN removal_source text,
 ADD COLUMN removal_category text,
 ADD CONSTRAINT pelak_audit_owner_removal_source_check CHECK (
  (removal_source IS NULL AND removal_category IS NULL) OR
  (removal_source IS NOT NULL AND removal_source='vehicle' AND removal_category IS NULL) OR
  (removal_source IS NOT NULL AND removal_source='category' AND removal_category IS NOT NULL)
 );
-- Preserve every existing car audit event and the existing 6-month retention job.
CREATE OR REPLACE FUNCTION pelak_listing_audit.capture() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE fields text[] := '{}'; prior jsonb; current_row jsonb; source text;
BEGIN
 IF tg_relid <> 'public.listings'::regclass THEN RAISE EXCEPTION 'Unexpected audit source'; END IF;
 IF tg_op = 'UPDATE' THEN
  prior := to_jsonb(old); current_row := to_jsonb(new);
  SELECT coalesce(array_agg(k ORDER BY k), '{}'::text[]) INTO fields
  FROM jsonb_object_keys(current_row) AS keys(k)
  WHERE k <> 'updated_at' AND prior->k IS DISTINCT FROM current_row->k;
  IF cardinality(fields)=0 THEN RETURN new; END IF;
  IF auth.uid()=new.user_id AND old.user_id=new.user_id
     AND old.listing_status IN ('draft','published') AND new.listing_status='archived'
     AND new.archive_reason='cancelled' THEN source:='vehicle'; END IF;
 END IF;
 IF tg_op='DELETE' THEN
  INSERT INTO pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status)
  VALUES(old.id,old.user_id,auth.uid(),tg_op,old.listing_status);
  RETURN old;
 END IF;
 INSERT INTO pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status,new_status,changed_fields,removal_source)
 VALUES(new.id,new.user_id,auth.uid(),tg_op,CASE WHEN tg_op='UPDATE' THEN old.listing_status END,new.listing_status,fields,source);
 RETURN new;
END $$;
-- Category return by a moderator, sold/completed and expiry are not removal requests.
-- Capture only an owner-initiated approved->returned transition; no private text
-- or contact information is copied into the existing retention-controlled audit.
CREATE FUNCTION pelak_listing_audit.capture_category_owner_removal_v1() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF tg_relid <> 'public.pelak_category_listing_drafts'::regclass OR tg_op<>'UPDATE'
 THEN RAISE EXCEPTION 'Unexpected audit source'; END IF;
 IF old.status='approved' AND new.status='returned' AND old.owner_id=new.owner_id
   AND auth.uid()=new.owner_id THEN
  INSERT INTO pelak_listing_audit.events(listing_id,owner_id,actor_id,event_type,previous_status,new_status,changed_fields,removal_source,removal_category)
  VALUES(new.id,new.owner_id,auth.uid(),'UPDATE',old.status,new.status,ARRAY['status'],'category',new.category);
 END IF;
 RETURN new;
END $$;
REVOKE ALL ON FUNCTION pelak_listing_audit.capture_category_owner_removal_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER pelak_category_owner_removal_audit_v1
 AFTER UPDATE OF status ON public.pelak_category_listing_drafts FOR EACH ROW
 WHEN (OLD.status='approved' AND NEW.status='returned')
 EXECUTE FUNCTION pelak_listing_audit.capture_category_owner_removal_v1();
-- Internal data remains non-exposed. Only the existing super_admin role may
-- read the bounded combined list, with no arbitrary owner/contact data returned.
CREATE FUNCTION public.pelak_admin_removal_requests_v1(p_before bigint DEFAULT NULL,p_limit integer DEFAULT 31)
 RETURNS TABLE(event_id bigint,source_kind text,category text,item_id uuid,requested_at timestamptz,title text,current_status text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin'
 THEN RAISE insufficient_privilege; END IF;
 RETURN QUERY
 SELECT e.event_id,
       coalesce(e.removal_source,'vehicle') AS source_kind,
       e.removal_category,
       e.listing_id,
       e.occurred_at,
       CASE WHEN e.removal_source='category' THEN c.title::text ELSE l.title::text END,
       CASE WHEN e.removal_source='category' THEN c.status::text ELSE l.listing_status::text END
 FROM pelak_listing_audit.events e
 LEFT JOIN public.listings l ON e.removal_source IS DISTINCT FROM 'category' AND l.id=e.listing_id AND l.user_id=e.owner_id
 LEFT JOIN public.pelak_category_listing_drafts c ON e.removal_source='category' AND c.id=e.listing_id AND c.owner_id=e.owner_id
 WHERE (p_before IS NULL OR e.event_id<p_before)
 AND (
  e.removal_source IN ('vehicle','category')
  OR (e.removal_source IS NULL AND e.event_type='UPDATE' AND e.actor_id=e.owner_id
      AND e.previous_status IN ('draft','published') AND e.new_status='archived'
      AND l.archive_reason='cancelled' AND 'archive_reason'=ANY(e.changed_fields))
 )
 ORDER BY e.event_id DESC LIMIT greatest(1,least(coalesce(p_limit,31),51));
END $$;
REVOKE ALL ON FUNCTION public.pelak_admin_removal_requests_v1(bigint,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.pelak_admin_removal_requests_v1(bigint,integer) TO authenticated;
COMMIT;
