# Admin lazy-review W stage helper (private-stage only)

Reviewed PR #414 head `f48f684facf2ae9a8ff9c17c993a31bc9e370be9`, base `b1fb3a4549efbccb3400356369273b6ff66664a3`; merged commit `38c6c4931d9ed1b7ee04db753a7cb6973395c73d`, exact reviewed/merged tree `6cda3c051f064e8ccc7bae5b7ddd8ed688779d33`. All six exact-head PR workflows succeeded, including 595 Node tests and the focused actual-homepage Chromium/WebKit 320/390px tests. The helper contains no runtime credentials, live server paths or deployment commands.

## Dry-run, then optional private copy

Use an operator-verified input directory consisting of `manifest.json` and `served/`. Format must be a nonempty JSON list of exactly `{path,sha256,bytes}` entries, one unique absolute manifest path per regular served file; a different or additional metadata schema stops for review instead of guessing. Use the actual verified manifest digest, not a remembered value. Verify source helper and metadata files by their reviewed SHA-256 before execution.

```sh
python3 stage.py \
  --input <APPROVED_EXISTING_W> \
  --manifest-sha256 <VERIFIED_ACTIVE_W_MANIFEST_SHA256> \
  --source-metadata-sha256 12366b0fc639acf9f4b1898e09c032a67aa76f0afb4135a20cb7768a3a4e163a \
  --merged-commit 38c6c4931d9ed1b7ee04db753a7cb6973395c73d \
  --confirm-merged-tree-reviewed YES
```

This is dry-run only. The helper first verifies the entire input manifest and served file set, retrieves only immutable public source by HTTPS, validates both Git trees and current main ancestry, and checks exact SHA-256 for old/new index and new core. It reconstructs the two exact reviewed hunks and verifies they reproduce the source byte-for-byte. The identical transformation is applied in memory to the actual approved existing W HTML, not replaced with the GitHub HTML. Exact reversal must recover every original byte, and token lists must match; no token is printed or transferred. Only index is changed and one versioned core script is added; all other manifest entries and served files remain unchanged.

Optional `--output <NEW_DISJOINT_PRIVATE_W>` creates a new private copy atomically after the same checks, then reverifies the manifest and files. New core gets exactly the existing `pelak-owner-health.js` mode/owner/group in the candidate copy; executable/special or group/other writable mode is rejected. Compare dry-run and copy manifest digests; new path count must be old + 1 and changed count exactly 2. Existing output or conflicting anchors cause refusal. If active W or source context changed, do not force a patch: privately re-review. Never substitute an old runtime key.

## Cache and headers

`pelak-sw.js` remains byte-identical; its public allowlist does not include this new admin script. The browser therefore uses an ordinary same-origin fetch under existing host policy with fixed `?v=1`, without persisting the admin UI in the offline shell. Existing `_headers` source change is for repository hosting and is **not** applied to a Tehran stage or public manifest here. Do not change web ingress/header configuration to work around a validation failure. Verify actual JS asset header policy before activation; it must return correct JS MIME type and must not be a login/error HTML redirect. Keep existing same-origin/versioned asset policies unchanged.

## Separately authorized publisher's checklist (not executed here)

1. Recheck exact active W manifest, source/render pointer, runtime public-key expiry and healthy gateway before stage and immediately before authorized publication. Retain prior verified W plus its manifest and rollback reference, protect all source/SSR/gateway/key state, and do not change the DB.
2. Private display preview under actual service identity, no public exposure: new asset accessible with JS MIME and SHA `828b91f0eda3d9ff03d8296e0be1e7caa289e573660244581d8bb53314e84e04`; index source exact delta; anonymous feed/gallery, navigation, forms, account/login, filters, SEO, map and existing analytics behave as previously. Synthetic identities and no real writes. Guest request test must show zero new admin-script requests; synthetic staff role loads script, first-download failure retries, logout clears staff UI.
3. For each of the two authorized public domains independently after any authorized publication, verify HTTP 200 on homepage and `/pelak-admin-review-core.js?v=1`, expected SHA/bytes of the JS asset, exactly one lazy entry marker, no duplicate block or missing script, public listing/category/map health, SEO canonical metadata and current public key/expiry unchanged. Check ordinary public browse under normal cache and cache revalidation; never print credentials in receipts. No fabricated analytics events or real form writes/staff authentication.
4. If any verification fails, stop. The helper has made no live change; discard only unused private candidate. If authorized publisher independently activated a W-only change, use existing separately verified W rollback to prior pointer and recheck both domains and current runtime key. Do not touch database, gateway, key configuration or unrelated release state; never repeat a live switch blindly.

## Verification record

Local synthetic mini-manifest with previously downloaded actual public homepage, existing worker and lazy JS source: immutable public GitHub source fetch and dry-run succeeded, manifest 3→4; exact patch inversion and token equality; independent private copy stage reproduced digest, old assets unchanged and new asset mode/owner equal reference. Negative cases verified: unknown manifest field, wrong digest, unmanifested file, corrupted asset, old/new source alterations, missing/duplicate anchor, existing output and unsafe path. No operational files, credentials, actual W manifest or private snapshot in these checked-in files.
