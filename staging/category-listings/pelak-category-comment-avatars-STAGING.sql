-- STAGING ONLY: public category comment avatar projection.
-- Apply only after approval and exact function/ACL backup. No user-data writes.
-- Existing public vehicle comment projection is the model; private media buckets remain excluded.
DO $fix$
DECLARE
  d text; n text;
  a text := $s$coalesce(pr.display_name,'کاربر پلاک') AS display_name,$s$;
  b text := $s$FROM pelak_social.category_comments x LEFT JOIN pelak_social.profiles pr ON pr.user_id=x.author_id$s$;
BEGIN
  SELECT pg_get_functiondef('pelak_social.category_client_api(text,jsonb)'::regprocedure) INTO d;
  IF md5(d)<>'ba80c8f5bf45ee7c3edfb3f25e16509f' THEN
    RAISE EXCEPTION 'category social function changed; stop';
  END IF;
  IF (length(d)-length(replace(d,a,'')))/length(a)<>1 OR (length(d)-length(replace(d,b,'')))/length(b)<>1 THEN
    RAISE EXCEPTION 'category social function expected clauses changed; stop';
  END IF;
  n:=replace(replace(d,a,a||'o.name AS avatar_path,o.updated_at AS avatar_version,'),b,b||$s$ LEFT JOIN storage.objects o ON o.bucket_id='pelak-social-avatars' AND o.name=pr.public_id::text||'/avatar.jpg'$s$);
  IF n=d THEN RAISE EXCEPTION 'avatar projection not patched'; END IF;
  EXECUTE n;
END $fix$;
