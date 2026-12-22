-- STAGING ONLY. Existing vehicle lifecycle still sets 60 days for ordinary listings.
-- Apply only after backup, live schema and authenticated roles have been verified.
BEGIN;
ALTER TABLE public.listings ADD COLUMN showroom_permanent boolean NOT NULL DEFAULT false;

CREATE FUNCTION pelak_social.enforce_showroom_lifetime()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE eligible boolean;
BEGIN
 IF NEW.listing_status <> 'published' THEN
   NEW.showroom_permanent:=false;
   RETURN NEW;
 END IF;
 SELECT EXISTS(SELECT 1 FROM public.pelak_dealer_profiles p
   WHERE p.user_id=NEW.user_id AND p.status='approved' AND p.free_profile_public IS TRUE)
 INTO eligible;
 IF eligible THEN
   -- Do not revive a previously expired but not yet archived row.
   IF TG_OP='UPDATE' AND OLD.listing_status='published' AND OLD.expires_at IS NOT NULL AND OLD.expires_at<=now() THEN
     NEW.showroom_permanent:=false;
     NEW.expires_at:=OLD.expires_at;
   ELSE
     NEW.showroom_permanent:=true;
     NEW.expires_at:=NULL;
   END IF;
 ELSE
   NEW.showroom_permanent:=false;
   IF TG_OP='UPDATE' AND OLD.listing_status='published' AND OLD.showroom_permanent IS TRUE THEN
     NEW.expires_at:=now()+interval '60 days';
   ELSIF TG_OP='UPDATE' AND OLD.listing_status='published' AND OLD.expires_at IS NOT NULL AND NEW.expires_at IS NULL THEN
     NEW.expires_at:=OLD.expires_at;
   END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION pelak_social.enforce_showroom_lifetime() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zz_pelak_showroom_lifetime BEFORE INSERT OR UPDATE OF listing_status,expires_at,user_id,showroom_permanent
ON public.listings FOR EACH ROW EXECUTE FUNCTION pelak_social.enforce_showroom_lifetime();

CREATE FUNCTION pelak_social.refresh_showroom_lifetime()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
 IF TG_OP='DELETE' OR TG_OP='UPDATE' THEN
   UPDATE public.listings SET showroom_permanent=showroom_permanent
   WHERE user_id=OLD.user_id AND listing_status='published'
     AND (showroom_permanent OR expires_at IS NULL OR expires_at>now());
 END IF;
 IF TG_OP='INSERT' OR (TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id) THEN
   UPDATE public.listings SET showroom_permanent=showroom_permanent
   WHERE user_id=NEW.user_id AND listing_status='published'
     AND (showroom_permanent OR expires_at IS NULL OR expires_at>now());
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION pelak_social.refresh_showroom_lifetime() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER pelak_showroom_status_lifetime AFTER INSERT OR UPDATE OF status,free_profile_public,user_id OR DELETE
ON public.pelak_dealer_profiles FOR EACH ROW EXECUTE FUNCTION pelak_social.refresh_showroom_lifetime();

-- Existing active approved showroom listings only. Do not revive archived, sold, expired.
UPDATE public.listings l SET showroom_permanent=l.showroom_permanent
WHERE l.listing_status='published' AND (l.expires_at IS NULL OR l.expires_at>now())
AND EXISTS(SELECT 1 FROM public.pelak_dealer_profiles p WHERE p.user_id=l.user_id
 AND p.status='approved' AND p.free_profile_public IS TRUE);
COMMIT;
