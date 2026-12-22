-- ONLY run on isolated local Supabase from category-reservation-local-stack QA.
CREATE TABLE public.stage1_test_admin_roles(user_id uuid PRIMARY KEY REFERENCES auth.users, role text NOT NULL);
ALTER TABLE public.stage1_test_admin_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stage1_test_admin_roles FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.pelak_my_admin_role() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT role FROM public.stage1_test_admin_roles WHERE user_id=auth.uid()
$$;
