# Listing follow-up rollout (not enabled by this branch)

This records a single recent signed-in Web/PWA attempt per account, not its contents. A genuine fresh start (not opening a draft from My Ads) creates a marker. Subsequent form input/change signals are coalesced to at most one per minute; the SQL queue excludes activity in the last hour (so an idle foreground tab does not count as active forever). Saving the newly created draft associates it with the attempt without exposing the draft contents. Submitting through any official client clears the associated attempt; a recent same-owner submission also suppresses an unbound start when its draft-link event was missed. After seven days an hourly cleanup removes old rows; account deletion cascades immediately.

No guest IDs, form data, IP, device, email, or phone are stored in the attempt table. The admin queue only shows state and time, and contact is fetched for one selected row at a time; only an existing confirmed email is supported. The link opens a prepared draft in the admin's mail client. It never sends mail. Dismissal removes the attempt from review until a genuinely later fresh start. Add a concise user-facing mention in the registration UI/privacy policy before rollout; if guidance is unwanted, don't contact the person again.

## Index integration (owned by parent web release)

1. Load `<script src="/pelak-listing-followup.js" defer></script>` before any dependent deferred integrations, deploy SQL before exposing either hook.
2. At the end of the routing function `show(view,options)`, before `return true`, add `window.pelakListingHelp?.onView(view);`; also call it from initial route setup when loading a direct sell link, if initialization uses a different path.
3. In `saveListing`, immediately after successfully inserting a **new** listing row and capturing `savedId` (not for arbitrary edit), add `void window.pelakListingHelp?.saved(savedId);` before navigating away or starting review. Listing submissions delete matching attempts themselves.
4. Register the super-admin-only logical admin section `listing-followup` and set its heading to «ثبت‌های ناتمام». Call `window.pelakMountListingFollowup?.(paneBody)` when constructing its pane after admin authorization. The existing `pelak:admin-section` event (detail.section) triggers queue loading and clears previously revealed emails when leaving. Use a body element reserved for this component.
5. The SDK's existing `pelak:db-ready` and `pelak:admin-role` events drive account/role state. Keep standard RLS and super-admin route checks alongside the database checks.
6. Only a new Android release with corresponding entry/submit instrumentation would add Android start tracking. This branch does not change Android or its current QA build.
