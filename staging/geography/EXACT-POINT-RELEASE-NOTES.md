# Exact public location: rollout gate (not migrated)

Existing same-origin GeoNames/Natural Earth data only contains representative places and outlines; a coordinate calculated on it is not a street-address reference. The optional point-selection callback is not connected to production forms and writes nothing. Existing public city/neighborhood and approximate search continue to work.

For a real street map, prefer regionally hosted OSM vector data on existing infrastructure if capacity tests permit without added cost. Geofabrik offers Iran source extracts and an experimental vector tile package (roughly 220 MB PBF/624 MB package as checked). Serve only requested ranges/tiles, lazy-load on map opening, keep required OSM ODbL attribution and licensing, and verify city-level street coverage and real device timing with an Iran connection. No claim has been made that public internet endpoints are reachable within Iran. Do not copy or prefetch OSM standard tiles. Their availability is best effort, and production use would require all provider policy requirements.

Sources: https://download.geofabrik.de/asia/iran/index.html and https://operations.osmfoundation.org/policies/tiles/

Backend proposal after approval: nullable explicitly named public_latitude/public_longitude pair in owner-controlled ad/store draft models; pair check (both present or both null, finite bounds, constrained precision); enable writes only using existing authenticated owner-scoped save/review pathways. Snapshot the pair together during existing publication/revision transactions into public projections, only if user tapped “ثبت و نمایش موقعیت”. No profile or GPS sharing. Edits replace/remove the pair; moderation and existing withdraw/unpublish operations remain authoritative. Old rows remain null; city/neighborhood still show without fabricated exact pins. Never expose a draft pair to anonymous users; validate permissions and publication/rollback locally before any application. This proposal is not DDL and does not change production.

## Exact write / approval inventory

- Category ads: add the nullable constrained pair to `public.pelak_category_listing_drafts` and `public.pelak_category_public_listings`. Draft writes are via the category owner save path (column grants + existing policies owner UID, editable draft/returned). `public.pelak_category_draft_submit` still gates pending status. `public.pelak_category_approve` / `pelak_category_private.approve` must copy both columns in its projection upsert, not during draft saving.
- Storefronts: the pair belongs in `public.pelak_storefront_drafts` and `public.pelak_public_category_storefronts`. Owner save and `public.pelak_storefront_begin_revision_v1` must preserve the pair; `public.pelak_storefront_submit_with_avatar_v1` remains the submit gate. Both normal `public.pelak_storefront_publish` / `pelak_category_private.storefront_publish` and real-estate `public.pelak_storefront_approve_realestate_v1` must copy/remove the pair atomically on approval, not on edit.
- Do not silently include canonical vehicles: their `public.listings` workflow includes separately staged `pelak_open_published_listing_revision`, `pelak_submit_published_listing_revision`, and `pelak_admin_review_published_listing_revision`. Review the live RPC bodies first and keep old publications untouched during resubmission. Never put coordinate keys inside free-form descriptions, generic profile storage, query telemetry, or any location-search preference.
- SQL acceptance: anon denied on drafts and pending coordinates; B denied modifying A's point; invalid/out-of-range/unpaired input rolls back; stale revision cannot overwrite; removed point retains nulls on reapproval; previous public pair unchanged during pending revision; unsubscribe/withdraw stops visibility; legacy rows null; coordinates absent from existing approximate search filters; future explicit navigation uses artist/user-selected pin only.

## 4 Dey follow-up, after explicit owner approval

The gesture-only release above was followed by a separately scoped optional coordinate
pair implementation. The two guarded additive SQL migrations in this directory are
manual review/apply assets, **not** automated startup migrations; no old rows are
backfilled. pelak-point-schema-qa.mjs verifies synthetic ownership,
bounds, legacy-pending compatibility, approved projection, old publication during
pending revision, and clear/remove behavior for all three model families.

The precise picker now loads a street map only on demand, with local Leaflet
1.9.4 and interactive OSM tiles (see /pelak-street-map-SOURCE.txt). The old
same-origin schematic is an explicitly labeled fallback. Region selection and
geographic search continue to use their existing approximate local reference.
The picker stores only the point explicitly confirmed for public display,
not raw GPS background data or profile location. No new cost or provider key;
tile service is best effort, and four successful Iran HEAD probes are not
physical-device or carrier proof. Public details are read-only and use
approved/unexpired records. If schema readiness is unknown/absent, no false
point-save feedback is presented; stale points cannot survive a city change.
