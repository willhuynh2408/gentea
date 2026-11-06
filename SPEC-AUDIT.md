# GIỮ LÔ specification audit

Reviewed 2026-11-05 against the original UTF-8 `../features.md`, `../design.md`, and `COMPLETION-PLAN.md`. This is an independent source review of the local implementation, not a claim of browser visual verification or a replacement for `TEST-REPORT.md`. Existing test suites were inspected selectively and were not all rerun by this reviewer. Other agents were changing the application during review; findings below explicitly distinguish observations from subsequent fixes.

## Scope and interpretation

- The requested scope includes the P0, P1, and P2 lists in design §20, not merely the MVP acceptance criteria.
- The suggested Next/Supabase stack is a recommendation. Local Cloudflare D1/R2 implementation is an intentional accepted choice, not a finding.
- Deletion means audited archive/restore. Historical approval, QC, blend inputs, revisions, production stages, and finished records must remain available.
- ERP means the implemented generic API/import/export/signed webhook outbox. No particular customer ERP endpoint or credentials have been supplied; a real customer connection cannot be claimed tested.
- Physical quality verification, blockchain, legal certification, and a full ERP remain outside the written product scope.

## Findings identified and corrected

All five functional findings below have now been re-reviewed in the corrected source. Their original evidence and reproduction steps are retained for traceability; the closure log records final status. No new high-impact or blocking issue was found in this focused re-review.

### F1 — New custom QC criteria cannot be saved from Settings (high functional impact)

Evidence at review: `components/management.tsx:73` generated IDs using `criterion_` plus a 32-character UUID: 42 characters. `lib/management.ts:32` limits IDs to 40 characters. Every newly added UI criterion therefore fails server validation.

Reproduce: Admin → Cài đặt → Thêm tiêu chí → enter its label → Lưu cấu hình → confirm. The API rejects the generated ID, even though the user entered valid fields. Use a shorter prefix or shorter unique suffix. Root acknowledged and owns the fix.

### F2 — Configured QC policy is not usable from the original QC form (high functional impact)

Evidence at review: `components/quality.tsx:17-20` used a fixed 7% moisture threshold and submitted no `extra_results`. `lib/server.ts:addQC` requires each configured required criterion. Original lot QC history also displayed only the three default values and a fixed 7% explanation.

Reproduce: configure moisture max 6 and a required boolean criterion using the API (or Settings after F1). Open Quality Control: the old UI predicts a pass at 6.5%, cannot input the required criterion, and the API rejects saving. The UI agent was already assigned dynamic policy fields, accurate prediction, and recorded additional criterion display; verify its final implementation before closure.

### F3 — Production deep links open the wrong batch (medium functional impact)

Evidence at review: `components/production.tsx:32` initializes `batchId` to an empty string, and the following line falls back to the first batch. It does not read `?batch=`. `components/blending.tsx:BatchDetail` and `components/traceability.tsx:TraceDetail` generate `/production?batch=<id>` links.

Reproduce: create two batches, open the older batch, select its production link (or follow a finished lot's details link). Production displays the newest batch. Read and validate the query parameter when initializing selection. Root acknowledged and owns the fix.

### F4 — Report activities are incomplete and use a different date boundary (medium data correctness impact)

Evidence at review: `lib/management.ts:51` takes activity rows from `s.audit` and filters `created_at.slice(0,10)`. `lib/server.ts:getState` limits this source to the latest 300 organization events. Counts and QC trend queries in `lib/management.ts:46-47` use Bangkok dates (`+7 hours`). `components/management.tsx:102` exports this incomplete activity array to CSV.

Reproduce A: create more than 300 later audit events, then request a report for an earlier active day. Counts still include that day's activity while the activity list/CSV can be empty. Reproduce B: an event at `2026-11-04T18:00:00Z` belongs to November 5 in Bangkok; a November 5 report counts it but the original activity filter excludes it. Query audit records directly for the selected period using the same local-date boundary. Root acknowledged and owns the fix.

### F5 — Revised input evidence inherits the original batch timestamp (medium audit presentation impact)

Evidence at review: `lib/operations.ts:effectiveBlendData` selects `c.*, b.created_at` from current inputs, even when those inputs come from a later revision. `components/traceability.tsx:39` displays this timestamp alongside the current input weight and approval decision. The immutable revision record has the correct later timestamp, but the current evidence display does not distinguish the two.

Reproduce: create batch with lot A on day 1; approve lot B on day 2; add B via an adjustment. B's effective input has day 1 as `created_at`, so its displayed usage time predates its actual approval and revision. Either supply accurate revision/input provenance times or explicitly label the timestamp as original batch creation and show the revision time separately. Root has been notified.

## Requirement coverage map

“Present” means identifiable implemented behavior and code paths, not an assertion that every visual/device combination passed. The findings above override a present designation where applicable.

| Priority / requirement | Implementation evidence | Assessment |
|---|---|---|
| P0 Authentication | `lib/auth.ts`, `lib/server.ts`, `components/accounts.tsx`, API router | Present: organization registration, password login/change, hashed sessions, active-account checks, role checks, isolated demo sessions. |
| P0 Dashboard | `components/dashboard.tsx`, state API | Present: actual organization/demo data, four status KPIs, action queue, recent activity, status chart and entry actions. UI agent completing final state-derived calculations. |
| P0 Lot CRUD | `components/lots.tsx`, `lib/server.ts:createLot/editLot`, lifecycle operations | Present: create/read/edit, explicit audited archive/restore. Historical records are retained. |
| P0 Document upload/view | `uploadDocument`, `verifyDocument`, authenticated document download route | Present: PDF/PNG/JPEG type and signature checks, 5 MB file limit, tenant ownership, private storage/download, verification and release revocation. Configured document type selection is wired in lot UI. |
| P0 QC records | `addQC`, `qc_checks`, policy guards, QC and lot detail screens | Backend present: configurable moisture threshold/custom criteria, append-only records, actor/time/version, immediate release revocation. UI closure requires F2. |
| P0 Release Gate | `gate`, `decide`, database release/policy triggers, `components/quality.tsx` | Present: source, verified required documents, passed current-policy QC, no hold/archive, positive stock; confirmation and decision history; backend revalidation. |
| P0 Blend creation | `createBlend`, blend screens, `input_gate`/`policy_input_guard` | Present: multiple inputs, positive grams, ratios, source release references, role checks, total transaction rollback. |
| P0 Inventory integrity | integer grams; unique/check constraints; input consumption and revision triggers | Present: no overdraw, duplicate codes prevented per organization, atomic stock consumption and compensating adjustments, optimistic revision protection. |
| P0 Lot-to-batch traceability | effective/original inputs, revisions, trace graph/detail UI | Present: backward current inputs and forward historical links, approval evidence and source details. F5 affects timestamp meaning. |
| P0 Audit logging | audit table, mutation audit calls, immutable triggers, lot history endpoint | Present: important mutations recorded with actor/time, old/new data where applicable; paginated per-lot history; explicit 300-row recent organization history. F4 concerns report extraction, not deletion of history. |
| P1 Supplier management | `lib/management.ts`, Suppliers UI, supplier tables | Present: create/edit/archive/restore, region/contact, portal link management, reviewed intake to internal lot. |
| P1 Search and advanced filters | Lots and blend screens | Present: code/text, type, supplier, status, dates, sort and lot pagination. |
| P1 Export reports | `reports`, Reports UI, CSV/print functions | Present: date period, quantities/status, QC trends, supplier breakdown, completion rates, activity CSV. F4 must close. |
| P1 User management | `createUser`, `editUser`, management UI | Present: creation, edit name, multiple roles, activation/locking, invalidation of sessions, last-admin/self-lock protections, no real account creation inside demo. |
| P1 Notification center | derived notifications, per-user reads, center/sidebar count | Present: actionable lot conditions and supplier intake, mark one/all read, tenant/user-scoped reads. |
| P1 Responsive improvements | global/component CSS, mobile navigation focus/inert handling | Implemented in source. Actual desktop/mobile visual and interaction acceptance remains unverified by this audit. |
| P2 QR traceability | `lib/sharing.ts`, QR encoder, public trace and sharing UI | Present: local QR generation, strong bearer share links, revocation, explicit limited public fields, no QC files/account/contact data. Public view describes data as current at lookup time. |
| P2 Supplier portal | token-scoped portal handlers and public UI | Present: expiring/rotatable/revocable link, supplier-only intake history, declaration submission, authenticated acceptance/rejection, no automatic release. |
| P2 ERP integration | `lib/integrations.ts`, integration UI/schema/tests | Present: scoped hashed keys, dry-run and atomic import, JSON/CSV input UI, effective-state export, durable outbox, explicit delivery, signed payload, retry limits and idempotency header. External customer delivery is not verified. |
| P2 Advanced quality analytics | reports QC trend, average moisture, supplier failures and completeness | Present for the specified broad feature: persisted-data trends and comparisons. No unsupported predictive/AI claims. |
| P2 Offline entry | IndexedDB draft store, offline UI/editor, service worker | Present: unsent lot drafts only, scope checks before replay and mutation headers, local/pending/conflict labels, user-driven sync and conflict editing. Approvals/QC/blends remain online. |
| P2 Multi-stage production | production stages/finished tables, operations API/UI, graph | Present: ordered actual stages, immutable records, output mass balance, recorded finished entities and bidirectional lookup. F3 affects direct navigation. |
| Public Home/About/Solution/Demo/Login | marketing/public/accounts components and application routing | Present: distinct pages, product/process/problem content, preview graphics explicitly labeled illustrative, demo CTAs. |
| Multi-role authorization and tenant isolation | API session/role checks, org predicates, mutation and database guards | Present in reviewed paths. Final applied migrations include active-account and multiple-role checks; the old initial invariant source alone is not the final policy. No concrete cross-tenant bypass found in this review. |
| Design system / accessibility | Vietnamese labels, green/cream tokens, icon+text status badges, labeled fields, native dialogs, skeletons and focus styles | Implemented source provisions. Native dialog gives modal keyboard behavior. Contrast, clipping, mobile touch targets, and complete keyboard walkthrough need actual browser QA. |

## Acceptance criteria assessment

The functional acceptance criteria from features §16 and design §21 map to the rows above: create/manage a lot; upload/view files; record QC; explain and enforce release eligibility; block unreleased/overdrawn inputs; create multi-lot blends atomically; retain stock and relationship integrity; trace inputs; retain important history. None is intentionally deferred. The original F1–F5 defects have been corrected as described in the closure log.

The desktop/mobile usability criteria cannot be signed off solely from CSS or passing API tests. Browser verification was not performed by this reviewer, and no screenshot-derived result is claimed here.

## Proposed pilot success metrics

Features §14 calls these **proposed pilot KPIs**, and says targets should be established only after a baseline exists. They should not be confused with MVP acceptance blockers.

| Proposed KPI | Current evidence |
|---|---|
| Lots with complete documents | `documents_complete_rate` is returned/displayed. |
| Used lots checked before blending | Added during closure: `controlled_inputs_rate` measures unique lots used in the selected batches whose effective inputs all reference recorded RELEASED decisions. It is returned in the report, displayed, and exported; it is distinct from QC pass rate. |
| Valid blocked attempts | `BLOCKED_OPERATION` audit events and report count exist for caught API authorization/conflict failures; this is not a count of every disabled UI attempt. |
| Time to locate input lots | Added during closure: trace search measures elapsed local time from submit to the next animation frame and labels it explicitly as such. It does not claim to measure a person's end-to-end task time or network performance; a pilot baseline still requires real observations. |
| Batches with complete input relationships | `traceability_rate` returned/displayed; transactional creation maintains full input links. |
| Active users and lots processed | Activity actor counts and lot-period counts exist; these reflect recorded operations, not every passive viewer/login. |

No pilot target, measured usability improvement, deployment success, or real ERP integration result should be invented to fill these measurement gaps.

## Review limits and final closure

- This audit changed only this document, not application code.
- Runtime regression, migration/build verification, and final tests belong to the tester/root reports. Findings were communicated promptly so fixes can be included before the final run.
- Visual QA, published hosting, and actual customer endpoint delivery are separate evidence categories. A local build or mocked webhook test is not proof of those outcomes.
- Re-read corrected code and record verification evidence below before treating F1–F5 as closed.

### Closure log

Source re-review completed 2026-11-05. Full test reruns remain owned by the tester/root; the reviewer inspected the regression assertions and source, and did not rerun already passing suites.

| Finding | Final status and evidence |
|---|---|
| F1 | Closed in source: `components/management.tsx:73` now generates `qc_` plus 32 hexadecimal characters (35 total), within the unchanged 40-character API limit and valid lowercase identifier grammar. |
| F2 | Functional defect closed: `components/quality.tsx:14-17` uses `policy.moisture_max`, renders optional/required boolean and number criteria, predicts pass/fail from the active policy, and submits typed `extra_results`. Empty optional values are omitted. `components/lots.tsx` displays stored custom values and policy version. One leftover fixed-7% explanatory sentence was reported separately for wording cleanup; it does not control QC calculation. |
| F3 | Closed in source: `components/production.tsx:33` initializes selection from `useSearchParams().get('batch')`. Application provider remounting on pathname/query changes keeps navigation to a different batch consistent. Selection still resolves only from the user's scoped batch collection. |
| F4 | Closed in source: `lib/management.ts:52` queries audit entries directly with the requested inclusive Bangkok-date interval and no state-history cap. `tests/management.test.mjs` covers a November 5 local event at November 4 18:00 UTC plus 305 newer entries. Root reports the regression failed before and passed after the correction. |
| F5 | Closed in source: `lib/operations.ts:14` uses latest revision time for effective formula inputs, otherwise the original input timestamp. Original snapshots remain separate. `components/traceability.tsx:41` labels this timestamp “Bản ghi công thức”, avoiding a false claim that retained inputs were physically consumed again on each revision. `tests/operations.test.mjs` checks later-added input timestamps and preservation of the original batch timestamp; root reports RED then GREEN. |

The newly added controlled-input metric uses a valid unique-lot denominator and checks every effective input for each counted lot. The local lookup indicator is narrowly and honestly labeled. A corrupted Vietnamese label for `controlled_inputs_rate` and the leftover fixed-7% history explanation were reported to root for final text cleanup. These are low-impact text defects, not newly discovered authorization, stock, release, or workflow blockers.

Browser visual/mobile/keyboard verification and any external deployment/customer ERP verification remain outside this review's evidence. Their status must come from the corresponding final test/delivery report.

Root closeout 2026-11-06: the two minor wording issues noted above are corrected. QC history now refers to the policy version recorded at inspection, and the controlled-input metric label has valid Vietnamese text. Runtime verification and remaining external limits are recorded in `TEST-REPORT.md`.
