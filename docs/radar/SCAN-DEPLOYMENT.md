# Radar production deployment

Database migration `pelak_radar_rules_and_alerts_v1` applied; RLS verified on both rule and alert tables. Anonymous read denied and authenticated scan denied. Initial service-role scan initialized one active listing with zero alerts. Subsequent isolated QA passed negative matches, cross-account mutation and anonymous denial, 20-slot quota, pause and deduplication.

Production Cron job `pelak-radar-scan-v1` (job ID 4) is active on `*/5 * * * *`. Existing pg_cron extension reused. Command:

```sql
set statement_timeout='30s'; set role service_role; select public.pelak_radar_scan(); reset role;
```

First logged scheduled execution succeeded on 2026-12-01 at 22:15 UTC. No active user rules existed at preflight. There is no push delivery or authenticated UI yet; no external sources enabled. Polling can miss intermediate changes. Monitor performance and failures before increasing volume.

To stop this specific job without deleting user data, an authorized administrator can run `select cron.unschedule('pelak-radar-scan-v1');`. Existing unrelated cron jobs must not be changed. No additional paid external service was added; normal Supabase resource usage still applies.
