# Flow update review

Reviewed 2026-11-06 against `flow.md`, the approved single-lot design, and the implementation plan. Scope: supplied diff/new files plus relevant surrounding API, state, trigger, and CSS code. No application code was changed and no existing test suite was rerun.

## Findings

No unresolved findings.

- **Resolved P2 — Common badge sizing/cascade.** The initial common rule used a 28px minimum and its 2px vertical padding lost to picker/trace selectors. The parent changed `app/flow.css:2` to `min-height:32px` and `padding:2px 0!important`. A direct reread confirmed both fixes. Background/border removal, increased font sizes, and the intended minimum/padding now win across the inspected contexts.

## Reviewed behavior

- Dashboard KPI icons are removed; the five workflow steps are static; the full-width action and exact confirmation/cancel/confirm wording are present.
- The modal selects exactly one eligible lot, excludes archived/PENDING lots, checks current UI permission, disables selection while busy, guards duplicate submission with a ref, and opens QC for the server-returned lot. Existing dialog cancellation hooks respect the starting guard.
- Pagination defaults to 10, offers 10/20/50/100, resets on filter/sort/page-size changes, clamps the displayed page after data shrinks, and shows filtered and visible totals.
- The shared tea palette handles case, decomposed accents, Vietnamese d-with-stroke, and whitespace; all four specified color pairs are exact. Known lot-icon contexts use the shared component.
- The endpoint retains session and origin checks and requires Admin/QC. The event INSERT rechecks active authoritative roles and organization membership in the database, including multiple roles and legacy-role fallback. Archived, missing/foreign, and already-PENDING lots are rejected.
- One atomic event INSERT creates the audit and transitions QC to PENDING. It revokes current use approval, preserves explicit holds, and does not alter stock, historical QC/decisions, or prior blend inputs. Existing QC/release/input guards require new QC and approval before subsequent blending. Event history is immutable. No concrete new functional, security, data-isolation, or transaction blocker found.

## Final display-label follow-up

Scoped review confirmed `lib/action-label.ts` maps only `START_CONTROL` to `Bắt đầu kiểm soát`, returning every other action unchanged. Dashboard, shared history rendering (including lot history), report activities, and CSV activity cells call the helper for presentation. The CSV still applies its existing cell escaping after label conversion. This helper does not mutate audit records or alter API/database action codes. No semantic issue found; no new tests were run by this reviewer for this display-only follow-up.

## Verification limits

The parent reported 71 passing unit tests, strict TypeScript/build success, lint with no errors, and subsequent local HTTP success for 24 new API checks, 373 legacy checks, and 25 routes. This review inspected the tests but did not independently rerun them. Component tests are SSR/handler simulations, not browser rendering or real browser interaction. Browser layout, actual modal interaction, local migration application, HTTP verification, and hosted publication must be reported from their own evidence; this document does not independently certify them.
