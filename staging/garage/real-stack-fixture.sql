-- Disposable local Supabase fixture only. Do not execute against hosted project.
CREATE TABLE public.admin_roles(user_id uuid PRIMARY KEY REFERENCES auth.users(id),role text NOT NULL);
CREATE FUNCTION public.pelak_my_admin_role() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT role FROM public.admin_roles WHERE user_id=auth.uid() $$;
CREATE TABLE public.listings(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),created_at timestamptz NOT NULL DEFAULT statement_timestamp());
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
