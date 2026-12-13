import type { Database } from './storage';
import type { JsonObject } from './types';
import { ApiError, audit, grams, statement, str } from './server';
import { permit, recordId, scoped, type BusinessActor } from './assurance-access';
import { allocationLineLimit, isReleased, matchBasis } from './assurance-matching';
import { latestMatch, matchLot, orderSpecs, type Spec } from './assurance-orders';

export type LotAmount = { lot_id: string; grams: number };
export type Allocation = { id: string; order_id: string; code: string; spec_version: number; status: 'PROPOSED' | 'APPROVED' | 'ISSUED' | 'CANCELLED'; created_by: string; created_at: string; acted_at: string | null; reason: string | null };
type Line = LotAmount & { code: string; match_id: string; available_grams: number; reserved_grams: number; release_status: string; qc_status: string; hold_reason: string };

export function parseAmounts(value: unknown): LotAmount[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > allocationLineLimit) throw new ApiError(400, `Chọn từ 1 đến ${allocationLineLimit} lô nguyên liệu.`);
  const seen = new Set<string>();
  return value.map(item => {
    const lot_id = recordId(item?.lot_id);
    if (seen.has(lot_id)) throw new ApiError(400, 'Mỗi lô chỉ xuất hiện một lần.');
    seen.add(lot_id);
    return { lot_id, grams: grams(item?.weight) };
  }).sort((a, b) => a.lot_id.localeCompare(b.lot_id));
}

export async function allocationLines(db: Database, id: string) {
  return (await statement(db, `SELECT a.lot_id,a.grams,a.match_id,l.code,l.available_grams,l.release_status,l.qc_status,l.hold_reason,COALESCE(s.reserved_grams,0) reserved_grams
    FROM assurance_allocation_lines a JOIN lots l ON l.id=a.lot_id LEFT JOIN assurance_reserved_stock s ON s.lot_id=l.id
    WHERE a.allocation_id=? ORDER BY a.lot_id`, id).all<Line>()).results;
}

const allocationQuery = `SELECT a.id,a.order_id,o.code,a.spec_version,a.status,a.created_by,a.created_at,a.acted_at,a.reason
  FROM assurance_allocations a JOIN assurance_orders o ON o.id=a.order_id WHERE a.organization_id=?`;

export async function allocationDetail(db: Database, actor: BusinessActor, id: string) {
  const allocation = await scoped<Allocation>(db, actor, `${allocationQuery} AND a.id=?`, id);
  const lines = await allocationLines(db, id);
  const { spec, versions } = await orderSpecs(db, actor, allocation.order_id);
  const reasons: string[] = [];
  if (['PROPOSED', 'APPROVED'].includes(allocation.status)) {
    if (allocation.spec_version !== spec.version) reasons.push('Phiên bản yêu cầu đơn hàng đã thay đổi.');
    else {
      for (const line of lines) {
        const lot = await matchLot(db, actor, line.lot_id);
        const match = await latestMatch(db, allocation.order_id, line.lot_id);
        if (!isReleased(lot) || match?.id !== line.match_id || match.basis !== matchBasis(lot)) reasons.push(`${lot.code}: QC hoặc kết quả đối chiếu đã thay đổi.`);
        if (line.grams > lot.available_grams - lot.reserved_grams + (allocation.status === 'APPROVED' ? line.grams : 0)) reasons.push(`${lot.code}: thiếu tồn khả dụng.`);
      }
    }
  }
  return { allocation, lines, spec: versions.find(version => version.version === allocation.spec_version)!, current_spec_version: spec.version, reasons };
}

export async function listAllocations(db: Database, actor: BusinessActor) {
  return (await statement(db, `${allocationQuery} ORDER BY a.created_at DESC`, actor.organization_id).all<Allocation>()).results;
}

export async function checkStock(db: Database, actor: BusinessActor, orderId: string, spec: Spec, item: LotAmount, ownReservation = 0, evidence?: string) {
  const { lot, match } = await verifyActualLot(db, actor, orderId, item.lot_id, spec, evidence);
  if (item.grams > lot.available_grams - lot.reserved_grams + ownReservation) throw new ApiError(409, `${lot.code}: khối lượng khả dụng đã thay đổi.`);
  return match.id;
}

export async function movement(db: Database, actor: BusinessActor, allocationId: string, item: LotAmount, kind: 'RESERVE' | 'UNRESERVE' | 'ISSUE' | 'EXTRA_ISSUE' | 'RETURN', reason: string) {
  await statement(db, 'INSERT INTO assurance_inventory(id,organization_id,lot_id,allocation_id,kind,grams,actor_id,reason) VALUES (?,?,?,?,?,?,?,?)', crypto.randomUUID(), actor.organization_id, item.lot_id, allocationId, kind, item.grams, actor.id, reason).run();
  const delta = kind === 'RETURN' ? item.grams : kind === 'ISSUE' || kind === 'EXTRA_ISSUE' ? -item.grams : 0;
  if (delta) await statement(db, 'UPDATE lots SET available_grams=available_grams+?,updated_at=? WHERE organization_id=? AND id=?', delta, new Date().toISOString(), actor.organization_id, item.lot_id).run();
}

export async function proposeAllocation(db: Database, actor: BusinessActor, data: JsonObject) {
  permit(actor, 'OPERATOR');
  const orderId = recordId(data.order_id);
  const inputs = parseAmounts(data.inputs);
  const requestKey = data.request_key === undefined ? null : recordId(data.request_key);
  if (requestKey) {
    const prior = await statement(db, 'SELECT id,order_id FROM assurance_allocations WHERE organization_id=? AND created_by=? AND request_key=?', actor.organization_id, actor.id, requestKey).first<{ id: string; order_id: string }>();
    if (prior) {
      const lines = await allocationLines(db, prior.id);
      if (prior.order_id !== orderId || lines.length !== inputs.length || !inputs.every((line, index) => line.lot_id === lines[index].lot_id && line.grams === lines[index].grams)) {
        throw new ApiError(409, 'Mã yêu cầu đã được dùng cho đề nghị khác.');
      }
      return { id: prior.id };
    }
  }
  const { spec } = await orderSpecs(db, actor, orderId);
  if (data.expected_version !== undefined && data.expected_version !== spec.version) throw new ApiError(409, 'Phiên bản yêu cầu đơn hàng đã thay đổi.');
  if (inputs.reduce((total, line) => total + line.grams, 0) !== spec.required_grams) throw new ApiError(400, 'Tổng khối lượng đề nghị phải bằng yêu cầu đơn hàng.');
  if (await statement(db, "SELECT 1 FROM assurance_allocations WHERE order_id=? AND status<>'CANCELLED'", orderId).first()) throw new ApiError(409, 'Đơn hàng đã có đề nghị, đặt giữ hoặc xuất kho.');
  const id = crypto.randomUUID();
  const insertLines = [];
  for (const line of inputs) {
    const matchId = await checkStock(db, actor, orderId, spec, line);
    insertLines.push(statement(db, 'INSERT INTO assurance_allocation_lines(allocation_id,lot_id,grams,match_id) VALUES (?,?,?,?)', id, line.lot_id, line.grams, matchId));
  }
  await db.batch([
    statement(db, "INSERT INTO assurance_allocations(id,organization_id,order_id,spec_version,status,request_key,created_by) VALUES (?,?,?,?,'PROPOSED',?,?)", id, actor.organization_id, orderId, spec.version, requestKey, actor.id),
    ...insertLines,
    audit(db, actor, 'allocation', id, 'ALLOCATION_PROPOSED', null, { order_id: orderId, spec_version: spec.version, inputs }),
  ]);
  return { id };
}

const target = { approve: 'APPROVED', issue: 'ISSUED', cancel: 'CANCELLED' } as const;

export async function changeAllocation(db: Database, actor: BusinessActor, id: string, action: keyof typeof target, data: JsonObject) {
  const allocation = await scoped<Allocation>(db, actor, `${allocationQuery} AND a.id=?`, id);
  const ownProposal = allocation.created_by === actor.id && ['PROPOSED', 'CANCELLED'].includes(allocation.status);
  permit(actor, action === 'issue' || action === 'cancel' && ownProposal ? 'OPERATOR' : 'ALLOCATION_APPROVER');
  if (action === 'approve' && allocation.created_by === actor.id) throw new ApiError(403, 'Người đề nghị cần người khác phê duyệt.');
  const status = target[action];
  if (allocation.status === status) return { id, status };
  if (action === 'approve' && allocation.status !== 'PROPOSED' || action === 'issue' && allocation.status !== 'APPROVED' || action === 'cancel' && allocation.status === 'ISSUED') {
    throw new ApiError(409, 'Trạng thái cấp phát đã thay đổi.');
  }
  const reason = str(data.reason, 'Lý do thao tác', 2000);
  const lines = await allocationLines(db, id);
  if (action !== 'cancel') {
    const { spec } = await orderSpecs(db, actor, allocation.order_id);
    if (spec.version !== allocation.spec_version) throw new ApiError(409, 'Yêu cầu đơn hàng đã thay đổi. Hủy cấp phát cũ trước khi đề nghị lại.');
    for (const line of lines) await checkStock(db, actor, allocation.order_id, spec, line, action === 'issue' ? line.grams : 0, line.match_id);
  }
  await db.batch([
    statement(db, 'UPDATE assurance_allocations SET status=?,reason=?,acted_by=?,acted_at=? WHERE organization_id=? AND id=?', status, reason, actor.id, new Date().toISOString(), actor.organization_id, id),
    audit(db, actor, 'allocation', id, `ALLOCATION_${status}`, { status: allocation.status }, { status, reason, spec_version: allocation.spec_version, inputs: lines.map(({ lot_id, grams, match_id }) => ({ lot_id, grams, match_id })) }),
  ]);
  for (const line of lines) {
    if (action === 'approve') await movement(db, actor, id, line, 'RESERVE', reason);
    if (allocation.status === 'APPROVED') await movement(db, actor, id, line, 'UNRESERVE', reason);
    if (action === 'issue') await movement(db, actor, id, line, 'ISSUE', reason);
  }
  return { id, status };
}

export async function verifyActualLot(db: Database, actor: BusinessActor, orderId: string, lotId: string, spec: Spec, evidence?: string | null) {
  const lot = await matchLot(db, actor, lotId);
  const match = await latestMatch(db, orderId, lot.id);
  if (!isReleased(lot) || !match || match.spec_version !== spec.version || match.basis !== matchBasis(lot) || match.outcome !== 'MATCH' || (evidence && match.id !== evidence)) {
    throw new ApiError(409, `${lot.code}: cần RELEASE và kết quả đối chiếu phù hợp với phiên bản hiện tại.`);
  }
  return { lot, match };
}
