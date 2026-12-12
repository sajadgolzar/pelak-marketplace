BEGIN;
CREATE TEMP TABLE pre_listing AS SELECT * FROM public.listings;
CREATE TEMP TABLE pre_roles AS SELECT * FROM public.admin_roles;
DO $$ BEGIN
 IF has_function_privilege('anon','public.pelak_admin_showroom_delete(uuid,text)','EXECUTE') OR
 NOT has_function_privilege('authenticated','public.pelak_admin_showroom_delete(uuid,text)','EXECUTE') OR
 NOT has_function_privilege('service_role','public.pelak_admin_showroom_delete(uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'RPC ACL changed'; END IF;
END $$;
SET LOCAL ROLE authenticated;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000002';
DO $$
DECLARE target uuid:='10000000-0000-0000-0000-000000000002';
BEGIN
 BEGIN
  PERFORM public.pelak_admin_showroom_delete(target,'DELETE:'||target);
  RAISE EXCEPTION 'ordinary admin could delete own showroom';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000001';
DO $$
DECLARE target uuid:='10000000-0000-0000-0000-000000000002'; v integer; protected uuid; why text;
BEGIN
 BEGIN
  PERFORM public.pelak_admin_showroom_delete(target,'delete:'||target);
  RAISE EXCEPTION 'nonexact confirmation accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 FOR v IN 3..6 LOOP
  protected:=('10000000-0000-0000-0000-00000000000'||v)::uuid;
  why:= CASE WHEN v IN (3,6) THEN '%uploaded photos%' WHEN v=4 THEN '%linked records%' ELSE '%dependent records%' END;
  BEGIN
   PERFORM public.pelak_admin_showroom_delete(protected,'DELETE:'||protected);
   RAISE EXCEPTION 'protected profile deleted';
  EXCEPTION WHEN raise_exception THEN
   IF SQLERRM NOT LIKE why THEN RAISE; END IF;
  END;
 END LOOP;
 IF public.pelak_admin_showroom_delete(target,'DELETE:'||target) IS DISTINCT FROM true THEN RAISE EXCEPTION 'owner ad still blocks deletion'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF EXISTS((SELECT * FROM pre_listing EXCEPT ALL SELECT * FROM public.listings) UNION ALL (SELECT * FROM public.listings EXCEPT ALL SELECT * FROM pre_listing)) THEN RAISE EXCEPTION 'listing data or media references changed'; END IF;
 IF EXISTS((SELECT * FROM pre_roles EXCEPT ALL SELECT * FROM public.admin_roles) UNION ALL (SELECT * FROM public.admin_roles EXCEPT ALL SELECT * FROM pre_roles)) THEN RAISE EXCEPTION 'admin roles changed'; END IF;
 IF (SELECT count(*) FROM public.pelak_dealer_profiles)<>4 OR (SELECT count(*) FROM auth.users)<>6 THEN RAISE EXCEPTION 'unrelated profile or account changed'; END IF;
 IF (SELECT private_note FROM public.pelak_dealer_inventory) IS DISTINCT FROM 'keep inventory note'
 OR (SELECT message FROM public.pelak_dealer_soft_history) IS DISTINCT FROM 'keep loose note' THEN RAISE EXCEPTION 'notes/history changed'; END IF;
 IF EXISTS(SELECT 1 FROM public.pelak_dealer_profiles p JOIN public.listings l ON l.user_id=p.user_id WHERE l.id=1)
 OR NOT EXISTS(SELECT 1 FROM public.listings WHERE id=1 AND listing_status='published') THEN RAISE EXCEPTION 'showroom removal should remove association, not listing'; END IF;
END $$;
SET LOCAL ROLE authenticated;
SET LOCAL qa.uid='10000000-0000-0000-0000-000000000002';
DO $$
DECLARE v jsonb;
BEGIN
 v:=public.pelak_free_showroom_save('Recreated showroom','City');
 IF v->>'status' IS DISTINCT FROM 'pending' OR v->>'slug' IS DISTINCT FROM 'showroom-10000000000000000000000000000002' THEN RAISE EXCEPTION 'normal registration changed'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF EXISTS((SELECT * FROM pre_listing EXCEPT ALL SELECT * FROM public.listings) UNION ALL (SELECT * FROM public.listings EXCEPT ALL SELECT * FROM pre_listing)) THEN RAISE EXCEPTION 'registration changed listing data'; END IF;
END $$;
ROLLBACK;
