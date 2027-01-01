-- Apply only after initial metrics-v3 migration, BEFORE enabling the browser producer.
-- Private readiness candidate. The original shared catalog/legacy metrics untouched.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
CREATE TABLE pelak_metrics_v3.ingest_budget(
 day date NOT NULL, shard integer NOT NULL CHECK(shard BETWEEN 0 AND 15),
 submitted integer NOT NULL CHECK(submitted BETWEEN 1 AND 15625),
 PRIMARY KEY(day,shard)
);
ALTER TABLE pelak_metrics_v3.ingest_budget ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pelak_metrics_v3.ingest_budget FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.pelak_metrics_v3_record_batch(p_events jsonb,p_visitor uuid,p_source text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET lock_timeout='150ms' AS $$
DECLARE
 v_uid uuid:=auth.uid(); v_day date:=(now() AT TIME ZONE 'Asia/Tehran')::date;
 bh text; ah text; secret uuid; actor text; e jsonb; k text; ev text; id uuid; own uuid; a text; b text; n integer:=0;
BEGIN
 IF jsonb_typeof(p_events) IS DISTINCT FROM 'array' OR p_source IS NULL OR p_source NOT IN ('web_ir','web_com','ios_pwa','other_pwa','android') THEN
   RETURN jsonb_build_object('accepted',0);
 END IF;
 IF jsonb_array_length(p_events)=0 OR jsonb_array_length(p_events)>50 OR octet_length(p_events::text)>24000 OR (v_uid IS NULL AND p_visitor IS NULL) THEN
   RETURN jsonb_build_object('accepted',0);
 END IF;
 -- Lock identities in deterministic order to make guest->account reconciliation atomic.
 SELECT salt INTO secret FROM pelak_metrics_v3.settings WHERE singleton;
 bh:=CASE WHEN p_visitor IS NOT NULL THEN encode(sha256(convert_to(secret||':browser:'||v_day||':'||p_visitor,'UTF8')),'hex') END;
 ah:=CASE WHEN v_uid IS NOT NULL THEN encode(sha256(convert_to(secret||':account:'||v_day||':'||v_uid,'UTF8')),'hex') END;
 actor:=coalesce(ah,bh);
 PERFORM pg_advisory_xact_lock(hashtextextended(least(coalesce(ah,bh),coalesce(bh,ah)),0));
 IF ah IS NOT NULL AND bh IS NOT NULL AND ah<>bh THEN
   PERFORM pg_advisory_xact_lock(hashtextextended(greatest(ah,bh),0));
 END IF;
 -- Reserve a bounded number of submitted events across all identities/domains.
 -- Even invalid/duplicate attempts consume the day budget; no identity rows are
 -- created for empty/over-budget batches. Fail closed for analytics only.
 INSERT INTO pelak_metrics_v3.ingest_budget(day,shard,submitted)
 VALUES(v_day,get_byte(decode(substr(actor,1,2),'hex'),0)%16,jsonb_array_length(p_events))
 ON CONFLICT(day,shard) DO UPDATE SET submitted=ingest_budget.submitted+excluded.submitted
 WHERE ingest_budget.submitted+excluded.submitted<=15625;
 IF NOT FOUND THEN RETURN jsonb_build_object('accepted',0,'limited',true); END IF;
 INSERT INTO pelak_metrics_v3.actor_budget(day,actor_hash,calls) VALUES(v_day,actor,jsonb_array_length(p_events))
 ON CONFLICT(day,actor_hash) DO UPDATE SET calls=actor_budget.calls+excluded.calls
 WHERE actor_budget.calls+excluded.calls<=3000;
 IF NOT FOUND THEN RETURN jsonb_build_object('accepted',0,'limited',true); END IF;
 -- Sort entities consistently to avoid competing aggregate-row locks.
 FOR e IN SELECT value FROM jsonb_array_elements(p_events) ORDER BY value->>'kind',coalesce(value->>'listing_id',value->>'slug'),value->>'event' LOOP
   k:=e->>'kind'; ev:=e->>'event'; id:=null; own:=null;
   IF k IS NULL OR k NOT IN ('vehicle','category','storefront','showroom') OR ev IS NULL OR ev NOT IN ('impression','detail') THEN CONTINUE; END IF;
   IF k='showroom' THEN
     IF length(coalesce(e->>'slug','')) NOT BETWEEN 1 AND 160 THEN CONTINUE; END IF;
     id:=md5('pelak-showroom:'||(e->>'slug'))::uuid;
     SELECT p.user_id INTO own FROM public.pelak_dealer_profiles p
     WHERE p.slug=e->>'slug' AND p.status IN ('pending','approved') AND (p.free_profile_public OR (p.status='approved' AND EXISTS (
       SELECT 1 FROM public.pelak_dealer_subscriptions s JOIN public.admin_roles a ON a.user_id=s.payment_verified_by AND a.role='super_admin'
       WHERE s.dealer_id=p.user_id AND s.status='active' AND s.plan IN ('pro','vip') AND s.paid_amount>0 AND s.starts_at<=now() AND s.ends_at>now()
     )));
   ELSE
     IF coalesce(e->>'listing_id','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN CONTINUE; END IF;
     id:=(e->>'listing_id')::uuid;
     SELECT c.owner_id INTO own FROM pelak_metrics_v3.catalog c WHERE c.kind=k AND c.listing_id=id AND c.visible;
   END IF;
   IF own IS NULL THEN CONTINUE; END IF;
   -- A browser view and its authenticated view represent the same unique daily event.
   SELECT x.actor_hash INTO a FROM pelak_metrics_v3.unique_events x
    WHERE x.day=v_day AND x.kind=k AND x.listing_id=id AND x.event=ev AND x.account_hash=ah;
   SELECT x.actor_hash INTO b FROM pelak_metrics_v3.unique_events x
    WHERE x.day=v_day AND x.kind=k AND x.listing_id=id AND x.event=ev AND x.browser_hash=bh;
   IF own=v_uid THEN
     -- Remove only an anonymous event from this browser, never another authenticated account's event.
     IF b IS NOT NULL THEN
       DELETE FROM pelak_metrics_v3.unique_events x WHERE x.day=v_day AND x.kind=k AND x.listing_id=id AND x.event=ev AND x.actor_hash=b AND x.account_hash IS NULL;
       IF FOUND THEN UPDATE pelak_metrics_v3.daily d SET impressions=impressions-(ev='impression')::int,details=details-(ev='detail')::int WHERE d.day=v_day AND d.kind=k AND d.listing_id=id; END IF;
     END IF;
     CONTINUE;
   END IF;
   IF a IS NOT NULL THEN
     IF b IS NOT NULL AND b<>a THEN
       DELETE FROM pelak_metrics_v3.unique_events x WHERE x.day=v_day AND x.kind=k AND x.listing_id=id AND x.event=ev AND x.actor_hash=b AND x.account_hash IS NULL;
       IF FOUND THEN UPDATE pelak_metrics_v3.daily d SET impressions=impressions-(ev='impression')::int, details=details-(ev='detail')::int WHERE d.day=v_day AND d.kind=k AND d.listing_id=id; END IF;
     END IF;
     CONTINUE;
   END IF;
   IF b IS NOT NULL THEN
     IF ah IS NOT NULL THEN
       UPDATE pelak_metrics_v3.unique_events x SET account_hash=ah WHERE x.day=v_day AND x.kind=k AND x.listing_id=id AND x.event=ev AND x.actor_hash=b AND x.account_hash IS NULL;
     END IF;
     CONTINUE;
   END IF;
   INSERT INTO pelak_metrics_v3.unique_events(day,kind,listing_id,event,actor_hash,browser_hash,account_hash,source)
   VALUES(v_day,k,id,ev,actor,bh,ah,p_source) ON CONFLICT DO NOTHING;
   IF FOUND THEN
     INSERT INTO pelak_metrics_v3.daily(day,kind,listing_id,impressions,details)
     VALUES(v_day,k,id,(ev='impression')::int,(ev='detail')::int)
     ON CONFLICT(day,kind,listing_id) DO UPDATE SET impressions=daily.impressions+excluded.impressions,details=daily.details+excluded.details;
     n:=n+1;
   END IF;
 END LOOP;
 RETURN jsonb_build_object('accepted',n);
EXCEPTION WHEN lock_not_available THEN
 -- Block rolls back all partial writes in this RPC. A slow analytics lock never
 -- holds a caller indefinitely or requires synchronous retry on browse routes.
 RETURN jsonb_build_object('accepted',0,'limited',true);
END $$;
REVOKE ALL ON FUNCTION public.pelak_metrics_v3_record_batch(jsonb,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pelak_metrics_v3_record_batch(jsonb,uuid,text) TO anon,authenticated;
COMMIT;
