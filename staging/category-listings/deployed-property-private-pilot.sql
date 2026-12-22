BEGIN;
CREATE SCHEMA pelak_property_pilot_private;
REVOKE ALL ON SCHEMA pelak_property_pilot_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA pelak_property_pilot_private TO authenticated;
CREATE TABLE public.pelak_property_pilot_drafts (
 owner_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 title text NOT NULL CHECK(char_length(btrim(title)) BETWEEN 2 AND 100),
 city text NOT NULL CHECK(char_length(btrim(city)) BETWEEN 2 AND 60),
 neighborhood text NOT NULL CHECK(char_length(btrim(neighborhood)) BETWEEN 1 AND 100),
 deal text NOT NULL CHECK(deal IN ('sale','rent')),
 meters integer NOT NULL CHECK(meters BETWEEN 1 AND 100000),
 rooms integer NOT NULL CHECK(rooms BETWEEN 0 AND 100),
 sale_price bigint,
 deposit bigint,
 rent bigint,
 description text NOT NULL DEFAULT '' CHECK(char_length(description)<=1800),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','pending','returned')),
 CHECK((deal='sale' AND sale_price BETWEEN 1 AND 1000000000000000 AND sale_price IS NOT NULL AND deposit IS NULL AND rent IS NULL)
 OR (deal='rent' AND sale_price IS NULL AND deposit BETWEEN 0 AND 1000000000000000 AND rent BETWEEN 0 AND 1000000000000000
 AND deposit IS NOT NULL AND rent IS NOT NULL AND (deposit>0 OR rent>0)))
);
ALTER TABLE public.pelak_property_pilot_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pelak_property_pilot_drafts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.pelak_property_pilot_drafts TO authenticated;
GRANT INSERT(title,city,neighborhood,deal,meters,rooms,sale_price,deposit,rent,description),
 UPDATE(title,city,neighborhood,deal,meters,rooms,sale_price,deposit,rent,description)
 ON public.pelak_property_pilot_drafts TO authenticated;
CREATE POLICY pelak_property_pilot_read ON public.pelak_property_pilot_drafts FOR SELECT TO authenticated
 USING(owner_id=(SELECT auth.uid()) AND (SELECT public.pelak_my_admin_role()::text)='super_admin');
CREATE POLICY pelak_property_pilot_write ON public.pelak_property_pilot_drafts FOR INSERT TO authenticated
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status='draft' AND (SELECT public.pelak_my_admin_role()::text)='super_admin');
CREATE POLICY pelak_property_pilot_edit ON public.pelak_property_pilot_drafts FOR UPDATE TO authenticated
 USING(owner_id=(SELECT auth.uid()) AND status IN('draft','returned') AND (SELECT public.pelak_my_admin_role()::text)='super_admin')
 WITH CHECK(owner_id=(SELECT auth.uid()) AND status IN('draft','returned') AND (SELECT public.pelak_my_admin_role()::text)='super_admin');

CREATE FUNCTION pelak_property_pilot_private.transition(p_action text) RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE u uuid:=auth.uid();
 BEGIN
  IF u IS NULL OR public.pelak_my_admin_role()::text IS DISTINCT FROM 'super_admin'
  THEN RAISE insufficient_privilege; END IF;
  IF p_action='submit' THEN
   UPDATE public.pelak_property_pilot_drafts SET status='pending' WHERE owner_id=u AND status IN('draft','returned');
  ELSIF p_action='return_to_draft' THEN
   UPDATE public.pelak_property_pilot_drafts SET status='returned' WHERE owner_id=u AND status='pending';
  ELSE RAISE exception 'Invalid transition' USING errcode='22023';
  END IF;
  IF NOT FOUND THEN RAISE exception 'Draft is unavailable' USING errcode='22023'; END IF;
 END $$;
CREATE FUNCTION public.pelak_property_pilot_transition(p_action text) RETURNS void
 LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT pelak_property_pilot_private.transition(p_action) $$;
REVOKE ALL ON FUNCTION pelak_property_pilot_private.transition(text),public.pelak_property_pilot_transition(text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION pelak_property_pilot_private.transition(text),public.pelak_property_pilot_transition(text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
