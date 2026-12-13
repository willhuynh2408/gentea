import type { Database } from './storage';
import type { JsonObject } from './types';
import { ApiError, audit, date, grams, statement, str } from './server';
import { permit, scoped, type BusinessActor } from './assurance-access';
import { compareLot, criterionLabels, isReleased, matchBasis, recommendAllocation, type Criterion, type CriterionField, type Evaluation, type MatchLot } from './assurance-matching';

export type Order = { id: string; code: string; brand: string; created_at: string };
type StoredSpec = { version: number; required_grams: number; criteria: string; delivery_on: string | null; note: string | null; created_at: string };
export type Spec = Omit<StoredSpec, 'criteria'> & { criteria: Criterion[] };
type StoredMatch = { id: string; lot_id: string; spec_version: number; basis: string; outcome: Evaluation['outcome']; results: string; created_at: string };
export type Candidate = MatchLot & { state: Evaluation['outcome'] | 'STALE' | 'NOT_EVALUATED'; eligible: boolean; evaluation: Evaluation; evaluated_at: string | null };

export function businessCode(value: unknown) {
  const code = str(value, 'Mã hồ sơ', 40).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(code)) throw new ApiError(400, 'Mã chỉ gồm chữ Latin, số, dấu gạch nối hoặc gạch dưới.');
  return code;
}

function parseCriteria(value: unknown): Criterion[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 5) throw new ApiError(400, 'Chọn ít nhất một tiêu chí đơn hàng.');
  const seen = new Set<CriterionField>();
  return value.map(item => {
    const field = item?.field as CriterionField;
    if (!Object.hasOwn(criterionLabels, field) || seen.has(field)) throw new ApiError(400, 'Tiêu chí trùng hoặc không hợp lệ.');
    seen.add(field);
    if (field === 'tea_type' || field === 'origin') return { field, expected: str(item.expected, criterionLabels[field], 200) };
    if (field === 'sensory' || field === 'contaminants') {
      if (item.expected !== true) throw new ApiError(400, 'Tiêu chí QC của đơn hàng phải yêu cầu kết quả đạt.');
      return { field, expected: true };
    }
    const input = item.expected;
    const expected = typeof input === 'number' || typeof input === 'string' && /^\d+(\.\d+)?$/.test(input) ? Number(input) : NaN;
    if (!Number.isFinite(expected) || expected < 0 || expected > 100) throw new ApiError(400, 'Độ ẩm nằm trong khoảng 0–100%.');
    return { field, expected };
  });
}

export async function orderSpecs(db: Database, actor: BusinessActor, id: string) {
  const order = await scoped<Order>(db, actor, 'SELECT id,code,brand,created_at FROM assurance_orders WHERE organization_id=? AND id=?', id);
  const rows = await statement(db, 'SELECT version,required_grams,criteria,delivery_on,note,created_at FROM assurance_specs WHERE order_id=? ORDER BY version DESC', id).all<StoredSpec>();
  const versions: Spec[] = rows.results.map(row => ({ ...row, criteria: JSON.parse(row.criteria) }));
  return { order, spec: versions[0], versions };
}

export async function saveOrder(db: Database, actor: BusinessActor, id: string, data: JsonObject) {
  permit(actor, 'BRAND');
  const required = grams(data.weight);
  const criteria = parseCriteria(data.criteria);
  const before = id ? await orderSpecs(db, actor, id) : null;
  if (before && data.expected_version !== before.spec.version) throw new ApiError(409, 'Yêu cầu đơn hàng đã thay đổi. Hãy tải lại.');
  let delivery = before?.spec.delivery_on ?? null;
  let note = before?.spec.note ?? null;
  if (data.delivery_on !== undefined) delivery = data.delivery_on === '' || data.delivery_on === null ? null : date(data.delivery_on);
  if (data.note !== undefined) note = (typeof data.note === 'string' && !data.note.trim()) || data.note === null ? null : str(data.note, 'Ghi chú nội bộ', 2000);
  const orderId = id || crypto.randomUUID();
  const version = before ? before.spec.version + 1 : 1;
  if (!before) {
    const code = businessCode(data.code);
    const brand = str(data.brand, 'Thương hiệu', 150);
    if (await statement(db, 'SELECT 1 FROM assurance_orders WHERE organization_id=? AND code=?', actor.organization_id, code).first()) throw new ApiError(409, 'Mã đơn hàng đã tồn tại.');
    await statement(db, 'INSERT INTO assurance_orders(id,organization_id,code,brand,created_by) VALUES (?,?,?,?,?)', orderId, actor.organization_id, code, brand, actor.id).run();
  }
  const snapshot = { version, required_grams: required, criteria, delivery_on: delivery, note };
  await db.batch([
    statement(db, 'INSERT INTO assurance_specs(order_id,version,required_grams,criteria,created_by,delivery_on,note) VALUES (?,?,?,?,?,?,?)', orderId, version, required, JSON.stringify(criteria), actor.id, delivery, note),
    audit(db, actor, 'order', orderId, 'ORDER_SPEC_VERSION', before?.spec, snapshot),
  ]);
  return { id: orderId, version };
}

const lotQuery = `SELECT l.id,l.code,l.tea_type,l.origin,l.received_at received_on,l.available_grams,l.release_status,l.qc_status,l.hold_reason,
  m.lot_id IS NOT NULL managed,EXISTS(SELECT 1 FROM operation_archived_lots a WHERE a.lot_id=l.id) archived,
  COALESCE(s.reserved_grams,0) reserved_grams,q.id qc_id,q.moisture,q.sensory,q.contaminants,
  (SELECT r.id FROM release_decisions r WHERE r.lot_id=l.id AND r.organization_id=l.organization_id ORDER BY r.rowid DESC LIMIT 1) release_id
  FROM lots l LEFT JOIN assurance_lots m ON m.lot_id=l.id LEFT JOIN assurance_reserved_stock s ON s.lot_id=l.id
  LEFT JOIN qc_checks q ON q.id=(SELECT id FROM qc_checks WHERE lot_id=l.id AND organization_id=l.organization_id ORDER BY rowid DESC LIMIT 1)
  WHERE l.organization_id=?`;

export async function matchLot(db: Database, actor: BusinessActor, id: string) {
  return scoped<MatchLot>(db, actor, `${lotQuery} AND l.id=?`, id);
}

export async function listMatchLots(db: Database, actor: BusinessActor) {
  return (await statement(db, `${lotQuery} ORDER BY l.code,l.id`, actor.organization_id).all<MatchLot>()).results;
}

export async function latestMatch(db: Database, order: string, lot: string) {
  return statement(db, 'SELECT id,lot_id,spec_version,basis,outcome,results,created_at FROM assurance_matches WHERE order_id=? AND lot_id=? ORDER BY rowid DESC LIMIT 1', order, lot).first<StoredMatch>();
}

export async function evaluate(db: Database, actor: BusinessActor, orderId: string, lotId: string) {
  const { spec } = await orderSpecs(db, actor, orderId);
  const lot = await matchLot(db, actor, lotId);
  const basis = matchBasis(lot);
  const previous = await latestMatch(db, orderId, lotId);
  const result = compareLot(lot, spec.criteria);
  if (previous?.spec_version === spec.version && previous.basis === basis) return { id: previous.id, ...result };
  const id = crypto.randomUUID();
  await db.batch([
    statement(db, 'INSERT INTO assurance_matches(id,order_id,spec_version,lot_id,basis,outcome,results,evaluated_by) VALUES (?,?,?,?,?,?,?,?)', id, orderId, spec.version, lotId, basis, result.outcome, JSON.stringify(result.results), actor.id),
    audit(db, actor, 'order', orderId, 'ORDER_MATCH_EVALUATED', null, { id, lot_id: lotId, spec_version: spec.version, qc_id: lot.qc_id, release_id: lot.release_id, outcome: result.outcome }),
  ]);
  return { id, ...result };
}

export async function orderDetail(db: Database, actor: BusinessActor, id: string) {
  const order = await orderSpecs(db, actor, id);
  const [matches, lots, allocation] = await Promise.all([
    statement(db, 'SELECT id,lot_id,spec_version,basis,outcome,results,created_at FROM assurance_matches m WHERE order_id=? AND rowid=(SELECT max(rowid) FROM assurance_matches WHERE order_id=m.order_id AND lot_id=m.lot_id)', id).all<StoredMatch>(),
    listMatchLots(db, actor),
    statement(db, "SELECT id,status FROM assurance_allocations WHERE organization_id=? AND order_id=? AND status<>'CANCELLED'", actor.organization_id, id).first<{ id: string; status: string }>(),
  ]);
  const byLot = new Map(matches.results.map(match => [match.lot_id, match]));
  const candidates = lots.map<Candidate>(lot => {
    const match = byLot.get(lot.id);
    const state = !match ? 'NOT_EVALUATED' : match.spec_version !== order.spec.version || match.basis !== matchBasis(lot) ? 'STALE' : match.outcome;
    return { ...lot, state, eligible: state === 'MATCH' && isReleased(lot) && lot.available_grams > lot.reserved_grams, evaluation: compareLot(lot, order.spec.criteria), evaluated_at: match?.created_at ?? null };
  });
  const proposal = recommendAllocation(candidates.filter(lot => lot.eligible), order.spec.required_grams);
  return { ...order, candidates, allocation, proposal };
}

export async function listOrders(db: Database, actor: BusinessActor) {
  return (await statement(db, `SELECT o.id,o.code,o.brand,o.created_at,s.version,s.required_grams,s.delivery_on FROM assurance_orders o JOIN assurance_specs s ON s.order_id=o.id
    WHERE o.organization_id=? AND s.version=(SELECT max(version) FROM assurance_specs WHERE order_id=o.id) ORDER BY o.created_at DESC`, actor.organization_id).all<Order & Pick<Spec, 'version' | 'required_grams' | 'delivery_on'>>()).results;
}
