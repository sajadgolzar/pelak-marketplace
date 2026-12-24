# PELAK Android redesign — draft, not release

Baseline: production web 55, Android 0.4.54 (61), existing native vehicle card.
This branch is an isolated QA candidate. Do not merge or publish any APK until the owner approves the actual tested design.

## Navigation & UX
- Preserve the five native bottom destinations. Categories fit in a grid; vehicle remains default. All is a merged native public feed. Category-specific galleries use the same presentation card; the existing vehicle gallery, controls and implementation remain unchanged.
- Discover: grouped, two-column utilities, truthful web-backed route labels until native parity is tested.
- Register: native vehicle form and explicit route to existing category forms; preserve the intended registration destination after login.
- PELAK me: account, existing ad management, business, garage, invitations and notifications grouped. No gate or change to backend ownership policies.
- Only existing public APIs and official HTTPS destinations. Never transfer session tokens in URLs or add placeholders for unavailable payment services.
- Side-by-side debug-only APK with separate applicationId. Release ID and signing/download metadata untouched.

## Release blockers (not complete)
1. Test native unified/public category feed, filtered paging, signed gallery/wait/cycle, exact card parity and all live categories. Native interactions/contact/detail and cross-category saved/social state must use their own verified APIs; no fake buttons. No leakage from lost-document images or private drafts.
2. Implement native category forms with required province/city, photo upload and review/owner lifecycle, map/geography, storefront directories and native editing. For now explicit web-backed routes use the live site (no session injection).
3. Complete native garage and tools/form flows; restore private session continuity with a supported safe architecture. Only genuinely active payment integrations may be represented as operational.
4. Verify offline recovery, duplicate submission prevention, Android versions/device sizes and real Samsung/other phones, SMS and notification delivery with approved test accounts. Preserve older app users and update signer. Do not use real account data for destructive tests.
5. Compile and instrument exact final head, capture comparison screenshots and real gestures; measure speed under same conditions. User review of side-by-side APK before any merge, signed publication only on separate instruction.
6. No new cost, web release changes, database/access/security or Android production signing changes.
