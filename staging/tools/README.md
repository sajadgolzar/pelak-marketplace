# PELAK 7.3: review candidate — no production deployment

Base: `8cabf918912eeb5ec9ed9b3f16a3467395d2811c`. Existing tools preserved: estimator, daily pricing, comparison, radar, and import budget. Catalog contains 20 new calculators (9 vehicle, 5 property, 6 financial); forms use only local calculations. Insurance premium and regional property brokerage commission are intentionally held, not linked or indexed. No API purchases or other new expenses.

## Source validation (1405/10/03)
- Transfer tax legal basis: article 30, enacted VAT law (1400), signed document scan: https://irfederation.ir/wp-content/uploads/2021/07/14000302vat.pdf . Actual quoted tax and plate/service costs entered by user, not computed from market price. The 1405 transfer tax model table was not independently retrieved. Official portal: https://cartransfer.tax.gov.ir — no integration.
- Accident diminution: Council of Insurance resolution 1403/08/02, effective 1403/10/01 distinguishes insured loss from market diminution; tool uses before/after expert estimates, not an invented coefficient or insured payout.
- VAT: official circular 200/1005/ص, 1405/01/31 row 3-6-1: https://qavanin.ir/Law/TreeText/?IDS=2617869460704551710 . General 10% in 1405, editable, not for exempt or special rate items. After 1405 the default is blank unless separately verified.
- Tehran union page https://www.amlaktehran.org/Pagecontent/6 lists old 1403 calculator; regional current coefficients are not verified. New Cabinet 1404/07/02 regulation 111172/ت64434هـ uses Article 64 tax-assessed value, county coefficients and caps. Do not infer price-based percentage.
- Third-party insurance: base 1405 tariffs found in reproduced circular only, not primary direct authority and not complete premium. Hold until independently verified rate/conditions.
- Loan/discount/ROI/rental calculations use explicit user-supplied hypothetical inputs; no interest/rental conversion defaults. Year-only conversion returns overlapping years rather than one fabricated exact year.

## Privacy and limited DB deployment
`stage73-tools.sql` is staging-only and must not run on production before approved design and explicit limited database permission. It adds 3 private RLS tables (gate, public-safe configuration, coarse per-tool/day/session counts) and role-checked functions. Gate starts OFF. No existing records or policies changed, no form inputs or user/listing IDs retained by analytics. Conversion requires a verified successful submission by the authenticated owner; category attribution counts only fresh owned pending drafts after use. This counts observed sessions, not unique visitors or all conversions. Bounded collection 5,000 new use records/day and 35 days retention (only new anonymous analytics); report identifies a capped day. No added requests on homepage for guest users; optional calls only on successful tool calculation or actual subsequent submission. Public config is retrieved on tools pages; offline/failed connection uses built-in calculator defaults, so a newly toggled disabled tool may still be accessible offline. To disable everywhere on the next online release, remove the route from the catalog + sitemap and regenerate. No sensitive value stored or sent by tools.

## Rollout plan
1. User design approval and isolated tests in all three engines; confirm current main matches base/rebase without dropping contributions, compare home speed without regression.
2. Take fresh scoped backup and validate restoration; if DB change is approved independently, confirm target schema signatures read-only, apply disabled-gate additive SQL and validate access; no user/rate change without source.
3. Merge only after approval and checks; verify exact files both domains, analytics gate then enabled after release validation. No real test ads, no Android, no 7.4.
4. Rollback: switch gate off, revert web commit(s); retain newly collected records, no destructive schema removal or existing user data edits.
