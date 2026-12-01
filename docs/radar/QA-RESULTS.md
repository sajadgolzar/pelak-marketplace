# Radar database QA — 2026-12-02

Tested preview SQL blob `7773e2dd9b0fc9f6f22f7d1455b29ad7d2b88832` using transaction-scoped isolated schemas and synthetic user/listing fixtures on the Pelak PostgreSQL instance. Replaced only schema names and the auth.users foreign-key reference with an isolated fixture table. Exercised authenticated and service_role roles. The transaction was rolled back and a subsequent query confirmed both QA schemas were absent and neither live radar table existed.

## Passed
- Owner can read own rule; another authenticated identity cannot read it.
- Authenticated identity cannot execute scanner.
- Initial scan generates zero alerts.
- Matching Mazda 3 in Rasht with Persian/Latin digit normalization and IRR price inside 3 billion toman limit creates one new-listing alert.
- Repeated scan creates zero additional alerts.
- Reduction from 2.9 to 2.8 billion toman creates one price-drop alert; repeated scan creates zero.
- Second identity sees zero alerts; owner sees two.

## Remaining release gates
Negative matching cases (different city/model, over budget, expired/draft, negotiable, foreign currency), cross-account mutation and anonymous access tests, simultaneous scans, performance and quota/retention, authenticated browser UI, actual scheduled worker and opt-in Web Push/FCM delivery. No production migration, scanner schedule, push notification, external-provider connection, or website deployment was performed. SQL test success is not end-to-end feature acceptance.
