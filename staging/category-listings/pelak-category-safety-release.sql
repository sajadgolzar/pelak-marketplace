BEGIN;
-- Staging only. Apply after real category schema is active and verification tests pass.

CREATE TABLE pelak_category_private.listing_reports (
 id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
 listing_id uuid NOT NULL REFERENCES public.pelak_category_listing_drafts(id) ON DELETE CASCADE,
 reporter_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 reason text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(reason)) BETWEEN 8 AND 500),
 state text NOT NULL DEFAULT 'open' CHECK (state IN ('open','reviewed','dismissed')),
 created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
 reviewed_at timestamptz,
 reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 CHECK ((state='open')=(reviewed_at IS NULL)),
 UNIQUE(listing_id,reporter_id));
ALTER TABLE pelak_category_private.listing_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_category_private.listing_reports FROM PUBLIC,anon,authenticated;
CREATE INDEX pelak_category_report_open_idx ON pelak_category_private.listing_reports(created_at DESC,id DESC) WHERE state='open';
CREATE INDEX pelak_category_report_actor_idx ON pelak_category_private.listing_reports(reporter_id,created_at DESC);
CREATE FUNCTION public.pelak_category_report_listing(p_listing uuid,p_reason text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); inserted uuid; why text:=pg_catalog.btrim(p_reason);
BEGIN
 IF actor IS NULL THEN RAISE insufficient_privilege; END IF;
 IF p_listing IS NULL OR why IS NULL OR pg_catalog.char_length(why) NOT BETWEEN 8 AND 500 THEN RAISE exception 'Invalid report' USING errcode='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pelak-category-report:'||actor::text,0));
 PERFORM d.id FROM public.pelak_category_listing_drafts d WHERE d.id=p_listing FOR KEY SHARE;
 IF NOT FOUND THEN RAISE exception 'Listing unavailable' USING errcode='22023'; END IF;
 PERFORM p.id FROM public.pelak_category_public_listings p WHERE p.id=p_listing AND (p.expires_at IS NULL OR p.expires_at>pg_catalog.clock_timestamp()) FOR SHARE;
 IF NOT FOUND THEN RAISE exception 'Listing unavailable' USING errcode='22023'; END IF;
 IF EXISTS(SELECT 1 FROM pelak_category_private.listing_reports WHERE listing_id=p_listing AND reporter_id=actor) THEN RETURN false; END IF;
 IF (SELECT count(*) FROM pelak_category_private.listing_reports WHERE reporter_id=actor AND created_at>=pg_catalog.now()-interval '24 hours')>=10 THEN RAISE exception 'Report limit reached' USING errcode='22023'; END IF;
 INSERT INTO pelak_category_private.listing_reports(listing_id,reporter_id,reason) VALUES(p_listing,actor,why) ON CONFLICT(listing_id,reporter_id) DO NOTHING RETURNING id INTO inserted;
 RETURN inserted IS NOT NULL;
END $$;
CREATE FUNCTION public.pelak_category_report_queue(p_before_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
 RETURNS TABLE(id uuid,listing_id uuid,category text,title text,reason text,created_at timestamptz)
 LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 IF (p_before_at IS NULL)<>(p_before_id IS NULL) THEN RAISE exception 'Invalid page' USING errcode='22023'; END IF;
 RETURN QUERY SELECT r.id,r.listing_id,d.category,d.title,r.reason,r.created_at FROM pelak_category_private.listing_reports r JOIN public.pelak_category_listing_drafts d ON d.id=r.listing_id WHERE r.state='open' AND (p_before_at IS NULL OR (r.created_at,r.id)<(p_before_at,p_before_id)) ORDER BY r.created_at DESC,r.id DESC LIMIT 51;
END $$;
CREATE FUNCTION public.pelak_category_report_moderate(p_id uuid,p_decision text) RETURNS boolean
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('reviewed','dismissed') THEN RAISE exception 'Invalid decision' USING errcode='22023'; END IF;
 UPDATE pelak_category_private.listing_reports SET state=p_decision,reviewed_at=pg_catalog.now(),reviewed_by=auth.uid() WHERE id=p_id AND state='open';
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.pelak_category_report_listing(uuid,text),public.pelak_category_report_queue(timestamptz,uuid),public.pelak_category_report_moderate(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_category_report_listing(uuid,text),public.pelak_category_report_queue(timestamptz,uuid),public.pelak_category_report_moderate(uuid,text) TO authenticated;


CREATE FUNCTION pelak_category_private.require_review_phone() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$ BEGIN
 IF NEW.status='pending' AND OLD.status IS DISTINCT FROM NEW.status AND
    (TG_TABLE_NAME='pelak_category_listing_drafts' OR NEW.category IN ('motor','parts','business')) THEN
  IF auth.uid() IS NULL OR NEW.owner_id IS DISTINCT FROM auth.uid() OR NOT EXISTS (
   SELECT 1 FROM auth.users u WHERE u.id=NEW.owner_id AND u.phone_confirmed_at IS NOT NULL AND u.phone ~ '^([+])?989[0-9]{9}$'
  ) THEN RAISE EXCEPTION 'PELAK_VERIFIED_IR_PHONE_REQUIRED' USING ERRCODE='22023'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION pelak_category_private.require_review_phone() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER pelak_category_review_phone_guard BEFORE UPDATE OF status ON public.pelak_category_listing_drafts FOR EACH ROW EXECUTE FUNCTION pelak_category_private.require_review_phone();
CREATE TRIGGER pelak_storefront_review_phone_guard BEFORE UPDATE OF status ON public.pelak_storefront_drafts FOR EACH ROW EXECUTE FUNCTION pelak_category_private.require_review_phone();
CREATE FUNCTION public.pelak_category_duplicate_hint(p_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $$
DECLARE d public.pelak_category_listing_drafts; matches integer;
BEGIN
 IF auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO d FROM public.pelak_category_listing_drafts WHERE id=p_id AND status='pending';
 IF NOT FOUND THEN RETURN 0; END IF;
 SELECT count(*)::integer INTO matches FROM (
  SELECT x.id FROM public.pelak_category_listing_drafts x WHERE x.owner_id=d.owner_id AND x.id<>d.id
  AND x.category=d.category AND x.intent=d.intent AND x.amount_toman IS NOT DISTINCT FROM d.amount_toman
  AND pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(x.title),'[[:space:]]+',' ','g'))=pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(d.title),'[[:space:]]+',' ','g'))
  AND pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(x.city),'[[:space:]]+',' ','g'))=pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(d.city),'[[:space:]]+',' ','g'))
  AND CASE WHEN pg_catalog.pg_input_is_valid(x.details,'jsonb') AND pg_catalog.pg_input_is_valid(d.details,'jsonb') THEN x.details::jsonb=d.details::jsonb ELSE pg_catalog.btrim(x.details)=pg_catalog.btrim(d.details) END
  AND (x.status='pending' OR (x.status='approved' AND EXISTS (SELECT 1 FROM public.pelak_category_public_listings p WHERE p.id=x.id AND (p.expires_at IS NULL OR p.expires_at>pg_catalog.now()))))
  LIMIT 21) hits;
 RETURN matches;
END $$;
REVOKE ALL ON FUNCTION public.pelak_category_duplicate_hint(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_category_duplicate_hint(uuid) TO authenticated;


-- Only future return→resubmit transitions are knowable; old rows are not guessed.
ALTER TABLE public.pelak_category_listing_drafts
 ADD COLUMN IF NOT EXISTS resubmitted_after_return boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION pelak_category_private.mark_resubmitted_after_return()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF OLD.status='returned' AND NEW.status='pending' THEN
  NEW.resubmitted_after_return=true;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION pelak_category_private.mark_resubmitted_after_return() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS pelak_category_mark_resubmission ON public.pelak_category_listing_drafts;
CREATE TRIGGER pelak_category_mark_resubmission
 BEFORE UPDATE OF status ON public.pelak_category_listing_drafts
 FOR EACH ROW EXECUTE FUNCTION pelak_category_private.mark_resubmitted_after_return();


CREATE FUNCTION public.pelak_category_safety_ready_v1() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION public.pelak_category_safety_ready_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_category_safety_ready_v1() TO anon,authenticated;

COMMIT;
