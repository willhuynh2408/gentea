# Full specification completion ledger

Authority: original design.md + features.md; user explicitly requests all remaining items, including future features, without stopping at MVP.

## Work packages and contracts

- [x] A. Lifecycle and production: archive/restore logical deletion, immutable blend revisions with compensating stock, production stages, finished lots. Implemented and integrated, DB/HTTP regression passed.
- [x] B. Management UI: supplier CRUD/portal links, reports/analytics/export, configurable QC/documents, user editing/locking/multiple roles, notifications. Implemented with backend contracts below; dynamic QC fields and typed uploads wired into core screens.
- [x] C. Public experience and offline: distinct About/Solution, labelled product previews, QR/public trace page, supplier intake portal, scoped IndexedDB queue and cold offline editor. Durable tests cover replay/conflicts/cache privacy and SSR.
- [x] D. Root backend: schema/settings/users/suppliers/notifications, portal intake, trace shares/QR, generic ERP import/export/outbox delivery, integration UI, shared routing/types. Migrations 0000–0004 applied locally; source and production Worker verified.
- [x] E1. Automated tester: 61 unit/DB/offline/SSR cases, 526 business/auth/management/completion/denial HTTP checks, 25 SSR routes and unauthenticated API check. Strict typecheck/build pass; lint 0 errors and one root-layout font warning. Final checklist, report and source archive prepared.
- [ ] E2. Browser visual/mobile/accessibility acceptance: browser access host unavailable; preserve as unverified, not a passed automated test.
- [ ] E3. Customer ERP endpoint delivery: user confirmed no test endpoint is available. Adapter tests are complete; actual customer-system validation is deferred until an endpoint exists.
- [x] E4. Hosted publication: authorized on 06/11/2026, deployed successfully with owner-private audience preserved. First deployment `appgdep_6aed39288e788191a16f536b0c1891f5`; 19 hosted HTTP checks passed for HTTPS/session/D1/R2/gate/blend/stock/trace evidence. See `DEPLOYMENT.md`.

## HTTP contracts (all authenticated endpoints org-scoped)

GET `/api/management` => `{suppliers,settings:{moisture_max,required_document_types,criteria},users:[{id,name,email,role,roles,active}],notifications:[{id,title,body,entity_id,href,read,created_at}],metrics:{...}}`. Root supplies UI derivations from app state if metrics omitted.

POST `/api/suppliers`, PATCH `/api/suppliers/:id`: `{name,region,contact_information,active}`.
POST `/api/suppliers/:id/portal`: `{}` => `{url,expires_at}`; rotate/revoke portal links via DELETE same URL.
PATCH `/api/settings`: `{name,moisture_max,required_document_types:string[],criteria:[{id,label,kind:'boolean'|'number',max?:number,required:boolean}]}` (Admin only; settings changes revoke all existing releases).
PATCH `/api/users/:id`: `{name,roles:Role[],active:boolean}` Admin only; protect last active Admin and self lock.
POST `/api/notifications/:id/read`; POST `/api/notifications/read-all`.
GET `/api/reports?from=YYYY-MM-DD&to=YYYY-MM-DD` => `{summary:{lots,released,pending,blocked,available_grams,blends,input_grams,qc_pass_rate,documents_complete_rate,traceability_rate,blocked_attempts,active_users},quality_trend:[{date,passed,failed,average_moisture}],suppliers:[{name,lots,failed,available_grams}],activities:[...]}`; exports CSV in UI using this data.

Agent A exports `handleOperations(db,u,r,parts):Promise<Response|null>`, imports base server helpers. GET `/operations` => `{archived_lots,revisions,stages,finished}`. POST `/lots/:id/archive|restore`; POST `/blends/:id/adjust` `{reason,name?,inputs:[{lot_id,weight}],expected_revision:number}`; POST `/blends/:id/stages` `{stage,note}`; POST `/blends/:id/finished` `{code,name,weight,notes}`. GET stages follows ordered receipt/blend/drying/packing stages; finished production consumes remaining batch output transactionally. UI Production exported as `Production`.

Public GET `/api/public-trace/:token` => `{code,name,produced_on,weight_grams,inputs:[{code,tea_type,origin,supplier,grams}],stages,finished,is_demo}` only explicitly shared data, no QC files/user PII. POST authenticated `/api/trace-shares` `{entity_type:'lot'|'batch'|'finished',entity_id}` => `{id,url,qr_url}`. DELETE `/api/trace-shares/:id` revokes.

Public GET `/api/portal/:token` => `{supplier:{name,region},requests:[{id,code,tea_type,origin,received_at,weight,status}]}`. POST same `{code,tea_type,origin,received_at,weight,note}` creates intake pending review; Admin/Operator POST `/api/intakes/:id/accept|reject` `{reason}`. No credentials or access to other suppliers exposed.

Offline queue stores only unsent lot drafts in IndexedDB, explicitly labelled local/not synced. Replays through authenticated `/api/lots` with unique code; conflicts stay visible and require resolution; never queue approvals, QC or blend creation offline.

ERP integration = authenticated org API key or session CSV/JSON import/export plus explicit configured HTTPS outbound webhook and durable delivery outbox. No fabricated external connection; actual external endpoint verification requires customer endpoint/credentials.

## Safety/data rulings

Preserve immutable historical QC/release/blend inputs. Deletion means archive with audit, not physical erasure. Blend adjustment is append-only revision with inventory compensation in one atomic DB batch, optimistic revision guard, and gate checks for every newly consumed lot. Finished production is actual recorded data only. Outbound external network delivery is an explicit user action to a configured endpoint; do not send any during development.

Prior automatic approval review blocked source transmission. On 06/11/2026 the user explicitly authorized sending this source to Sites and publishing. That new authorization supersedes the earlier missing-permission condition; preserve the existing audience and normal native tool access checks.

## Resume and closeout record — 06/11/2026

Resumed the existing workspace rather than recreating modules. Reviewed completed agents' code and original specs, finished archive/offline/document/policy/revision/sharing UI integration, and corrected the five concrete independent review findings. Added regression tests for report timezone/history cap and revised-input timestamps; each failed before its fix and passed after. Replaced dynamic `any` boundaries with typed rows and validated unknown payloads.

Final delivery evidence is in `TEST-REPORT.md`; full P0/P1/P2 and acceptance mapping is in `SPEC-CHECKLIST.md`; independent review closures are in `SPEC-AUDIT.md`. External verification limits remain explicit. No webhook delivery or source publication was performed.

Ruling: proposed pilot metrics use actual historical approval references and locally measured lookup-to-frame duration. They are not claims of physical quality, human task time, or proven pilot improvement.

## Continuation checkpoint — 06/11/2026

Re-read original requirements and this ledger; did not restart completed packages A–E1. Retried E2 discovery: browser host remains unavailable, and native Computer Use pipe now also returns OS error 2. Prepared `BROWSER-QA.md` with 22 concrete cases and desktop/tablet/mobile evidence requirements; cases remain explicitly unexecuted. Requested only the missing Sites authorization and customer ERP test endpoint, without assuming a reply or permission. No external payload/source transmission performed.

User then answered: source transmission and Sites publication authorized; no ERP test endpoint available. Continue E4 with the existing Site identity; retain E2 as blocked by unavailable tooling and E3 as deferred for missing external environment. The previous statements about no transmission describe the checkpoint before this authorization.

E4 completion: native Sites confirmed the first publication succeeded at `https://giu-lo-gentea-2026.fernymallard.chatgpt.site`. Real hosted smoke verification passed 19 requests, including a denied pre-evidence release, private document persistence, valid QC/release and multi-lot stock deduction. Follow-up source publication includes the reusable hosted smoke test and these verified closeout documents; frontend/backend application code and build output are unchanged.

## Follow-up flow.md — 06/11/2026

User requested the supplied flow.md adjustments and confirmed start control for one selected lot. Implementation and review are recorded in `FLOW-REPORT.md` and `FLOW-REVIEW.md`; the active task plan is `docs/superpowers/plans/2026-11-06-flow.md`. Current checkpoint: 71 tests,24 new/373 core HTTP checks,25SSR routes, strict typing/lint/build and local migration0005 complete. Publishing the updated source continues under the existing authorization, with audience preserved.

Flow publication confirmed: native deployment `appgdep_6aed55555fc48191ab3085d33381f65c` succeeded and 22 hosted checks passed. The follow-up publication includes the verified report and Vietnamese audit display labels; database machine codes and business behavior remain unchanged.
