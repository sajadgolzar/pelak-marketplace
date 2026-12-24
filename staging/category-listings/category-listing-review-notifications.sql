-- Candidate only. Deploy after approval of the database change.
-- The web and Android dispatchers already understand new_draft and send it
-- to the existing publication staff. Do not extend the event kinds or
-- alter existing vehicle, showroom, storefront, support, or radar triggers.
-- Notify only when a category listing is actually submitted (or resubmitted).
-- Never backfill old submissions or send a notification for saving a draft.
BEGIN;

CREATE OR REPLACE FUNCTION pelak_category_private.enqueue_review_notification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  -- One opaque event identity per real review transition. The queue's unique
  -- constraint deduplicates recipients, while a later resubmission can notify
  -- them again. This matches the existing storefront-review queue convention.
  request_id uuid := pg_catalog.gen_random_uuid();
BEGIN
  IF NEW.status='pending' AND OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.pelak_push_events(recipient_id,kind,source_id)
    SELECT a.user_id,'new_draft',request_id
    FROM public.admin_roles a
    WHERE a.role='super_admin' AND a.user_id IS DISTINCT FROM NEW.owner_id
    ON CONFLICT(recipient_id,kind,source_id) DO NOTHING;
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- The listing's validated submission must not be lost during a queue outage.
  -- Keep the log free of listing/owner data and webhook credentials.
  RAISE WARNING 'Category review notification queue failed: %', SQLSTATE;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION pelak_category_private.enqueue_review_notification()
FROM PUBLIC,anon,authenticated;

DROP TRIGGER IF EXISTS pelak_push_category_listing_review ON public.pelak_category_listing_drafts;
CREATE TRIGGER pelak_push_category_listing_review
AFTER UPDATE OF status ON public.pelak_category_listing_drafts
FOR EACH ROW WHEN(NEW.status='pending' AND OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION pelak_category_private.enqueue_review_notification();

COMMIT;
