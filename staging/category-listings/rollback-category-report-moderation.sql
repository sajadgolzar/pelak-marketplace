BEGIN;
-- Never erase real moderation history or resurrect rejected public listings.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pelak_category_private.listing_reports WHERE admin_action IS NOT NULL)
   OR EXISTS(SELECT 1 FROM public.pelak_category_listing_drafts WHERE status='rejected' OR moderation_note IS NOT NULL) THEN
  RAISE EXCEPTION 'Real decisions exist; disable action RPC rather than removing data';
 END IF;
END $$;
DROP FUNCTION public.pelak_category_report_action_v1(uuid,text,text);
DROP TRIGGER pelak_category_moderation_note_guard ON public.pelak_category_listing_drafts;
DROP FUNCTION pelak_category_private.guard_moderation_note_v1();
ALTER TABLE pelak_category_private.listing_reports DROP CONSTRAINT pelak_category_report_admin_action_check,DROP COLUMN admin_action,DROP COLUMN admin_note;
ALTER TABLE public.pelak_category_listing_drafts DROP CONSTRAINT pelak_category_moderation_note_check,DROP COLUMN moderation_note;
ALTER TABLE public.pelak_category_listing_drafts ADD CONSTRAINT pelak_category_listing_drafts_status_check CHECK(status IN ('draft','pending','returned','approved','sold'));
ALTER TABLE public.pelak_category_listing_drafts DROP CONSTRAINT pelak_category_draft_status_moderation_check;
COMMIT;
