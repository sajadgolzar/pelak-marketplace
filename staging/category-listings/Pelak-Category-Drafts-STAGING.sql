-- STAGING ONLY. Does not publish listings or modify the vehicle workflow.
BEGIN;
CREATE TABLE public.pelak_category_listing_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 category text NOT NULL CHECK(category IN ('motor','parts','property','stay','newspaper','jobs','lost_items','lost_documents','roommates')),
 title text NOT NULL CHECK(char_length(btrim(title)) BETWEEN 1 AND 100),
 city text NOT NULL CHECK(char_length(btrim(city)) BETWEEN 1 AND 80),
 details text NOT NULL DEFAULT '' CHECK(char_length(details)<=1500),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending','returned')),
 created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.pelak_category_listing_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pelak_category_listing_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pelak_category_listing_drafts TO authenticated;
GRANT INSERT(category,title,city,details), UPDATE(title,city,details)
 ON public.pelak_category_listing_drafts TO authenticated;
CREATE POLICY pelak_category_select ON public.pelak_category_listing_drafts FOR SELECT TO authenticated
 USING(owner_id=(SELECT auth.uid()) OR (SELECT public.pelak_my_admin_role()::text)='super_admin');
CREATE POLICY pelak_category_insert ON public.pelak_category_listing_drafts FOR INSERT TO authenticated
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status='draft');
CREATE POLICY pelak_category_update ON public.pelak_category_listing_drafts FOR UPDATE TO authenticated
 USING(owner_id=(SELECT auth.uid()) AND status IN('draft','returned'))
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status IN('draft','returned'));
CREATE INDEX pelak_category_pending_idx ON public.pelak_category_listing_drafts(category,created_at,id) WHERE status='pending';
CREATE INDEX pelak_category_owner_idx ON public.pelak_category_listing_drafts(owner_id,created_at DESC,id DESC);
CREATE FUNCTION public.pelak_category_draft_submit(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 BEGIN
  IF auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
  UPDATE public.pelak_category_listing_drafts SET status='pending'
   WHERE id=p_id AND owner_id=auth.uid() AND status IN('draft','returned');
  IF NOT FOUND THEN RAISE exception 'Draft is unavailable' USING errcode='22023'; END IF;
 END $$;
CREATE FUNCTION public.pelak_category_draft_return(p_id uuid) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 BEGIN
  IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
  UPDATE public.pelak_category_listing_drafts SET status='returned' WHERE id=p_id AND status='pending';
  IF NOT FOUND THEN RAISE exception 'Submission is unavailable' USING errcode='22023'; END IF;
 END $$;
CREATE FUNCTION public.pelak_category_review_counts() RETURNS TABLE(category text,pending_count bigint)
 LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
 BEGIN
  IF public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
  RETURN QUERY SELECT k.name,count(d.id)
   FROM (VALUES ('motor'::text),('parts'),('property'),('stay'),('newspaper'),('jobs'),('lost_items'),('lost_documents'),('roommates')) k(name)
   LEFT JOIN public.pelak_category_listing_drafts d ON d.category=k.name AND d.status='pending' GROUP BY k.name;
 END $$;
REVOKE ALL ON FUNCTION public.pelak_category_draft_submit(uuid),public.pelak_category_draft_return(uuid),public.pelak_category_review_counts() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_category_draft_submit(uuid),public.pelak_category_draft_return(uuid),public.pelak_category_review_counts() TO authenticated;
COMMIT;
