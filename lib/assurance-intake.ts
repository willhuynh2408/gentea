import type { Database } from './storage';
import type { Document, JsonObject, Lot, QC } from './types';
import { gate } from './types';
import { addQC, ApiError, audit, createLot, decide, getLot, getPolicy, statement, str } from './server';
import { permit, scoped, type BusinessActor } from './assurance-access';

export type IntakeLot = Lot & { managed: number; evidence_pending: number; evidence_complete: number; reserved_grams: number };
export type EvidenceRequest = { id: string; kind: string; reason: string; created_at: string; resolved_at: string | null; document_id: string | null };

export async function listLots(db: Database, actor: BusinessActor) {
  return (await statement(db, `SELECT l.*,m.lot_id IS NOT NULL managed,
    EXISTS(SELECT 1 FROM operation_archived_lots a WHERE a.lot_id=l.id) archived,
    (SELECT count(*) FROM assurance_evidence_requests e WHERE e.lot_id=l.id AND e.resolved_at IS NULL) evidence_pending,
    NOT EXISTS(SELECT 1 FROM assurance_evidence_requests e WHERE e.lot_id=l.id AND e.resolved_at IS NULL)
      AND EXISTS(SELECT 1 FROM documents d WHERE d.lot_id=l.id AND d.verified=1)
      AND NOT EXISTS(SELECT 1 FROM documents d WHERE d.lot_id=l.id AND d.verified<>1)
      AND NOT EXISTS(SELECT 1 FROM json_each(COALESCE(p.required_document_types,'["SOURCE"]')) k
        WHERE NOT EXISTS(SELECT 1 FROM documents d WHERE d.lot_id=l.id AND d.document_type=k.value AND d.verified=1)) evidence_complete,
    COALESCE(s.reserved_grams,0) reserved_grams
    FROM lots l LEFT JOIN assurance_lots m ON m.lot_id=l.id LEFT JOIN assurance_reserved_stock s ON s.lot_id=l.id
    LEFT JOIN organization_settings p ON p.organization_id=l.organization_id WHERE l.organization_id=? ORDER BY l.created_at DESC,l.id`, actor.organization_id).all<IntakeLot>()).results;
}

async function manage(db: Database, actor: BusinessActor, id: string) {
  return statement(db, `INSERT INTO assurance_lots(lot_id,organization_id,managed_by,prior_qc_id)
    VALUES (?,?,?,(SELECT id FROM qc_checks WHERE organization_id=? AND lot_id=? ORDER BY rowid DESC LIMIT 1))
    ON CONFLICT(lot_id) DO NOTHING`, id, actor.organization_id, actor.id, actor.organization_id, id).run();
}

export async function receiveLot(db: Database, actor: BusinessActor, data: JsonObject) {
  permit(actor, 'OPERATOR');
  const lot = await createLot(db, actor, data);
  await manage(db, actor, lot.id);
  return lot;
}

export async function lotDetail(db: Database, actor: BusinessActor, id: string) {
  const lot = await scoped<IntakeLot>(db, actor, `SELECT l.*,m.lot_id IS NOT NULL managed,COALESCE(s.reserved_grams,0) reserved_grams,
    EXISTS(SELECT 1 FROM operation_archived_lots a WHERE a.lot_id=l.id) archived
    FROM lots l LEFT JOIN assurance_lots m ON m.lot_id=l.id LEFT JOIN assurance_reserved_stock s ON s.lot_id=l.id WHERE l.organization_id=? AND l.id=?`, id);
  const [documents, checks, decisions, requests, policy, configured, history] = await Promise.all([
    statement(db, 'SELECT id,lot_id,name,document_type,mime,size,verified,uploaded_by,verified_by,created_at FROM documents WHERE organization_id=? AND lot_id=? ORDER BY rowid DESC', actor.organization_id, id).all<Document>(),
    statement(db, 'SELECT q.*,u.name actor FROM qc_checks q JOIN users u ON u.id=q.checked_by WHERE q.organization_id=? AND q.lot_id=? ORDER BY q.rowid DESC', actor.organization_id, id).all<QC & { actor: string }>(),
    statement(db, 'SELECT d.id,d.decision,d.reason,d.created_at,u.name actor FROM release_decisions d JOIN users u ON u.id=d.decided_by WHERE d.organization_id=? AND d.lot_id=? ORDER BY d.rowid DESC', actor.organization_id, id).all<{ id: string; decision: string; reason: string; created_at: string; actor: string }>(),
    statement(db, 'SELECT id,kind,reason,created_at,resolved_at,document_id FROM assurance_evidence_requests WHERE organization_id=? AND lot_id=? ORDER BY rowid DESC', actor.organization_id, id).all<EvidenceRequest>(),
    getPolicy(db, actor.organization_id),
    statement(db, 'SELECT 1 FROM organization_settings WHERE organization_id=?', actor.organization_id).first(),
    statement(db, "SELECT a.id,a.action,a.created_at,u.name actor FROM audit_logs a JOIN users u ON u.id=a.actor_id WHERE a.organization_id=? AND a.entity_type='lot' AND a.entity_id=? ORDER BY a.rowid DESC LIMIT 50", actor.organization_id, id).all<{ id: string; action: string; created_at: string; actor: string }>(),
  ]);
  const readiness = gate(lot, documents.results, policy);
  const pending = requests.results.filter(request => request.resolved_at === null).length;
  return { lot: { ...lot, evidence_pending: pending, evidence_complete: Number(!pending && readiness[1].ok) },
    documents: documents.results, checks: checks.results, decisions: decisions.results, requests: requests.results, policy, configured: !!configured, history: history.results, readiness };
}

export async function recordQC(db: Database, actor: BusinessActor, id: string, data: JsonObject) {
  permit(actor, 'QC');
  const lot = await getLot(db, actor, id);
  if (!await statement(db, 'SELECT 1 FROM organization_settings WHERE organization_id=?', actor.organization_id).first()) {
    throw new ApiError(409, 'Hãy lưu bộ tiêu chí QC của tổ chức trước khi ghi nhận kiểm tra.');
  }
  await manage(db, actor, lot.id);
  return addQC(db, actor, id, data);
}

export async function decideQC(db: Database, actor: BusinessActor, id: string, data: JsonObject) {
  permit(actor, 'QC');
  const lot = await lotDetail(db, actor, id);
  if (data.decision === 'RELEASED' && (!lot.lot.managed || !lot.configured || lot.requests.some(request => !request.resolved_at))) {
    throw new ApiError(409, 'Hoàn tất hồ sơ bắt buộc và kiểm tra QC theo chính sách đã lưu trước khi RELEASE.');
  }
  await manage(db, actor, id);
  return decide(db, actor, id, data);
}

export async function requestEvidence(db: Database, actor: BusinessActor, id: string, data: JsonObject) {
  permit(actor, 'QC');
  const lot = await getLot(db, actor, id);
  const kind = str(data.kind, 'Loại hồ sơ', 40);
  if (!/^[A-Z][A-Z0-9_]*$/.test(kind)) throw new ApiError(400, 'Loại hồ sơ không hợp lệ.');
  const reason = str(data.reason, 'Nội dung bổ sung', 2000);
  const requestId = crypto.randomUUID();
  await manage(db, actor, id);
  await db.batch([
    statement(db, 'INSERT INTO assurance_evidence_requests(id,organization_id,lot_id,kind,reason,created_by) VALUES (?,?,?,?,?,?)', requestId, actor.organization_id, id, kind, reason, actor.id),
    statement(db, "UPDATE lots SET release_status=CASE WHEN hold_reason<>'' OR qc_status='FAILED' THEN 'BLOCKED' ELSE 'NOT_READY' END,updated_at=? WHERE organization_id=? AND id=?", new Date().toISOString(), actor.organization_id, id),
    audit(db, actor, 'lot', id, 'EVIDENCE_REQUESTED', { release_status: lot.release_status }, { request_id: requestId, kind, reason }),
  ]);
  return { id: requestId };
}

export async function resolveEvidence(db: Database, actor: BusinessActor, id: string, documentId: string) {
  permit(actor, 'QC');
  const request = await scoped<EvidenceRequest & { lot_id: string }>(db, actor, 'SELECT * FROM assurance_evidence_requests WHERE organization_id=? AND id=?', id);
  if (request.document_id === documentId) return { ok: true };
  if (request.resolved_at) throw new ApiError(409, 'Yêu cầu hồ sơ đã được xử lý.');
  const document = await scoped<Document>(db, actor, 'SELECT * FROM documents WHERE organization_id=? AND id=?', documentId);
  if (document.lot_id !== request.lot_id || document.document_type !== request.kind || !document.verified || document.created_at < request.created_at) {
    throw new ApiError(409, 'Chọn hồ sơ bổ sung đã xác minh, đúng lô và đúng loại tài liệu.');
  }
  await db.batch([
    statement(db, 'UPDATE assurance_evidence_requests SET document_id=?,resolved_by=?,resolved_at=? WHERE organization_id=? AND id=?', documentId, actor.id, new Date().toISOString(), actor.organization_id, id),
    audit(db, actor, 'lot', request.lot_id, 'EVIDENCE_RESOLVED', null, { request_id: id, document_id: documentId }),
  ]);
  return { ok: true };
}
