-- Disposable test fixture, never apply to production.
CREATE TABLE public.pelak_dealer_profiles(user_id uuid PRIMARY KEY REFERENCES auth.users(id),business_name text,city text,contact_phone text,public_phone text,bio text,status text,slug text,free_profile_public boolean,free_avatar_path text,free_cover_path text,logo_url text,updated_at timestamptz);
ALTER TABLE public.pelak_dealer_profiles ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.pelak_free_showroom_me() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT to_jsonb(p) FROM public.pelak_dealer_profiles p WHERE p.user_id=auth.uid() LIMIT 1 $$;
REVOKE ALL ON FUNCTION public.pelak_free_showroom_me() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.pelak_free_showroom_me() TO authenticated;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES('pelak-showrooms','pelak-showrooms',true,5242880,ARRAY['image/jpeg']);
CREATE POLICY pelak_showrooms_owner_upload_v1 ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='pelak-showrooms' AND (storage.foldername(name))[1]=auth.uid()::text AND (storage.filename(name) LIKE 'avatar-%.jpg' OR storage.filename(name) LIKE 'cover-%.jpg'));
