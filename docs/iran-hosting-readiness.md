# PELAK — Iran hosting readiness / آمادگی میزبانی ایران

Date: 2026-12-09
Status: planning only; no production migration, DNS change, purchase, or export has been performed.

## Licensing gate

A published account of the needs-listing trade requirements includes domestic storage of user information and six-month IP retention. Obtain the current binding permit checklist from the issuing authority before selecting the exact data residency and retention scope, including backups and processor logs. Do not claim compliance before verification.
- https://www.bazarefanavari.ir/news/ (search the online advertising and online health licensing announcement)
- https://mojavez.ir/

## Proposed target

A separate Iranian-hosted Linux server running a pinned, production-hardened self-hosted Supabase Docker deployment using PostgreSQL 17 (verify service and extension compatibility). Start with a synthetic-data staging environment. Proposed initial staging resources: 4 vCPU, 8 GB RAM, 100 GB SSD; consider 16 GB RAM and expandable storage for production after load measurements. Require locally reachable HTTPS, private database access, independent encrypted backups in an approved location, monitoring, and an image distribution plan when international connectivity is disrupted.

Do not deploy the local development CLI stack to production. Keep the existing backend and DNS unchanged until the cutover criteria are met.

## Migration inventory

- PostgreSQL: schema, functions, roles, RLS, triggers, extensions, cron schedules, support tracking identities/sequences and listing audit retention. Compare row counts and constraint definitions without exposing customer records.
- Authentication: preserve accounts and identifiers; configure email and SMS provider on staging. Validate OTP, password recovery, account ownership and admin roles. Expect managed-project sessions to need reauthentication when signing keys change.
- Storage: copy objects separately from database metadata; preserve private/public bucket permissions, signed URL behavior, listing image processing, screenshots and object cleanup. Validate checksums and permissions.
- Edge Functions: review live deployments against repository (analyze-car, pelak-android-dispatch, pelak-media-cleanup, send-sms). Configure secrets privately; never commit them.
- Pages Functions and website: verify public listing/SEO endpoints, sitemap, CORS, callbacks, local SDK and offline behavior. Update approved API endpoint and publishable key only at cutover.
- Native Android: check build-time endpoint and publishable key, APK signing/update flow, image upload, push and support. Release a tested migration-compatible app before retiring the old backend.
- Providers: SMS, mail, FCM/web push, AI services, CDN, DNS, access logs and backups. Determine data sent outside Iran and outage behavior.
- Do not use dual independent production writes; use a single authoritative database during the transition.

## Execution gates

1. Confirm required license scope and obtain provider quotation (no purchase without approval).
2. Provision isolated staging; use synthetic accounts and images. Confirm accessible from MCI and Irancell without VPN.
3. Rehearse restore with authorized encrypted backups; do not upload exports to GitHub. Verify compatibility, storage object counts/checksums, RLS, identity values, scheduled jobs and rollback process. Disable external side effects in staging.
4. Test listing submission and photo transfer, moderation, complaints with eight-digit tracking, optional identity links, OTP, logout, PWA and native Android. Test Safari/iOS, Chrome/Samsung, Firefox and public search. Benchmark 1,000 listings/day target using synthetic data.
5. Approve a maintenance window, stop writes, take final consistent backup, restore/copy final delta, verify integrity, rotate keys and route clients to the target. Restart writes only after verification. Document expected sign-in requirements.
6. Rollback: before accepting new writes, revert routing to the source if gates fail. After accepting writes on the target, reconcile new transactions first to avoid losing user changes. Keep an authorized, access-restricted rollback backup only for a documented period and residency policy.
7. After acceptance, confirm legal data-residency obligations, remove unauthorized residual copies according to retention rules, and update public privacy notice.

## References

- https://supabase.com/docs/guides/self-hosting
- https://supabase.com/docs/guides/self-hosting/docker
- https://supabase.com/docs/guides/self-hosting/restore-from-platform
- https://supabase.com/docs/guides/self-hosting/copy-from-platform-s3


## 2026-12-09 research checkpoint

The published report of the 1399 sector-specific rules explicitly includes vehicle classifieds within the needs-listing category, domestic storage of user information and six-month IP retention. The current binding permit checklist could not be retrieved from mojavez.ir; no official confirmation of the current application requirements has been obtained.

Supabase Docker documentation recommends at least 4 CPU cores, 8 GB RAM and 80 GB SSD for the complete stack. The proposed 100 GB staging SSD remains a planning estimate. Production needs separate capacity/load validation.

Indicative monthly price comparison published in Azar 1405 (4 vCPU, 8 GB RAM; not equivalent disk or traffic allowances; not firm quotes): ParsPack 3,360,900 toman (50 GB disk), ArvanCloud 3,711,600 (50 GB SSD), IranServer 4,368,318 (80 GB NVMe), Liara 4,900,000 (80 GB SSD). Source: https://pendarsolutions.ir/sarfeh/prices/4cpu-8gb/

Before purchase, request a written quote for 4 vCPU, 8 GB RAM, 100 GB SSD/NVMe, Iranian location of primary data and backups, root access, Docker support, public IPv4, bandwidth and snapshot pricing, firewall controls, and local connectivity during international outages.

Ask the permit authority to confirm: (1) exact occupational category for free vehicle classifieds without transaction/payment mediation; (2) whether domestic residency applies to databases, photos, backups, logs and foreign processors; (3) scope of six-month IP retention; (4) whether optional identity/ownership links suffice or official verification is mandatory. Do not equate external links with completed identity verification.

No order, export, production change or application submission has been made.
