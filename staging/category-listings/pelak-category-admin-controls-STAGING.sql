BEGIN;
-- Candidate: isolated staging only. Keep original images and audit history.
-- No data is removed when this migration is applied. Explicit moderation required.

ALTER TABLE public.pelak_category_listing_drafts
 DROP CONSTRAINT pelak_category_listing_drafts_status_check,
 ADD CONSTRAINT pelak_category_listing_drafts_status_check
 CHECK(status IN ('draft','pending','returned','approved','sold','admin_removed'));

CREATE TABLE pelak_category_private.admin_listing_actions_v1 (
 action_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 listing_id uuid NOT NULL,
 category text NOT NULL,
 actor_id uuid NOT NULL,
 action text NOT NULL CHECK(action IN ('remove','restore')),
 previous_status text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
ALTER TABLE pelak_category_private.admin_listing_actions_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_category_private.admin_listing_actions_v1 FROM PUBLIC,anon,authenticated;

-- Administrative inventory is separate from the public RLS-protected feed.
-- No contact/owner fields are exposed by this projection.
CREATE VIEW pelak_category_private.admin_inventory_v1 AS
 SELECT d.id,d.category,d.title,d.city,
  CASE WHEN d.status='approved' THEN
   CASE WHEN p.id IS NULL THEN 'unpublished' WHEN p.expires_at IS NOT NULL AND p.expires_at<=pg_catalog.now() THEN 'expired' ELSE 'published' END
   ELSE d.status END AS status,
  d.details,d.photo_paths,d.intent,d.amount_toman,d.created_at,p.published_at,p.expires_at
 FROM public.pelak_category_listing_drafts d
 LEFT JOIN public.pelak_category_public_listings p ON p.id=d.id;
REVOKE ALL ON pelak_category_private.admin_inventory_v1 FROM PUBLIC,anon,authenticated;

CREATE FUNCTION pelak_category_private.admin_inventory_counts_v1()
 RETURNS TABLE(category text,status text,total bigint)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin'
  THEN RAISE insufficient_privilege; END IF;
 RETURN QUERY SELECT i.category,CASE WHEN i.status IN ('draft','returned') THEN 'draft'
 WHEN i.status IN ('sold','admin_removed','expired','unpublished') THEN 'archived' ELSE i.status END,
 count(*) FROM pelak_category_private.admin_inventory_v1 i GROUP BY 1,2;
END $$;
CREATE FUNCTION public.pelak_category_admin_controls_ready_v1() RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND public.pelak_my_admin_role()::text='super_admin'
 $$;
CREATE FUNCTION public.pelak_category_admin_inventory_counts_v1()
 RETURNS TABLE(category text,status text,total bigint)
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT * FROM pelak_category_private.admin_inventory_counts_v1()
 $$;

CREATE FUNCTION pelak_category_private.admin_archived_page_v1(p_category text DEFAULT 'all',p_offset integer DEFAULT 0,p_limit integer DEFAULT 30)
 RETURNS TABLE(id uuid,category text,title text,city text,status text,details text,photo_paths text[],intent text,
 amount_toman numeric,created_at timestamptz,published_at timestamptz,expires_at timestamptz)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 IF p_category IS NULL OR p_category NOT IN ('all','services','car_wanted','motor','parts','property','stay','newspaper','jobs','lost_items','lost_documents','roommates')
 OR p_offset IS NULL OR p_offset<0 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 30 THEN RAISE invalid_parameter_value; END IF;
 RETURN QUERY SELECT i.* FROM pelak_category_private.admin_inventory_v1 i
 WHERE i.status IN ('sold','admin_removed','expired','unpublished') AND (p_category='all' OR i.category=p_category)
 ORDER BY i.created_at DESC,i.id DESC OFFSET p_offset LIMIT p_limit;
END $$;

CREATE FUNCTION public.pelak_category_admin_archived_page_v1(p_category text DEFAULT 'all',p_offset integer DEFAULT 0,p_limit integer DEFAULT 30)
 RETURNS TABLE(id uuid,category text,title text,city text,status text,details text,photo_paths text[],intent text,
 amount_toman numeric,created_at timestamptz,published_at timestamptz,expires_at timestamptz)
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT * FROM pelak_category_private.admin_archived_page_v1(p_category,p_offset,p_limit)
 $$;

CREATE FUNCTION pelak_category_private.admin_listing_action_v1(p_id uuid,p_category text,p_action text,p_expected text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d public.pelak_category_listing_drafts; current_status text; p public.pelak_category_public_listings;
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin'
 THEN RAISE insufficient_privilege; END IF;
 IF p_action IS NULL OR p_action NOT IN ('remove','restore') OR p_id IS NULL OR p_category IS NULL OR p_expected IS NULL
 THEN RAISE invalid_parameter_value; END IF;
 SELECT * INTO d FROM public.pelak_category_listing_drafts WHERE id=p_id AND category=p_category FOR UPDATE;
 IF NOT FOUND THEN RAISE invalid_parameter_value; END IF;
 SELECT * INTO p FROM public.pelak_category_public_listings WHERE id=d.id FOR UPDATE;
 current_status:=CASE WHEN d.status='approved' THEN CASE WHEN p.id IS NULL THEN 'unpublished'
 WHEN p.expires_at IS NOT NULL AND p.expires_at<=pg_catalog.now() THEN 'expired' ELSE 'published' END ELSE d.status END;
 IF current_status IS DISTINCT FROM p_expected THEN RAISE serialization_failure; END IF;
 IF p_action='remove' THEN
  IF d.status='admin_removed' THEN RAISE invalid_parameter_value; END IF;
  -- Remove only the PUBLIC projection. Draft and original images are retained.
  DELETE FROM public.pelak_category_public_listings WHERE id=d.id;
  UPDATE public.pelak_category_listing_drafts SET status='admin_removed' WHERE id=d.id;
 ELSE
  IF d.status<>'admin_removed' THEN RAISE invalid_parameter_value; END IF;
  -- Never republish automatically: owner must submit and admin must approve again.
  UPDATE public.pelak_category_listing_drafts SET status='returned' WHERE id=d.id;
 END IF;
 INSERT INTO pelak_category_private.admin_listing_actions_v1(listing_id,category,actor_id,action,previous_status)
 VALUES(d.id,d.category,auth.uid(),p_action,d.status);
 RETURN true;
END $$;
CREATE FUNCTION public.pelak_category_admin_listing_action_v1(p_id uuid,p_category text,p_action text,p_expected text)
 RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT pelak_category_private.admin_listing_action_v1(p_id,p_category,p_action,p_expected)
 $$;
REVOKE ALL ON FUNCTION pelak_category_private.admin_inventory_counts_v1(),pelak_category_private.admin_archived_page_v1(text,integer,integer),public.pelak_category_admin_controls_ready_v1(),
 public.pelak_category_admin_inventory_counts_v1(),public.pelak_category_admin_archived_page_v1(text,integer,integer),
 pelak_category_private.admin_listing_action_v1(uuid,text,text,text),public.pelak_category_admin_listing_action_v1(uuid,text,text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_category_private.admin_inventory_counts_v1(),pelak_category_private.admin_archived_page_v1(text,integer,integer),public.pelak_category_admin_controls_ready_v1(),
 public.pelak_category_admin_inventory_counts_v1(),public.pelak_category_admin_archived_page_v1(text,integer,integer),
 pelak_category_private.admin_listing_action_v1(uuid,text,text,text),public.pelak_category_admin_listing_action_v1(uuid,text,text,text)
 TO authenticated;
COMMIT;
