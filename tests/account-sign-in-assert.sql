BEGIN;
DO $$ BEGIN
 IF has_function_privilege('anon','public.pelak_record_account_sign_in(text)','EXECUTE') OR has_function_privilege('anon','public.pelak_owner_account_sign_ins(text,integer)','EXECUTE') OR has_table_privilege('authenticated','pelak_operations.account_sign_in_activity','SELECT') THEN RAISE EXCEPTION 'Public access'; END IF;
END $$;
SET LOCAL ROLE authenticated;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000001';
SET LOCAL qa.sid='20000000-0000-0000-0000-000000000002';
DO $$ BEGIN IF public.pelak_record_account_sign_in('website') THEN RAISE EXCEPTION 'Other account session accepted'; END IF; END $$;
SET LOCAL qa.sid='20000000-0000-0000-0000-000000000001';
DO $$ BEGIN
 IF NOT public.pelak_record_account_sign_in('website') OR NOT public.pelak_record_account_sign_in('pwa') OR NOT public.pelak_record_account_sign_in('android') THEN RAISE EXCEPTION 'Real sign-in missing'; END IF;
 IF public.pelak_record_account_sign_in('email') THEN RAISE EXCEPTION 'Invalid channel accepted'; END IF;
 PERFORM public.pelak_record_account_sign_in('website');
 BEGIN
  PERFORM public.pelak_owner_account_sign_ins();
  RAISE EXCEPTION 'Read permitted for user';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000002';
SET LOCAL qa.sid='20000000-0000-0000-0000-000000000002';
DO $$ BEGIN IF public.pelak_record_account_sign_in('website') THEN RAISE EXCEPTION 'Anonymous account accepted'; END IF; END $$;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000003';
SET LOCAL qa.sid='20000000-0000-0000-0000-000000000003';
SET LOCAL qa.role='moderator';
DO $$ BEGIN
 IF public.pelak_record_account_sign_in('website') THEN RAISE EXCEPTION 'Restored session accepted'; END IF;
 BEGIN
  PERFORM public.pelak_owner_account_sign_ins();
  RAISE EXCEPTION 'Read permitted for ordinary staff';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL qa.role='super_admin';
DO $$ BEGIN
 IF (SELECT count(*) FROM public.pelak_owner_account_sign_ins()) <> 3 OR (SELECT count(*) FROM public.pelak_owner_account_sign_ins('website')) <> 1
 OR (SELECT email FROM public.pelak_owner_account_sign_ins('website')) IS DISTINCT FROM 'user@example.invalid' THEN RAISE EXCEPTION 'History, filter or dedup failed'; END IF;
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE user_id='10000000-0000-0000-0000-000000000001';
DELETE FROM auth.users WHERE id='10000000-0000-0000-0000-000000000001';
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pelak_operations.account_sign_in_activity) THEN RAISE EXCEPTION 'Deleted account retained'; END IF; END $$;
ROLLBACK;
