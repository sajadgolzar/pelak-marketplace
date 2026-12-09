CREATE OR REPLACE FUNCTION public.pelak_pro_update_inventory(p_listing uuid, p_availability text, p_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_dealer uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
  END IF;

  IF p_listing IS NULL
     OR p_availability IS NULL
     OR p_availability NOT IN (
       'available',
       'reserved',
       'sold',
       'in_transit',
       'customs'
     )
     OR length(coalesce(p_code, '')) > 48
  THEN
    RAISE EXCEPTION 'Invalid inventory data';
  END IF;

  SELECT dealer_id
  INTO v_dealer
  FROM public.pelak_dealer_inventory
  WHERE listing_id = p_listing
    AND (dealer_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.pelak_dealer_team t
      WHERE t.dealer_id = pelak_dealer_inventory.dealer_id
        AND t.member_id = auth.uid()
        AND t.role IN ('manager','editor')
    ))
  FOR UPDATE;

  IF v_dealer IS NULL
     OR NOT public.pelak_pro_access(v_dealer)
  THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
  END IF;

  UPDATE public.pelak_dealer_inventory
  SET
    availability = p_availability,
    stock_code = nullif(btrim(p_code), ''),
    updated_at = now()
  WHERE listing_id = p_listing
    AND dealer_id = v_dealer;

  RETURN FOUND;
END;
$function$
;
