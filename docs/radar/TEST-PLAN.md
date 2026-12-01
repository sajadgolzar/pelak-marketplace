# Radar v2 – activation checklist

Status: SQL draft in this branch; not applied to production. Existing radar.html still uses local storage and manual live listing search. No third-party calls or push delivery are enabled.

## Deploy in isolated test project first
1. Mirror only the necessary listings schema and use synthetic accounts and listings, not production users' personal data.
2. Apply radar-backend-preview.sql. Verify function, table grants and RLS. Anonymous callers must have no access to either public radar table or scan function.
3. Authenticate two test users A and B. A creates a radar for Mazda / 3 / Rasht and 3,000,000,000 toman. B must not read, edit or delete A's rule or alerts, even with known IDs. A cannot change user_id, created_at or id, create alert rows or execute the scan. Verify the service role is server-only.
4. Run scan once as trusted worker: existing published listings establish baseline, no alerts. Run again without changes: zero. Publish a matching, non-expired listing after A's rule creation: exactly one new_listing alert for A. Repeat scan: no duplicate.
5. Lower its explicit IRR price (stored in rial) within budget: exactly one price_drop alert. Increase price: no alert. Unpublished/expired listings: no alert. Different city/model, over-budget, negotiable or foreign-currency listing with a budget: no alert. Paused rule: no alert. Test Persian/Arabic digits and letters.
6. Confirm user can mark only own alert read, remove own radar (its alerts cascade), and cannot call the scanner. Confirm two overlapping scan calls serialize. Verify transaction rollback if any scan statement fails.
7. Test scan performance with realistic volumes; full snapshot scans are an initial low-volume design. Set bounded polling only after load tests; intermediate price changes between scans can be missed. Add retention and per-account rule quota before general availability.
8. Build authenticated UI using existing Supabase session integration; keep local/demo storage clearly separate, never use a service-role key in the browser. Display server error states explicitly. Check mobile Safari and Android.
9. Connect the existing trusted notification pipeline to the radar alert inbox with an explicit opt-in, idempotent delivery and a deep link to the original listing. Verify real web push/native notifications, including closed app. No push is sent by this draft.
10. External adapters must be disabled until each provider's API terms, access, permitted frequency, data retention and display rights are confirmed. Keep the provider and original URL visible; no scraping or bypass.

## Rollback
Stop the scanner and leave the feature hidden; preserve user data. Do not remove tables or delete data without a reviewed backup and explicit approval.
