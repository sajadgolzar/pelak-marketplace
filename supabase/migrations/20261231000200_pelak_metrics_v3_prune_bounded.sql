-- Private readiness candidate: append after initial metrics-v3 migration AND ingest-cap.sql,
-- approved production rollout only. No changes to historical or aggregate tables.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='15s';
CREATE FUNCTION pelak_metrics_v3.prune_dedupe_batch(p_limit integer DEFAULT 1000)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_lim integer:=least(greatest(coalesce(p_limit,1000),1),2000);
 v_cutoff date:=(now() AT TIME ZONE 'Asia/Tehran')::date-2;
 v_events bigint:=0; v_budgets bigint:=0; v_capacity bigint:=0;
BEGIN
 -- One job globally; a competing maintenance wake exits without waiting.
 IF NOT pg_try_advisory_xact_lock(hashtextextended('pelak_metrics_v3.prune_dedupe_batch',0)) THEN
   RETURN jsonb_build_object('busy',true,'events_removed',0,'budgets_removed',0,'cutoff_day',v_cutoff);
 END IF;
 WITH eligible AS MATERIALIZED(
   SELECT day,kind,listing_id,event,actor_hash
   FROM pelak_metrics_v3.unique_events WHERE day<v_cutoff
   ORDER BY day,kind,listing_id,event,actor_hash LIMIT v_lim FOR UPDATE SKIP LOCKED
 ), deleted AS (
   DELETE FROM pelak_metrics_v3.unique_events e USING eligible q
   WHERE (e.day,e.kind,e.listing_id,e.event,e.actor_hash)=(q.day,q.kind,q.listing_id,q.event,q.actor_hash)
   RETURNING 1
 )
 SELECT count(*) INTO v_events FROM deleted;
 WITH eligible AS MATERIALIZED(
   SELECT day,actor_hash FROM pelak_metrics_v3.actor_budget WHERE day<v_cutoff
   ORDER BY day,actor_hash LIMIT v_lim FOR UPDATE SKIP LOCKED
 ), deleted AS (
   DELETE FROM pelak_metrics_v3.actor_budget b USING eligible q
   WHERE (b.day,b.actor_hash)=(q.day,q.actor_hash) RETURNING 1
 )
 SELECT count(*) INTO v_budgets FROM deleted;
 WITH eligible AS MATERIALIZED(
   SELECT day,shard FROM pelak_metrics_v3.ingest_budget WHERE day<v_cutoff-88
   ORDER BY day,shard LIMIT v_lim FOR UPDATE SKIP LOCKED
 ), deleted AS (
   DELETE FROM pelak_metrics_v3.ingest_budget b USING eligible q
   WHERE (b.day,b.shard)=(q.day,q.shard) RETURNING 1
 )
 SELECT count(*) INTO v_capacity FROM deleted;
 RETURN jsonb_build_object('capacity_rows_removed',v_capacity,'busy',false,'events_removed',v_events,'budgets_removed',v_budgets,'cutoff_day',v_cutoff);
END $$;
REVOKE ALL ON FUNCTION pelak_metrics_v3.prune_dedupe_batch(integer) FROM PUBLIC,anon,authenticated;
-- Replace the previous unbounded helper; preserve its signature.
CREATE OR REPLACE FUNCTION pelak_metrics_v3.prune_dedupe()
RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT (pelak_metrics_v3.prune_dedupe_batch(1000)->>'events_removed')::bigint;
$$;
REVOKE ALL ON FUNCTION pelak_metrics_v3.prune_dedupe() FROM PUBLIC,anon,authenticated;
COMMIT;
