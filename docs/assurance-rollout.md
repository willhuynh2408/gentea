# GIỮ LÔ 2.0 rollout and verification

The Business workspace is at `/business`. Public Tea Passport lookup is at `/passport`. Both use the existing Next.js application and libSQL database. Older operations, provider integrations, and share recipients can continue using their existing URLs.

## Migration

1. Back up the source SQLite/libSQL data and the private document store. Rehearse with a separate development target.
2. Apply `npm.cmd run db:migrate` against a separate staging target. Migrations `0006`–`0010` add the assurance tables and guards. `0011_assurance_operating_fields.sql` adds nullable harvest and intake notes, delivery dates and order notes, and production loss and other output columns. Existing rows remain valid. The copy tool accepts the exact canonical 1.0 schema or the full current schema. If a source copy already contains assurance tables through `0010`, migrate that disposable copy before using the copy tool. It verifies row counts, hashes, triggers and foreign keys.
3. Follow the [organization provisioning guide](organization-provisioning.md) for a new tenant. Use `/users` to add QC and operator accounts and `/settings` to save the organization’s approved QC policy. Grant Brand and allocation approval capabilities in `/business/settings`. Grants are organization-scoped and audited.
4. Set `GIU_PUBLIC_ORIGIN` to the approved HTTPS website origin, with no path, for stable public QR and share links. Review tenant accounts, existing bearer links, stock balances and approved policies before the browser and device acceptance checks.

For application rollback, retain the new tables and database guards. Keep managed lots out of legacy consumption and continue to honor outstanding reservations and existing issues. Reconcile those records and explicitly review published Passports before withdrawing access to Business. Historical records and approvals should stay in the ledger. Restoring a database backup is a separate recovery action.

## Implemented policy

- Existing lot, document and QC records are shared. A legacy lot enters the new workflow through review and requires a fresh QC check. Managed lots require a saved organization policy and an explicit QC role to release. Open evidence requests block release. HOLD keeps the reason and requires a new QC check before subsequent release.
- Orders support explicitly entered criteria for tea type, region, maximum moisture percent, passing sensory and passing contaminant checks. Spec versions are retained. Evaluation evidence and current eligibility are distinct.
- The exact requested input amount must be reserved. A different authorized user approves; an operator confirms issue. Approval reserves and issue deducts within a write transaction. Cancellation releases unissued reservations. The conservative MVP supports one active allocation and one finished lot per order.
- The system stores quantities in integer grams and accepts kilograms to three decimal places. Business dates use the Vietnam calendar and audit timestamps use UTC. First confirmation rechecks the order version and the current QC and evidence for issued lots. A separate approver verifies changed actual usage, documented returns and extra issue. Where loss and other output are recorded, used input must equal finished quantity plus loss and other output. Legacy versions can still be read without those fields.
- Confirmed actual inputs supply both genealogy directions. Later HOLD produces an impact review. A confirmed correction or HOLD on a contributing input withdraws the current public snapshot. Publication after a withdrawal requires review of the exact new version.
- A Passport projects an approved title, finished-lot reference, selected regions and journey events, and approved story, culture and imagery. Text and image consent references stay private. PNG assets are stored in the existing private Blob store after removing ancillary metadata. Only the selected image of the current published version is served publicly, with approved alt text, caption and credit. HTML, JSON, image and QR responses are generated on request. Existing revocable 1.0 bearer links retain their separate contract.

## Acceptance limits

- Business assumes an internal single-organization pilot. Brand and allocation capabilities are explicitly delegated to internal accounts. External brand identity, cross-organization access and direct farmer evidence exchange need owner confirmation.
- The public layouts use a typographic treatment until approved photography is supplied. The Passport editor accepts consented PNG images up to 2 MB and 3200 × 3200 pixels. The historical upload restrictions for lot evidence still apply to that separate workflow.
- If an issued lot’s QC or evidence changes, the original issue cannot be reused as production approval. The service blocks confirmation. Reopening an already issued allocation under a new order specification requires an operator workflow and policy decision.
- Organization-wide QC requirements, five structured order criteria and deterministic stock selection are available. Separate per-tea measurement and evidence requirements, shelf-life-based selection, external participant permissions and more granular approval policies still need operating rules.

## Staging checklist

- Use dedicated Turso and private Blob resources, a database backup, and QA accounts created for those resources. Use `GIU_ENVIRONMENT=production` for a production-mode smoke with approved synthetic staging records and keep demo sessions disabled on the live site.
- Run `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run typecheck` and `npm.cmd run build`. Run the no-storage Next.js smoke against a separate loopback build using `node tests/next-runtime.integration.mjs`. Run the authenticated hosted checks with isolated credentials and storage as documented in the provisioning guide.
- Verify Business login and all five stages. Scan a published QR on a phone, revoke the same Passport, and verify that the page, JSON and media stop serving its snapshot. Check the work views at 360, 390, 768, 1024 and 1440 pixels with keyboard controls and 200% zoom.
- Retain the previous deployment for app rollback and keep all migrations applied. Protect reserved and issued stock before switching operating workflows or restoring data. Production migration and deployment require owner authorization.

## Local verification on 13 December 2026

| Check | Result |
|---|---|
| `npm.cmd test` | 181 passed. The assurance scenario uses isolated SQLite/libSQL and synthetic data. It covers a 700 kg reservation, GL-001 and GL-003, a held and an unknown lot, a 650 kg finished lot TP-0387 with 50 kg loss, approval, publication, QR response and revocation. Separate tests cover a 20 kg shortage, competing approvals, stale QC and specs, and production corrections. |
| `npm.cmd run typecheck` | Exited 0. |
| `npm.cmd run lint` | Exited 0 with the existing custom-font warning in `app/layout.tsx`. |
| `npm.cmd run build` | Exited 0 with live storage disabled. |
| `node tests/next-runtime.integration.mjs` | 40 checks passed against the loopback production build. It verified the safe 503 response from `/api/business` when storage is deliberately disabled. The SQLite route suite verified authenticated access with migrated storage. |
| `git diff --check` | Exited 0. Git reported line-ending notices. |
| Chrome loopback | Home, login, Passport lookup and the Business overview fit at 360, 390, 768, 1024 and 1440 px. A real route-handler fixture backed the signed-in Business overview with isolated SQLite. At 390 px the drawer opened with Enter and returned focus after Escape. |

The hosted suites were pending after this local verification. The prior deployment can continue serving legacy URLs during staging.

## Turso migration on 14 December 2026

The owner approved applying `0011_assurance_operating_fields.sql` to the configured Business database. A consistent SQL snapshot was encrypted locally after a successful in-memory restore check. The migration ledger now matches all 12 repository files. Database integrity and foreign key checks passed. Record counts for the existing organization remained the same, including its user, legacy lot, QC result, and document. The Business overview and paginated lot-list services both read successfully from the migrated database. Hosted browser verification remains pending.
