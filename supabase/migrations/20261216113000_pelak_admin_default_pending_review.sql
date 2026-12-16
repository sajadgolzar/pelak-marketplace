-- Extend the existing bounded review query; preserve its signature, role checks and ACL.
CREATE OR REPLACE FUNCTION public.pelak_admin_review_page_v1(p_status text DEFAULT ''::text, p_risk text DEFAULT 'all'::text, p_offset integer DEFAULT 0, p_limit integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb; counts jsonb; page_size integer:=least(50,greatest(1,coalesce(p_limit,30))); page_offset integer:=greatest(0,coalesce(p_offset,0));
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.admin_roles a WHERE a.user_id=auth.uid() AND a.role IN ('super_admin','owner','admin','moderator')) THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_status IS NULL OR p_status NOT IN ('','pending','draft','published','archived','sold') OR p_risk IS NULL OR p_risk NOT IN ('all','high','attention','ordinary','unscored') OR page_offset>1000000 THEN
  RAISE EXCEPTION 'Invalid review filter' USING ERRCODE='22023';
 END IF;
 SELECT jsonb_build_object('total',count(*),'draft',count(*) FILTER(WHERE listing_status='draft'),'published',count(*) FILTER(WHERE listing_status='published')) INTO counts FROM public.listings;
 WITH candidates AS MATERIALIZED (
 SELECT l.id,l.title,l.make,l.model,l.trim,l.year,l.listing_status,l.created_at,
 r.risk_score,r.similar_listing,r.shared_photo_path,r.repeated_photo_path,r.recent_submissions,r.photo_limit_mismatch,r.submitted_at
 FROM public.listings l LEFT JOIN pelak_operations.listing_review_risk_v1 r ON r.listing_id=l.id
 WHERE (p_status='' OR l.listing_status=p_status OR (p_status='pending'
   AND l.listing_status='draft'
   AND NOT EXISTS (SELECT 1 FROM public.pelak_listing_rejections reject
     WHERE reject.listing_id=l.id AND reject.owner_id=l.user_id AND reject.review_state='needs_revision')
   AND (
     EXISTS (SELECT 1 FROM public.pelak_listing_submissions submission
       WHERE submission.listing_id=l.id AND submission.user_id=l.user_id)
     OR EXISTS (SELECT 1 FROM public.pelak_listing_rejections revision
       WHERE revision.listing_id=l.id AND revision.owner_id=l.user_id AND revision.review_state='resubmitted')
   )))
 AND (p_risk='all' OR (l.listing_status='draft' AND (
 (p_risk='high' AND r.risk_score>=70) OR (p_risk='attention' AND r.risk_score BETWEEN 25 AND 69) OR
 (p_risk='ordinary' AND r.risk_score<25) OR (p_risk='unscored' AND r.risk_score IS NULL))))
 ), page AS (
 SELECT * FROM candidates ORDER BY risk_score DESC NULLS LAST,submitted_at ASC NULLS LAST,created_at DESC,id DESC LIMIT page_size OFFSET page_offset
 )
 SELECT jsonb_build_object('counts',counts,'matching',(SELECT count(*) FROM candidates),'offset',page_offset,'limit',page_size,'rows',coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY risk_score DESC NULLS LAST,submitted_at ASC NULLS LAST,created_at DESC,id DESC) FROM page),'[]'::jsonb)) INTO result;
 RETURN result;
END $function$;
