-- REVIEW ONLY: ordinary auto listings, not applied or included in PR305.
BEGIN;
ALTER TABLE public.listings ADD COLUMN public_latitude numeric(8,5), ADD COLUMN public_longitude numeric(8,5), ADD CONSTRAINT listings_public_point_ck CHECK ((public_latitude IS NULL AND public_longitude IS NULL) OR (public_latitude IS NOT NULL AND public_longitude IS NOT NULL AND public_latitude BETWEEN -90 AND 90 AND public_longitude BETWEEN -180 AND 180));
GRANT INSERT(public_latitude,public_longitude), UPDATE(public_latitude,public_longitude) ON public.listings TO authenticated;
DO $point_guard$ BEGIN IF pg_get_functiondef('pelak_operations.listing_revision_fields(public.listings)'::regprocedure) IS DISTINCT FROM $oldfunc$CREATE OR REPLACE FUNCTION pelak_operations.listing_revision_fields(p listings)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT jsonb_object_agg(k,to_jsonb(p)->k) FROM unnest(ARRAY['title','make','model','trim','year','mileage_km','price','currency','country','city','description','vehicle_status','price_negotiable','engine_cc','engine_power_hp','body_condition','technical_condition','comprehensive_insurance','third_party_insurance']) AS k
$function$
$oldfunc$ THEN RAISE EXCEPTION 'Changed function: pelak_operations.listing_revision_fields(public.listings)'; END IF; END; $point_guard$;
CREATE OR REPLACE FUNCTION pelak_operations.listing_revision_fields(p listings)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT jsonb_object_agg(k,to_jsonb(p)->k) || CASE WHEN p.public_latitude IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('public_latitude',p.public_latitude,'public_longitude',p.public_longitude) END FROM unnest(ARRAY['title','make','model','trim','year','mileage_km','price','currency','country','city','description','vehicle_status','price_negotiable','engine_cc','engine_power_hp','body_condition','technical_condition','comprehensive_insurance','third_party_insurance']) AS k
$function$;
DO $point_guard$ BEGIN IF pg_get_functiondef('public.pelak_submit_published_listing_revision(uuid,jsonb,text[])'::regprocedure) IS DISTINCT FROM $oldfunc$CREATE OR REPLACE FUNCTION public.pelak_submit_published_listing_revision(p_revision_id uuid, p_fields jsonb, p_image_paths text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE lid uuid; l public.listings%ROWTYPE; r pelak_operations.published_listing_revisions%ROWTYPE; f public.listings%ROWTYPE;
        merged jsonb; path text;
BEGIN
 SELECT listing_id INTO lid FROM pelak_operations.published_listing_revisions WHERE id=p_revision_id AND owner_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Owned revision required' USING ERRCODE='42501'; END IF;
 SELECT * INTO l FROM public.listings WHERE id=lid AND user_id=auth.uid() AND listing_status='published' AND (expires_at IS NULL OR expires_at>clock_timestamp()) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Owned published listing required' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM pelak_operations.published_listing_revisions WHERE id=p_revision_id AND owner_id=l.user_id FOR UPDATE;
 IF NOT FOUND OR r.status NOT IN ('editing','rejected') OR
    r.base_fields IS DISTINCT FROM pelak_operations.listing_revision_fields(l)
    OR r.base_paths IS DISTINCT FROM l.image_paths OR r.base_published_at IS DISTINCT FROM l.published_at THEN
  RAISE EXCEPTION 'اصلاحیه دیگر قابل ارسال نیست؛ فرم را دوباره از آگهی باز کن.' USING ERRCODE='55000';
 END IF;
 IF jsonb_typeof(p_fields) IS DISTINCT FROM 'object' OR length(p_fields::text)>24000 THEN
  RAISE EXCEPTION 'Invalid listing fields' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_fields) AS k WHERE NOT (r.base_fields ? k)) THEN
  RAISE EXCEPTION 'Only seller fields may be edited' USING ERRCODE='42501';
 END IF;
 merged:=r.base_fields || p_fields;
 f:=jsonb_populate_record(NULL::public.listings,merged);
 IF (f.title IS DISTINCT FROM l.title AND (nullif(btrim(f.title),'') IS NULL OR char_length(f.title)>120))
  OR (f.make IS DISTINCT FROM l.make AND (nullif(btrim(f.make),'') IS NULL OR char_length(f.make)>120))
  OR (f.model IS DISTINCT FROM l.model AND (nullif(btrim(f.model),'') IS NULL OR char_length(f.model)>120))
  OR (f.country IS DISTINCT FROM l.country AND (nullif(btrim(f.country),'') IS NULL OR char_length(f.country)>120))
  OR (f.city IS DISTINCT FROM l.city AND char_length(f.city)>100)
  OR (f.trim IS DISTINCT FROM l.trim AND char_length(f.trim)>120)
  OR (f.description IS DISTINCT FROM l.description AND char_length(f.description)>5000)
  -- Both clients display domestic Solar Hijri using Gregorian storage year minus 621.
  OR f.year IS NULL OR (f.year IS DISTINCT FROM l.year AND f.year NOT BETWEEN 1950 AND 2027)
  OR f.price_negotiable IS NULL
  OR ((f.price IS DISTINCT FROM l.price OR f.price_negotiable IS DISTINCT FROM l.price_negotiable)
    AND ((NOT f.price_negotiable AND (f.price IS NULL OR f.price<=0))
      OR (f.price IS NOT NULL AND (f.price::text IN ('NaN','Infinity','-Infinity') OR f.price>1000000000000000 OR f.price<0))))
  OR coalesce(f.currency,'') NOT IN ('IRR','USD','EUR','AED','OMR','GEL')
  OR coalesce(f.vehicle_status,'') NOT IN ('abroad','in_transit','customs','ready')
  OR f.mileage_km<0 OR f.engine_cc NOT BETWEEN 1 AND 20000
  OR f.engine_power_hp NOT BETWEEN 1 AND 3000
  OR f.body_condition NOT IN ('clean','minor_paint','painted','panel_replaced','accident','unknown')
  OR f.technical_condition NOT IN ('healthy','needs_service','needs_repair','unknown')
  OR f.comprehensive_insurance NOT IN ('valid','expired','none','unknown')
  OR f.third_party_insurance NOT IN ('valid','expired','none','unknown') THEN
  RAISE EXCEPTION 'Invalid seller listing values' USING ERRCODE='22023';
 END IF;
 merged:=pelak_operations.listing_revision_fields(f);
 IF coalesce(cardinality(p_image_paths),0) NOT BETWEEN 1 AND 8
   OR array_ndims(p_image_paths) IS DISTINCT FROM 1 OR array_lower(p_image_paths,1) IS DISTINCT FROM 1
   OR (SELECT count(DISTINCT q) FROM unnest(p_image_paths) AS q)<>cardinality(p_image_paths) THEN
  RAISE EXCEPTION 'One to eight unique photos required' USING ERRCODE='22023';
 END IF;
 FOREACH path IN ARRAY p_image_paths LOOP
  IF NOT coalesce(path=ANY(r.base_paths),false) AND
   (path NOT LIKE l.user_id::text||'/'||r.id::text||'/%'
    OR path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]jpg$'
    OR EXISTS(SELECT 1 FROM public.listings a WHERE a.image_paths @> ARRAY[path])) THEN
   RAISE EXCEPTION 'Photo not scoped to this revision' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM storage.objects o WHERE o.bucket_id='car-images' AND o.name=path;
  IF NOT FOUND THEN RAISE EXCEPTION 'Photo not found in Storage' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF merged IS NOT DISTINCT FROM r.base_fields AND p_image_paths IS NOT DISTINCT FROM r.base_paths THEN
  RAISE EXCEPTION 'آگهی تغییری نکرده است.' USING ERRCODE='22023';
 END IF;
 UPDATE pelak_operations.published_listing_revisions SET fields=merged,image_paths=p_image_paths,status='pending',
  review_token=gen_random_uuid(),rejection_reason=NULL,submitted_at=clock_timestamp()
 WHERE id=r.id RETURNING * INTO r;
 RETURN pelak_operations.listing_revision_for_owner(r);
END $function$
$oldfunc$ THEN RAISE EXCEPTION 'Changed function: public.pelak_submit_published_listing_revision(uuid,jsonb,text[])'; END IF; END; $point_guard$;
CREATE OR REPLACE FUNCTION public.pelak_submit_published_listing_revision(p_revision_id uuid, p_fields jsonb, p_image_paths text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE lid uuid; l public.listings%ROWTYPE; r pelak_operations.published_listing_revisions%ROWTYPE; f public.listings%ROWTYPE;
        merged jsonb; path text;
BEGIN
 SELECT listing_id INTO lid FROM pelak_operations.published_listing_revisions WHERE id=p_revision_id AND owner_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Owned revision required' USING ERRCODE='42501'; END IF;
 SELECT * INTO l FROM public.listings WHERE id=lid AND user_id=auth.uid() AND listing_status='published' AND (expires_at IS NULL OR expires_at>clock_timestamp()) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Owned published listing required' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM pelak_operations.published_listing_revisions WHERE id=p_revision_id AND owner_id=l.user_id FOR UPDATE;
 IF NOT FOUND OR r.status NOT IN ('editing','rejected') OR
    r.base_fields IS DISTINCT FROM pelak_operations.listing_revision_fields(l)
    OR r.base_paths IS DISTINCT FROM l.image_paths OR r.base_published_at IS DISTINCT FROM l.published_at THEN
  RAISE EXCEPTION 'اصلاحیه دیگر قابل ارسال نیست؛ فرم را دوباره از آگهی باز کن.' USING ERRCODE='55000';
 END IF;
 IF jsonb_typeof(p_fields) IS DISTINCT FROM 'object' OR length(p_fields::text)>24000 THEN
  RAISE EXCEPTION 'Invalid listing fields' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_fields) AS k WHERE NOT (r.base_fields ? k) AND k NOT IN ('public_latitude','public_longitude')) THEN
  RAISE EXCEPTION 'Only seller fields may be edited' USING ERRCODE='42501';
 END IF;
 IF (p_fields ? 'public_latitude') IS DISTINCT FROM (p_fields ? 'public_longitude') THEN RAISE EXCEPTION 'Both coordinates required' USING ERRCODE='22023'; END IF;
 merged:=r.base_fields || p_fields;
 IF NOT (p_fields ? 'public_latitude') AND (merged->>'city' IS DISTINCT FROM r.base_fields->>'city' OR merged->>'country' IS DISTINCT FROM r.base_fields->>'country') THEN merged:=merged-'public_latitude'-'public_longitude'; END IF;
 f:=jsonb_populate_record(NULL::public.listings,merged);
 IF (f.public_latitude IS NULL) IS DISTINCT FROM (f.public_longitude IS NULL) OR (f.public_latitude IS NOT NULL AND (f.public_latitude NOT BETWEEN -90 AND 90 OR f.public_longitude NOT BETWEEN -180 AND 180)) THEN RAISE EXCEPTION 'Invalid public point' USING ERRCODE='22023'; END IF;
 IF (f.title IS DISTINCT FROM l.title AND (nullif(btrim(f.title),'') IS NULL OR char_length(f.title)>120))
  OR (f.make IS DISTINCT FROM l.make AND (nullif(btrim(f.make),'') IS NULL OR char_length(f.make)>120))
  OR (f.model IS DISTINCT FROM l.model AND (nullif(btrim(f.model),'') IS NULL OR char_length(f.model)>120))
  OR (f.country IS DISTINCT FROM l.country AND (nullif(btrim(f.country),'') IS NULL OR char_length(f.country)>120))
  OR (f.city IS DISTINCT FROM l.city AND char_length(f.city)>100)
  OR (f.trim IS DISTINCT FROM l.trim AND char_length(f.trim)>120)
  OR (f.description IS DISTINCT FROM l.description AND char_length(f.description)>5000)
  -- Both clients display domestic Solar Hijri using Gregorian storage year minus 621.
  OR f.year IS NULL OR (f.year IS DISTINCT FROM l.year AND f.year NOT BETWEEN 1950 AND 2027)
  OR f.price_negotiable IS NULL
  OR ((f.price IS DISTINCT FROM l.price OR f.price_negotiable IS DISTINCT FROM l.price_negotiable)
    AND ((NOT f.price_negotiable AND (f.price IS NULL OR f.price<=0))
      OR (f.price IS NOT NULL AND (f.price::text IN ('NaN','Infinity','-Infinity') OR f.price>1000000000000000 OR f.price<0))))
  OR coalesce(f.currency,'') NOT IN ('IRR','USD','EUR','AED','OMR','GEL')
  OR coalesce(f.vehicle_status,'') NOT IN ('abroad','in_transit','customs','ready')
  OR f.mileage_km<0 OR f.engine_cc NOT BETWEEN 1 AND 20000
  OR f.engine_power_hp NOT BETWEEN 1 AND 3000
  OR f.body_condition NOT IN ('clean','minor_paint','painted','panel_replaced','accident','unknown')
  OR f.technical_condition NOT IN ('healthy','needs_service','needs_repair','unknown')
  OR f.comprehensive_insurance NOT IN ('valid','expired','none','unknown')
  OR f.third_party_insurance NOT IN ('valid','expired','none','unknown') THEN
  RAISE EXCEPTION 'Invalid seller listing values' USING ERRCODE='22023';
 END IF;
 merged:=pelak_operations.listing_revision_fields(f);
 IF coalesce(cardinality(p_image_paths),0) NOT BETWEEN 1 AND 8
   OR array_ndims(p_image_paths) IS DISTINCT FROM 1 OR array_lower(p_image_paths,1) IS DISTINCT FROM 1
   OR (SELECT count(DISTINCT q) FROM unnest(p_image_paths) AS q)<>cardinality(p_image_paths) THEN
  RAISE EXCEPTION 'One to eight unique photos required' USING ERRCODE='22023';
 END IF;
 FOREACH path IN ARRAY p_image_paths LOOP
  IF NOT coalesce(path=ANY(r.base_paths),false) AND
   (path NOT LIKE l.user_id::text||'/'||r.id::text||'/%'
    OR path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]jpg$'
    OR EXISTS(SELECT 1 FROM public.listings a WHERE a.image_paths @> ARRAY[path])) THEN
   RAISE EXCEPTION 'Photo not scoped to this revision' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM storage.objects o WHERE o.bucket_id='car-images' AND o.name=path;
  IF NOT FOUND THEN RAISE EXCEPTION 'Photo not found in Storage' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF merged IS NOT DISTINCT FROM r.base_fields AND p_image_paths IS NOT DISTINCT FROM r.base_paths THEN
  RAISE EXCEPTION 'آگهی تغییری نکرده است.' USING ERRCODE='22023';
 END IF;
 UPDATE pelak_operations.published_listing_revisions SET fields=merged,image_paths=p_image_paths,status='pending',
  review_token=gen_random_uuid(),rejection_reason=NULL,submitted_at=clock_timestamp()
 WHERE id=r.id RETURNING * INTO r;
 RETURN pelak_operations.listing_revision_for_owner(r);
END $function$;
DO $point_guard$ BEGIN IF pg_get_functiondef('public.pelak_admin_review_published_listing_revision(uuid,uuid,boolean,text[],text)'::regprocedure) IS DISTINCT FROM $oldfunc$CREATE OR REPLACE FUNCTION public.pelak_admin_review_published_listing_revision(p_revision_id uuid, p_review_token uuid, p_approve boolean, p_reviewed_image_paths text[] DEFAULT NULL::text[], p_reason text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE lid uuid; l public.listings%ROWTYPE; r pelak_operations.published_listing_revisions%ROWTYPE; f public.listings%ROWTYPE;
 idx int; src text; target text;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(public.pelak_my_admin_role(),'') NOT IN ('admin','super_admin') OR public.pelak_admin_photo_role() IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Publication staff required' USING ERRCODE='42501';
 END IF;
 IF p_approve IS NULL OR (NOT p_approve AND (nullif(btrim(p_reason),'') IS NULL OR char_length(p_reason)>500)) THEN
  RAISE EXCEPTION 'Rejection explanation required (1–500 chars)' USING ERRCODE='22023';
 END IF;
 SELECT listing_id INTO lid FROM pelak_operations.published_listing_revisions WHERE id=p_revision_id;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO l FROM public.listings WHERE id=lid FOR UPDATE;
 IF NOT FOUND OR l.listing_status<>'published' OR (l.expires_at IS NOT NULL AND l.expires_at<=clock_timestamp()) THEN RETURN false; END IF;
 SELECT * INTO r FROM pelak_operations.published_listing_revisions
 WHERE id=p_revision_id AND review_token=p_review_token AND status='pending' FOR UPDATE;
 IF NOT FOUND OR r.owner_id IS DISTINCT FROM l.user_id
   OR r.base_fields IS DISTINCT FROM pelak_operations.listing_revision_fields(l)
   OR r.base_paths IS DISTINCT FROM l.image_paths OR r.base_published_at IS DISTINCT FROM l.published_at THEN RETURN false; END IF;
 IF NOT p_approve THEN
  UPDATE pelak_operations.published_listing_revisions SET status='rejected',rejection_reason=btrim(p_reason) WHERE id=r.id;
  RETURN true;
 END IF;
 IF cardinality(p_reviewed_image_paths) IS DISTINCT FROM cardinality(r.image_paths)
   OR array_ndims(p_reviewed_image_paths) IS DISTINCT FROM 1 OR array_lower(p_reviewed_image_paths,1) IS DISTINCT FROM 1
   OR (SELECT count(DISTINCT q) FROM unnest(p_reviewed_image_paths) AS q)<>cardinality(r.image_paths) THEN
  RAISE EXCEPTION 'Final reviewed photo required for each slot' USING ERRCODE='22023';
 END IF;
 FOR idx IN 1..cardinality(r.image_paths) LOOP
  src:=r.image_paths[idx]; target:=p_reviewed_image_paths[idx];
  IF coalesce(src=ANY(r.base_paths),false) THEN
   IF target IS DISTINCT FROM src THEN RAISE EXCEPTION 'Only the same retained photo is allowed' USING ERRCODE='42501'; END IF;
  ELSIF target IS NOT DISTINCT FROM src OR target NOT LIKE auth.uid()::text||'/'||l.id::text||'/'||r.review_token::text||'/'||split_part(split_part(src,'/',3),'.',1)||'/%'
    OR target !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]jpg$'
    OR EXISTS(SELECT 1 FROM public.listings a WHERE a.image_paths @> ARRAY[target]) THEN
   RAISE EXCEPTION 'New photos must be unique private staff-prepared copies, not raw uploads' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM storage.objects o WHERE o.bucket_id='car-images' AND o.name=target FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reviewed photo not found in Storage' USING ERRCODE='22023'; END IF;
 END LOOP;
 UPDATE pelak_operations.published_listing_revisions SET status='approved',rejection_reason=NULL WHERE id=r.id;
 f:=jsonb_populate_record(NULL::public.listings,r.fields);
 UPDATE public.listings SET title=f.title,make=f.make,model=f.model,trim=f.trim,year=f.year,mileage_km=f.mileage_km,price=f.price,currency=f.currency,country=f.country,city=f.city,description=f.description,vehicle_status=f.vehicle_status,price_negotiable=f.price_negotiable,engine_cc=f.engine_cc,engine_power_hp=f.engine_power_hp,body_condition=f.body_condition,technical_condition=f.technical_condition,comprehensive_insurance=f.comprehensive_insurance,third_party_insurance=f.third_party_insurance,
  image_paths=p_reviewed_image_paths,updated_at=now() WHERE id=l.id;
 INSERT INTO public.pelak_photo_reviews(listing_id,reviewed_paths,reviewed_by,reviewed_at)
 VALUES(l.id,p_reviewed_image_paths,auth.uid(),now())
 ON CONFLICT(listing_id) DO UPDATE SET reviewed_paths=EXCLUDED.reviewed_paths,reviewed_by=EXCLUDED.reviewed_by,reviewed_at=EXCLUDED.reviewed_at;
 RETURN true;
END $function$
$oldfunc$ THEN RAISE EXCEPTION 'Changed function: public.pelak_admin_review_published_listing_revision(uuid,uuid,boolean,text[],text)'; END IF; END; $point_guard$;
CREATE OR REPLACE FUNCTION public.pelak_admin_review_published_listing_revision(p_revision_id uuid, p_review_token uuid, p_approve boolean, p_reviewed_image_paths text[] DEFAULT NULL::text[], p_reason text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE lid uuid; l public.listings%ROWTYPE; r pelak_operations.published_listing_revisions%ROWTYPE; f public.listings%ROWTYPE;
 idx int; src text; target text;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(public.pelak_my_admin_role(),'') NOT IN ('admin','super_admin') OR public.pelak_admin_photo_role() IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Publication staff required' USING ERRCODE='42501';
 END IF;
 IF p_approve IS NULL OR (NOT p_approve AND (nullif(btrim(p_reason),'') IS NULL OR char_length(p_reason)>500)) THEN
  RAISE EXCEPTION 'Rejection explanation required (1–500 chars)' USING ERRCODE='22023';
 END IF;
 SELECT listing_id INTO lid FROM pelak_operations.published_listing_revisions WHERE id=p_revision_id;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO l FROM public.listings WHERE id=lid FOR UPDATE;
 IF NOT FOUND OR l.listing_status<>'published' OR (l.expires_at IS NOT NULL AND l.expires_at<=clock_timestamp()) THEN RETURN false; END IF;
 SELECT * INTO r FROM pelak_operations.published_listing_revisions
 WHERE id=p_revision_id AND review_token=p_review_token AND status='pending' FOR UPDATE;
 IF NOT FOUND OR r.owner_id IS DISTINCT FROM l.user_id
   OR r.base_fields IS DISTINCT FROM pelak_operations.listing_revision_fields(l)
   OR r.base_paths IS DISTINCT FROM l.image_paths OR r.base_published_at IS DISTINCT FROM l.published_at THEN RETURN false; END IF;
 IF NOT p_approve THEN
  UPDATE pelak_operations.published_listing_revisions SET status='rejected',rejection_reason=btrim(p_reason) WHERE id=r.id;
  RETURN true;
 END IF;
 IF cardinality(p_reviewed_image_paths) IS DISTINCT FROM cardinality(r.image_paths)
   OR array_ndims(p_reviewed_image_paths) IS DISTINCT FROM 1 OR array_lower(p_reviewed_image_paths,1) IS DISTINCT FROM 1
   OR (SELECT count(DISTINCT q) FROM unnest(p_reviewed_image_paths) AS q)<>cardinality(r.image_paths) THEN
  RAISE EXCEPTION 'Final reviewed photo required for each slot' USING ERRCODE='22023';
 END IF;
 FOR idx IN 1..cardinality(r.image_paths) LOOP
  src:=r.image_paths[idx]; target:=p_reviewed_image_paths[idx];
  IF coalesce(src=ANY(r.base_paths),false) THEN
   IF target IS DISTINCT FROM src THEN RAISE EXCEPTION 'Only the same retained photo is allowed' USING ERRCODE='42501'; END IF;
  ELSIF target IS NOT DISTINCT FROM src OR target NOT LIKE auth.uid()::text||'/'||l.id::text||'/'||r.review_token::text||'/'||split_part(split_part(src,'/',3),'.',1)||'/%'
    OR target !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]jpg$'
    OR EXISTS(SELECT 1 FROM public.listings a WHERE a.image_paths @> ARRAY[target]) THEN
   RAISE EXCEPTION 'New photos must be unique private staff-prepared copies, not raw uploads' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM storage.objects o WHERE o.bucket_id='car-images' AND o.name=target FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reviewed photo not found in Storage' USING ERRCODE='22023'; END IF;
 END LOOP;
 UPDATE pelak_operations.published_listing_revisions SET status='approved',rejection_reason=NULL WHERE id=r.id;
 f:=jsonb_populate_record(NULL::public.listings,r.fields);
 UPDATE public.listings SET title=f.title,make=f.make,model=f.model,trim=f.trim,year=f.year,mileage_km=f.mileage_km,price=f.price,currency=f.currency,country=f.country,city=f.city,description=f.description,vehicle_status=f.vehicle_status,price_negotiable=f.price_negotiable,engine_cc=f.engine_cc,engine_power_hp=f.engine_power_hp,body_condition=f.body_condition,technical_condition=f.technical_condition,comprehensive_insurance=f.comprehensive_insurance,third_party_insurance=f.third_party_insurance,
  public_latitude=f.public_latitude,public_longitude=f.public_longitude,image_paths=p_reviewed_image_paths,updated_at=now() WHERE id=l.id;
 INSERT INTO public.pelak_photo_reviews(listing_id,reviewed_paths,reviewed_by,reviewed_at)
 VALUES(l.id,p_reviewed_image_paths,auth.uid(),now())
 ON CONFLICT(listing_id) DO UPDATE SET reviewed_paths=EXCLUDED.reviewed_paths,reviewed_by=EXCLUDED.reviewed_by,reviewed_at=EXCLUDED.reviewed_at;
 RETURN true;
END $function$;
COMMIT;
-- Existing RLS hides drafts, allows only owned draft edits; published seller edits remain revision-gated. Null coordinates omitted from revision snapshots preserve old pending review tokens. Public search RPC/view and frontend coordinate reads must be separately reviewed before extraction or rollout.

