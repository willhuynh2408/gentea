# GIỮ LÔ 2.0 rollout and verification

The Business workspace is at `/business`. Public Tea Passport lookup is at `/passport`. Both use the existing Next.js application and libSQL database. Older operations, provider integrations, and share recipients can continue using their existing URLs.

## Migration

1. Back up the source SQLite/libSQL data and the private document store. Rehearse with a separate development target.
2. Apply `npm.cmd run db:migrate` against the intended target. Migration files `0006` through `0010` add assurance tables and guards. The existing six migrations retain their hashes. The copy tool accepts the exact canonical 1.0 schema or the complete current schema and verifies row counts, content hashes, triggers and foreign keys.
3. Create or assign separate QC and operator users through `/users`. Save the organization’s approved QC policy at `/settings`. Grant the designated Brand and allocation approver capabilities at `/business/access`. Grants are organization-scoped and audited.
4. Review live tenants, existing bearer links, inventory balances, owner policy and browser/device acceptance before routing traffic to 2.0.

For application rollback, retain the new tables and database guards. Keep managed lots out of legacy consumption and continue to honor outstanding reservations and existing issues. Reconcile those records and explicitly review published Passports before withdrawing access to Business. Historical records and approvals should stay in the ledger. Restoring a database backup is a separate recovery action.

## Implemented policy

- Existing lot, document and QC records are shared. A legacy lot enters the new workflow through review and requires a fresh QC check. Managed lots require a saved organization policy and an explicit QC role to release. Open evidence requests block release. HOLD keeps the reason and requires a new QC check before subsequent release.
- Orders support explicitly entered criteria for tea type, region, maximum moisture percent, passing sensory and passing contaminant checks. Spec versions are retained. Evaluation evidence and current eligibility are distinct.
- The exact requested input amount must be reserved. A different authorized user approves; an operator confirms issue. Approval reserves and issue deducts within a write transaction. Cancellation releases unissued reservations. The conservative MVP supports one active allocation and one finished lot per order.
- The system stores quantities in integer grams and accepts kilograms to three decimal places. Business dates use the Vietnam calendar and audit timestamps use UTC. For differences between issued and actual quantities, a separate approver verifies documented returned amounts and extra issue. Waste, losses and alternative variance policies require owner confirmation before rollout.
- Confirmed actual inputs supply both genealogy directions. Later HOLD produces an impact review. A confirmed correction or HOLD on a contributing input withdraws the current public snapshot. Publication after a withdrawal requires review of the exact new version.
- A Passport projects an approved title, finished-lot reference, selected regions and journey events, and approved story, culture and imagery. Text and image consent references stay private. PNG assets are stored in the existing private Blob store after removing ancillary metadata. Only the selected image of the current published version is served publicly, with approved alt text, caption and credit. HTML, JSON, image and QR responses are generated on request. Existing revocable 1.0 bearer links retain their separate contract.

## Acceptance limits

- Business assumes an internal single-organization pilot. Brand and allocation capabilities are explicitly delegated to internal accounts. External brand identity, cross-organization access and direct farmer evidence exchange need owner confirmation.
- The public layouts use a typographic treatment until approved photography is supplied. The Passport editor accepts consented PNG images up to 2 MB and 3200 × 3200 pixels. The historical upload restrictions for lot evidence still apply to that separate workflow.
- Browser tooling could not capture or exercise desktop/tablet/mobile viewports, keyboard interactions, zoom/reflow or a physical-device QR scan. Those checks and production provider validation remain required before release.
- On 2026-12-11, `npm.cmd test` passed 171 tests, `npm.cmd run typecheck` and `npm.cmd run build` passed, and `npm.cmd run lint` exited 0 with the existing custom-font warning. `node tests/next-runtime.integration.mjs` passed 35 compatibility and public lookup checks on a loopback production build. The persisted workflow, including denied media requests and stripping PNG metadata, is covered by `tests/assurance.test.mjs`.
