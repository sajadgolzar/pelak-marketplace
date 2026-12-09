# مرکز مدیریت هوشمند پلاک — PELAK AI Operations
2026-12-09 — Phase 1: coordinated AI review, evidence-based monitoring, human-controlled releases.

This is the operational charter for the PELAK project, not a claim that nine independent AI services are deployed. Use the existing owner-only health dashboard (pelak-owner-health.js), scheduled database health snapshots, existing GitHub Actions and the Iran hosting roadmap. Keep the current website and apps unchanged by this initial rollout.

## Responsibilities

| Role | Daily evidence / deliverable | Authority in phase 1 |
|---|---|---|
| Coordinator | Consolidate nine reviews, prioritize critical faults, deduplicate findings, track evidence and next step | report / plan |
| Development | Review current commits, failed CI, reproducible web/native bugs, prepare small patch proposal | read / propose |
| Infrastructure | Review owner health samples, DB/storage usage, job failures, domains and deployment synchronization | read / alert |
| Database | Review indexes, query performance and RLS advisories when available, audit retention and support tracking | read / propose; no schema mutation |
| Security | Review new actionable advisories, dependencies, public exposure and access-control regressions | read / alert; no credential disclosure |
| SEO | Check canonical, sitemap, public pages, search console data when accessible | read / propose; no invented metrics |
| QA | Review actual browser/Android build and tests, label synthetic tests separately from device/real Iranian network tests | read / propose |
| Support | Count open/answered/closed requests, flag backlog and failures; no private message bodies required | aggregate only; no customer replies |
| Moderation | Count draft, published and reported listings, flag queue delays | aggregate only; no automated rejection, deletion or publishing |
| Growth | Use available aggregate growth metrics, suggest one testable improvement | read / propose |

## Operating limits

- No automatic production writes, releases, database changes, DNS changes, ad moderation, customer messages, purchases, disclosure of secrets or personal data in phase 1.
- Never access private customer contents merely to produce a report. Use aggregates, metadata and public evidence. Do not copy data out of its approved residency.
- Stop and flag uncertainty if a connector, permission, test, API or source is unavailable. Never infer a live deployment from a repository commit or claim Iran accessibility from overseas CI.
- Critical findings: outage, confirmed privacy/security issue, data loss risk or significant failure of login/upload/publication. Report immediately upon detection in a scheduled run; daily cadence is not 24/7 incident response.
- High priority: repeated failures, growing queues, stale health snapshot, sync drift, confirmed regressions; normal: optimization, SEO, planned scaling.
- Before a proposed release, use small reversible changes, preserve current design, test affected flows and rollback; human approval for production changes in this workflow. No competing autonomous writers. Keep price monitoring and licensing checklist separate. Price outlier controls remain deferred. Optional verification remains optional.
- No new infrastructure spend until the owner approves. Human technical oversight remains necessary for incidents and compliance.

## Daily output

Persian concise report: time and sources; observed facts with links; failed/missing checks; severity; one prioritized next action; distinction between findings, proposed fixes, and verified completed fixes. Report changes rather than repeat old issues. If nothing actionable, say so without guaranteeing everything is healthy.

## Next phases (not enabled)

Staged patch/PR creation and tests on isolated branches, then approval-gated deployments; alerting on measured thresholds; dedicated workers only when cost and growth justify them. No autonomous irreversible operations.

Related roadmap: [Iran hosting readiness](iran-hosting-readiness.md).
