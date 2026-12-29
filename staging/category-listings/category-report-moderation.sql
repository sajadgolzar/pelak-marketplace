BEGIN;
ALTER TABLE public.pelak_category_listing_drafts
 ADD COLUMN moderation_note text,
 ADD CONSTRAINT pelak_category_moderation_note_check CHECK (
  (moderation_note IS NULL AND status<>'rejected') OR (moderation_note IS NOT NULL AND char_length(btrim(moderation_note)) BETWEEN 5 AND 500 AND status IN ('returned','rejected'))
 ),
 ADD CONSTRAINT pelak_category_draft_status_moderation_check CHECK (status IN ('draft','pending','returned','approved','sold','rejected')) NOT VALID;
ALTER TABLE public.pelak_category_listing_drafts VALIDATE CONSTRAINT pelak_category_draft_status_moderation_check;
ALTER TABLE public.pelak_category_listing_drafts DROP CONSTRAINT pelak_category_listing_drafts_status_check;
ALTER TABLE pelak_category_private.listing_reports
 ADD COLUMN admin_action text,
 ADD COLUMN admin_note text,
 ADD CONSTRAINT pelak_category_report_admin_action_check CHECK (
  (admin_action IS NULL AND admin_note IS NULL) OR
  (admin_action IS NOT NULL AND admin_action IN ('return','reject') AND admin_note IS NOT NULL AND char_length(btrim(admin_note)) BETWEEN 5 AND 500 AND state='reviewed')
 );
-- The owner can read their own note via the existing owner RLS, but cannot forge,
-- overwrite or remove a manager's reason. Legitimate resubmission clears only
-- the draft-facing note; the reason remains on the existing private report.
CREATE FUNCTION pelak_category_private.guard_moderation_note_v1()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.moderation_note IS NOT NULL THEN RAISE insufficient_privilege; END IF;
  RETURN NEW;
 END IF;
 IF OLD.status='returned' AND NEW.status='pending' THEN
  NEW.moderation_note=NULL; RETURN NEW;
 END IF;
 IF NEW.moderation_note IS DISTINCT FROM OLD.moderation_note AND
    (auth.uid() IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin') THEN
  RAISE insufficient_privilege;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION pelak_category_private.guard_moderation_note_v1() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER pelak_category_moderation_note_guard
BEFORE INSERT OR UPDATE ON public.pelak_category_listing_drafts
FOR EACH ROW EXECUTE FUNCTION pelak_category_private.guard_moderation_note_v1();

-- Atomic report-specific staff action. Never trust a client-supplied listing ID
-- or remove a draft, images, reports or unrelated records.
CREATE FUNCTION public.pelak_category_report_action_v1(p_report_id uuid,p_decision text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); target uuid; d public.pelak_category_listing_drafts%ROWTYPE; r pelak_category_private.listing_reports%ROWTYPE; why text:=pg_catalog.btrim(p_reason); next_status text;
BEGIN
 IF actor IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin' THEN RAISE insufficient_privilege; END IF;
 IF p_report_id IS NULL OR p_decision IS NULL OR p_decision NOT IN ('return','reject') OR why IS NULL OR pg_catalog.char_length(why) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Invalid moderation action' USING ERRCODE='22023'; END IF;
 SELECT listing_id INTO target FROM pelak_category_private.listing_reports WHERE id=p_report_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Report unavailable' USING ERRCODE='22023'; END IF;
 -- Lock draft first, in the same order used by publication and report creation.
 SELECT * INTO d FROM public.pelak_category_listing_drafts WHERE id=target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Listing unavailable' USING ERRCODE='22023'; END IF;
 SELECT * INTO r FROM pelak_category_private.listing_reports WHERE id=p_report_id AND listing_id=target FOR UPDATE;
 IF NOT FOUND OR r.state<>'open' OR d.status<>'approved' THEN RAISE EXCEPTION 'Report or listing already changed' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.pelak_category_public_listings p WHERE p.id=target AND (p.expires_at IS NULL OR p.expires_at>pg_catalog.clock_timestamp()) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Listing no longer published' USING ERRCODE='22023'; END IF;
 next_status=CASE p_decision WHEN 'return' THEN 'returned' ELSE 'rejected' END;
 DELETE FROM public.pelak_category_public_listings WHERE id=target;
 UPDATE public.pelak_category_listing_drafts SET status=next_status,moderation_note=why WHERE id=target;
 UPDATE pelak_category_private.listing_reports SET state='reviewed',reviewed_at=pg_catalog.now(),reviewed_by=actor,admin_action=p_decision,admin_note=why WHERE id=p_report_id;
 RETURN pg_catalog.jsonb_build_object('success',true,'report_id',p_report_id,'listing_id',target,'listing_status',next_status);
END $$;
REVOKE ALL ON FUNCTION public.pelak_category_report_action_v1(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_category_report_action_v1(uuid,text,text) TO authenticated;
COMMIT;
