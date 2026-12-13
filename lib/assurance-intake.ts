import type { Database } from './storage';
import type { Document, JsonObject, Lot, QC } from './types';
import { gate } from './types';
import { addQC, ApiError, audit, createLot, date, decide, getLot, getPolicy, statement, str } from './server';
import { permit, scoped, type BusinessActor } from './assurance-access';

export type IntakeLot = Lot & { managed: number; evidence_pending: number; evidence_complete: number; reserved_grams: number; harvested_on: string | null; intake_note: string | null; checked_at?: string | null };
export type EvidenceRequest = { id: string; kind: string; reason: string; created_at: string; resolved_at: string | null; document_id: string | null };

const lotList = `SELECT l.*, m.harvested_on, m.intake_note, m.lot_id IS NOT NULL managed,
    (SELECT q.created_at FROM qc_checks q WHERE q.organization_id=l.organization_id AND q.lot_id=l.id ORDER BY q.rowid DESC LIMIT 1) checked_at,
    EXISTS(SELECT 1 FROM operation_archived_lots a WHERE a.lot_id=l.id) archived,
    (SELECT count(*) FROM assurance_evidence_requests e WHERE e.lot_id=l.id AND e.resolved_at IS NULL) evidence_pending,
    NOT EXISTS(SELECT 1 FROM assurance_evidence_requests e WHERE e.lot_id=l.id AND e.resolved_at IS NULL)
      AND EXISTS(SELECT 1 FROM documents d WHERE d.lot_id=l.id AND d.verified=1)
      AND NOT EXISTS(SELECT 1 FROM documents d WHERE d.lot_id=l.id AND d.verified<>1)
      AND NOT EXISTS(SELECT 1 FROM json_each(COALESCE(p.required_document_types,'["SOURCE"]')) k
        WHERE NOT EXISTS(SELECT 1 FROM documents d WHERE d.lot_id=l.id AND d.document_type=k.value AND d.verified=1)) evidence_complete,
    COALESCE(s.reserved_grams,0) reserved_grams
    FROM lots l LEFT JOIN assurance_lots m ON m.lot_id=l.id LEFT JOIN assurance_reserved_stock s ON s.lot_id=l.id
    LEFT JOIN organization_settings p ON p.organization_id=l.organization_id WHERE l.organization_id=?`;

export async function listLots(db: Database, actor: BusinessActor) {
  return (await statement(db, `${lotList} ORDER BY l.created_at DESC,l.id`, actor.organization_id).all<IntakeLot>()).results;
}

const filtersByRelease: Record<string, string> = {
  OPEN: "NOT archived AND release_status<>'RELEASED'",
  PENDING: "NOT archived AND managed AND release_status<>'RELEASED' AND hold_reason='' AND qc_status<>'FAILED'",
  BLOCKED: "NOT archived AND managed AND hold_reason<>''",
  QC_FAILED: "NOT archived AND hold_reason='' AND qc_status='FAILED'",
  RELEASED: "NOT archived AND release_status='RELEASED'",
  EVIDENCE: 'NOT evidence_complete',
  ARCHIVED: 'archived',
};

export async function queryLots(db: Database, actor: BusinessActor, params: URLSearchParams) {
  const release = params.get('release') ?? '';
  if (release && !Object.hasOwn(filtersByRelease, release)) throw new ApiError(400, 'Bộ lọc trạng thái QC không hợp lệ.');
  const search = params.get('q')?.trim() ?? '';
  const origin = params.get('origin')?.trim() ?? '';
  if (search.length > 200 || origin.length > 200) throw new ApiError(400, 'Từ khóa tìm lô dài tối đa 200 ký tự.');
  const from = params.get('from');
  const to = params.get('to');
  if (from) date(from);
  if (to) date(to);
  if (from && to && from > to) throw new ApiError(400, 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
  const pageValue = params.get('page') ?? '1';
  const requestedPage = Number(pageValue);
  if (!/^\d+$/.test(pageValue) || !Number.isSafeInteger(requestedPage) || requestedPage < 1) throw new ApiError(400, 'Số trang không hợp lệ.');

  const conditions = ['1=1'];
  const values: string[] = [actor.organization_id];
  const escapeLike = (value: string) => `%${value.replace(/[\\%_]/g, '\\$&')}%`;
  if (search) {
    conditions.push("(code LIKE ? ESCAPE '\\' OR supplier LIKE ? ESCAPE '\\' OR origin LIKE ? ESCAPE '\\' OR tea_type LIKE ? ESCAPE '\\')");
    values.push(...Array<string>(4).fill(escapeLike(search)));
  }
  if (origin) { conditions.push("(origin LIKE ? ESCAPE '\\' OR supplier LIKE ? ESCAPE '\\')"); values.push(escapeLike(origin), escapeLike(origin)); }
  if (from) { conditions.push('received_at>=?'); values.push(from); }
  if (to) { conditions.push('received_at<=?'); values.push(to); }
  if (release) conditions.push(filtersByRelease[release]);
  const filtered = `WITH matching_lots AS (${lotList}) SELECT %FIELDS% FROM matching_lots WHERE ${conditions.join(' AND ')}`;
  const count = await statement(db, filtered.replace('%FIELDS%', 'count(*) total'), ...values).first<{ total: number }>();
  const total = count?.total ?? 0;
  const pageSize = 25;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
  const sort = params.get('sort') === 'code' ? 'code,id' : 'created_at DESC,id';
  const rows = await statement(db, `${filtered.replace('%FIELDS%', '*')} ORDER BY ${sort} LIMIT ? OFFSET ?`, ...values, pageSize, (page - 1) * pageSize).all<IntakeLot>();
  return { lots: rows.results, total, page, pageSize };
}

async function manage(db: Database, actor: BusinessActor, id: string) {
  return statement(db, `INSERT INTO assurance_lots(lot_id,organization_id,managed_by,prior_qc_id)
    VALUES (?,?,?,(SELECT id FROM qc_checks WHERE organization_id=? AND lot_id=? ORDER BY rowid DESC LIMIT 1))
    ON CONFLICT(lot_id) DO NOTHING`, id, actor.organization_id, actor.id, actor.organization_id, id).run();
}

export async function receiveLot(db: Database, actor: BusinessActor, data: JsonObject) {
  permit(actor, 'OPERATOR');
  const harvested = data.harvested_on === undefined || data.harvested_on === null || data.harvested_on === '' ? null : date(data.harvested_on);
  if (harvested && harvested > date(data.received_at)) throw new ApiError(400, 'Ngày thu hoạch phải trước hoặc bằng ngày tiếp nhận.');
  const note = data.intake_note === undefined || data.intake_note === null || typeof data.intake_note === 'string' && !data.intake_note.trim() ? null : str(data.intake_note, 'Ghi chú tiếp nhận', 2000);
  const lot = await createLot(db, actor, data);
  await manage(db, actor, lot.id);
  if (harvested || note) await db.batch([
    statement(db, 'UPDATE assurance_lots SET harvested_on=?,intake_note=? WHERE organization_id=? AND lot_id=?', harvested, note, actor.organization_id, lot.id),
    audit(db, actor, 'lot', lot.id, 'LOT_INTAKE_DETAILS', null, { harvested_on: harvested, intake_note: note }),
  ]);
  return lot;
}

export async function lotDetail(db: Database, actor: BusinessActor, id: string) {
  const lot = await scoped<IntakeLot>(db, actor, `SELECT l.*,m.harvested_on,m.intake_note,m.lot_id IS NOT NULL managed,COALESCE(s.reserved_grams,0) reserved_grams,
    EXISTS(SELECT 1 FROM operation_archived_lots a WHERE a.lot_id=l.id) archived
    FROM lots l LEFT JOIN assurance_lots m ON m.lot_id=l.id LEFT JOIN assurance_reserved_stock s ON s.lot_id=l.id WHERE l.organization_id=? AND l.id=?`, id);
  const [documents, checks, decisions, requests, policy, configured, history, latestHold, managed] = await Promise.all([
    statement(db, 'SELECT id,lot_id,name,document_type,mime,size,verified,uploaded_by,verified_by,created_at FROM documents WHERE organization_id=? AND lot_id=? ORDER BY rowid DESC', actor.organization_id, id).all<Document>(),
    statement(db, 'SELECT q.*,u.name actor FROM qc_checks q JOIN users u ON u.id=q.checked_by WHERE q.organization_id=? AND q.lot_id=? ORDER BY q.rowid DESC', actor.organization_id, id).all<QC & { actor: string }>(),
    statement(db, 'SELECT d.id,d.decision,d.reason,d.created_at,u.name actor FROM release_decisions d JOIN users u ON u.id=d.decided_by WHERE d.organization_id=? AND d.lot_id=? ORDER BY d.rowid DESC', actor.organization_id, id).all<{ id: string; decision: string; reason: string; created_at: string; actor: string }>(),
    statement(db, 'SELECT id,kind,reason,created_at,resolved_at,document_id FROM assurance_evidence_requests WHERE organization_id=? AND lot_id=? ORDER BY rowid DESC', actor.organization_id, id).all<EvidenceRequest>(),
    getPolicy(db, actor.organization_id),
    statement(db, 'SELECT 1 FROM organization_settings WHERE organization_id=?', actor.organization_id).first(),
    statement(db, "SELECT a.id,a.action,a.created_at,u.name actor FROM audit_logs a JOIN users u ON u.id=a.actor_id WHERE a.organization_id=? AND a.entity_type='lot' AND a.entity_id=? ORDER BY a.rowid DESC LIMIT 50", actor.organization_id, id).all<{ id: string; action: string; created_at: string; actor: string }>(),
    statement(db, 'SELECT h.qc_id FROM assurance_hold_checks h JOIN release_decisions d ON d.id=h.decision_id WHERE d.organization_id=? AND h.lot_id=? ORDER BY d.rowid DESC LIMIT 1', actor.organization_id, id).first<{ qc_id: string | null }>(),
    statement(db, 'SELECT prior_qc_id FROM assurance_lots WHERE organization_id=? AND lot_id=?', actor.organization_id, id).first<{ prior_qc_id: string | null }>(),
  ]);
  const readiness = gate(lot, documents.results, policy);
  if (!documents.results.some(document => document.verified === 1)) {
    readiness[1].ok = false;
    readiness[1].reason = 'Chưa có chứng từ nguồn gốc đã xác minh.';
  }
  const latest = checks.results[0];
  const fresh = !!latest && latest.id !== latestHold?.qc_id && latest.id !== managed?.prior_qc_id && latest.policy_version === policy.version;
  if (!fresh && readiness[2].ok) {
    readiness[2].ok = false;
    readiness[2].reason = 'Ghi lần kiểm tra mới theo chính sách hiện hành.';
  }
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
  if (data.expected_check_id !== undefined && data.expected_check_id !== (lot.checks[0]?.id ?? null) ||
      data.expected_decision_id !== undefined && data.expected_decision_id !== (lot.decisions[0]?.id ?? null)) {
    throw new ApiError(409, 'Hồ sơ kiểm tra hoặc quyết định QC đã thay đổi. Tải lại để tiếp tục.');
  }
  if (data.decision === 'RELEASED' && (!lot.lot.managed || !lot.configured || lot.requests.some(request => !request.resolved_at))) {
    throw new ApiError(409, 'Hoàn tất hồ sơ bắt buộc và kiểm tra QC theo chính sách đã lưu trước khi RELEASE.');
  }
  if (data.decision === 'RELEASED') {
    const reasons = lot.readiness.filter(item => !item.ok).map(item => item.reason);
    if (reasons.length) throw new ApiError(409, reasons.join(' '));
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
