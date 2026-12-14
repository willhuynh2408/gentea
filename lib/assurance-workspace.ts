import type { Database } from './storage';
import type { JsonObject } from './types';
import { hasRole } from './types';
import { ApiError, audit, date, statement, str } from './server';
import { recordId, type BusinessActor } from './assurance-access';
import { listLots } from './assurance-intake';
import { listAllocations } from './assurance-allocation';
import { listProduction } from './assurance-production';
import { listPassports } from './assurance-passport';
import { listMatchLots, listOrders } from './assurance-orders';
import { allocationLineLimit, isReleased, matchBasis } from './assurance-matching';

const eventLabels: Record<string, string> = {
  START_CONTROL: 'Bắt đầu kiểm tra chất lượng',
  PROFILE_UPDATED: 'Cập nhật hồ sơ cá nhân',
  LOT_UPDATED: 'Cập nhật hồ sơ lô',
  LOT_INTAKE_DETAILS: 'Ghi thông tin tiếp nhận lô',
  ORDER_SPEC_VERSION: 'Lưu phiên bản tiêu chí đơn hàng',
  ORDER_MATCH_EVALUATED: 'Đối chiếu lô với đơn hàng',
  ASSURANCE_PERMISSION: 'Cập nhật quyền Business',
  ALLOCATION_PROPOSED: 'Đề xuất cấp phát',
  ALLOCATION_APPROVED: 'Duyệt cấp phát và giữ tồn',
  ALLOCATION_ISSUED: 'Xác nhận xuất kho',
  ALLOCATION_CANCELLED: 'Hủy cấp phát',
  EVIDENCE_REQUESTED: 'Yêu cầu bổ sung chứng từ',
  EVIDENCE_RESOLVED: 'Hoàn tất yêu cầu bổ sung',
  PRODUCTION_CONFIRMED: 'Xác nhận sản xuất',
  PRODUCTION_PROPOSED: 'Đề xuất đối soát nguyên liệu',
  PRODUCTION_APPROVED: 'Duyệt đối soát nguyên liệu',
  PRODUCTION_REJECTED: 'Từ chối đối soát nguyên liệu',
  ACTUAL_RECORDED: 'Ghi nhận nguyên liệu thực dùng',
  ACTUAL_CONFIRMED: 'Xác nhận nguyên liệu thực dùng',
  ACTUAL_REJECTED: 'Từ chối đối soát nguyên liệu',
  HOLD_IMPACT_REVIEWED: 'Đánh giá ảnh hưởng sau tạm giữ',
  PASSPORT_DRAFTED: 'Lưu bản nháp hộ chiếu',
  PASSPORT_SUBMITTED: 'Gửi duyệt hộ chiếu',
  PASSPORT_APPROVED: 'Duyệt hộ chiếu',
  PASSPORT_PUBLISHED: 'Công bố hộ chiếu',
  PASSPORT_RETURNED: 'Yêu cầu chỉnh sửa hộ chiếu',
  PASSPORT_RETURNED_FOR_EDITS: 'Yêu cầu chỉnh sửa hộ chiếu',
  PASSPORT_REVOKED: 'Thu hồi hộ chiếu',
  PASSPORT_ASSET_UPLOADED: 'Tải ảnh hộ chiếu',
  BLOCKED_OPERATION: 'Chặn thao tác nghiệp vụ',
  ORGANIZATION_PROVISIONED: 'Cấp tài khoản quản trị đầu tiên',
};

export const activityObjects: Record<string, string> = {
  lot: 'Lô trà', order: 'Đơn hàng', allocation: 'Cấp phát', production: 'Sản xuất',
  passport: 'Hộ chiếu trà', user: 'Thành viên', organization: 'Tổ chức',
  document: 'Chứng từ', request: 'Yêu cầu nghiệp vụ',
};

type AuditRow = {
  id: string; entity_type: string; entity_id: string; action: string;
  actor_id: string; actor_name: string; created_at: string;
};
type DetailedAudit = AuditRow & { previous_value: string | null; new_value: string | null };
const auditFields = 'a.id,a.entity_type,a.entity_id,a.action,a.actor_id,u.name actor_name,a.created_at';
const auditJoin = 'FROM audit_logs a JOIN users u ON u.id=a.actor_id AND u.organization_id=a.organization_id';

function auditScope(actor: BusinessActor) {
  return hasRole(actor, ['ADMIN'])
    ? { where: 'a.organization_id=?', args: [actor.organization_id] }
    : { where: 'a.organization_id=? AND a.actor_id=?', args: [actor.organization_id, actor.id] };
}

function describeEvent(row: AuditRow) {
  // Historic Vietnamese labels are already display text. New machine labels have explicit translations.
  const actionLabel = eventLabels[row.action] ?? (/^[A-Z][A-Z_]+$/.test(row.action) ? 'Cập nhật hồ sơ' : row.action);
  return { ...row, actionLabel, objectLabel: activityObjects[row.entity_type] ?? 'Hồ sơ nghiệp vụ' };
}

export async function listActivity(db: Database, actor: BusinessActor, query: URLSearchParams, pageSize = 20) {
  const scope = auditScope(actor);
  const filters = [scope.where];
  const args: (string | number)[] = [...scope.args];
  const pageValue = query.get('page') ?? '1';
  if (!/^\d{1,7}$/.test(pageValue) || Number(pageValue) < 1) throw new ApiError(400, 'Số trang không hợp lệ.');
  const actorId = query.get('actor');
  const action = query.get('action');
  const object = query.get('object');
  const from = query.get('from');
  const to = query.get('to');
  if (actorId) { filters.push('a.actor_id=?'); args.push(recordId(actorId)); }
  if (action) { filters.push('a.action=?'); args.push(str(action, 'Hành động', 160)); }
  if (object) { filters.push('a.entity_type=?'); args.push(str(object, 'Đối tượng', 40)); }
  if (from && to && from > to) throw new ApiError(400, 'Ngày kết thúc phải từ ngày bắt đầu trở đi.');
  if (from) { filters.push("date(a.created_at,'+7 hours')>=?"); args.push(date(from)); }
  if (to) { filters.push("date(a.created_at,'+7 hours')<=?"); args.push(date(to)); }
  const clauses = filters.join(' AND ');
  const count = await statement(db, `SELECT count(*) total ${auditJoin} WHERE ${clauses}`, ...args).first<{ total: number }>();
  const total = count?.total ?? 0;
  const page = Math.min(Number(pageValue), Math.max(1, Math.ceil(total / pageSize)));
  const records = await statement(db, `SELECT ${auditFields} ${auditJoin} WHERE ${clauses} ORDER BY a.created_at DESC,a.rowid DESC LIMIT ? OFFSET ?`,
    ...args, pageSize, (page - 1) * pageSize).all<AuditRow>();
  return { entries: records.results.map(describeEvent), total, page, pageSize };
}

export async function activityFilters(db: Database, actor: BusinessActor) {
  const { where, args } = auditScope(actor);
  const [actors, actions, objects] = await Promise.all([
    statement(db, `SELECT DISTINCT u.id,u.name ${auditJoin} WHERE ${where} ORDER BY u.name,u.id LIMIT 100`, ...args).all<{id: string; name: string}>(),
    statement(db, `SELECT DISTINCT a.action ${auditJoin} WHERE ${where} ORDER BY a.action LIMIT 100`, ...args).all<{action: string}>(),
    statement(db, `SELECT DISTINCT a.entity_type ${auditJoin} WHERE ${where} ORDER BY a.entity_type LIMIT 50`, ...args).all<{entity_type: string}>(),
  ]);
  return {
    actors: actors.results,
    actions: actions.results.map(({ action }) => ({ value: action, label: eventLabels[action] ?? (/^[A-Z][A-Z_]+$/.test(action) ? 'Cập nhật hồ sơ (' + action + ')' : action) })),
    objects: objects.results.map(({ entity_type }) => ({ value: entity_type, label: activityObjects[entity_type] ?? 'Hồ sơ nghiệp vụ (' + entity_type + ')' })),
  };
}

const safeChanges = ['name', 'code', 'state', 'status', 'release_status', 'decision', 'version', 'reason',
  'required_grams', 'received_grams', 'finished_grams', 'grams', 'enabled', 'permission', 'outcome'] as const;

function visibleChanges(change: string | null) {
  if (!change) return {};
  try {
    const source = JSON.parse(change) as JsonObject;
    if (!source || typeof source !== 'object' || Array.isArray(source)) return {};
    return Object.fromEntries(safeChanges.flatMap(key => {
      const value = source[key];
      return typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string' ? [[key, value]] : [];
    }));
  } catch { return {}; }
}

export async function getActivity(db: Database, actor: BusinessActor, id: string) {
  const scope = auditScope(actor);
  const row = await statement(db, `SELECT ${auditFields},a.previous_value,a.new_value ${auditJoin} WHERE ${scope.where} AND a.id=?`, ...scope.args, id).first<DetailedAudit>();
  if (!row) throw new ApiError(404, 'Không tìm thấy hồ sơ hoặc bạn không có quyền truy cập.');
  const { previous_value, new_value, ...entry } = row;
  return { entry: describeEvent(entry), before: visibleChanges(previous_value), after: visibleChanges(new_value) };
}

export function workspaceSettings(actor: BusinessActor) {
  return {
    profile: { name: actor.name, email: actor.email ?? null, timezone: 'Asia/Ho_Chi_Minh' },
    organization: { name: actor.organization_name },
    canManage: hasRole(actor, ['ADMIN']),
  };
}

export async function saveWorkspaceProfile(db: Database, actor: BusinessActor, data: JsonObject) {
  if (Object.keys(data).some(key => key !== 'name')) throw new ApiError(400, 'Chỉ có thể sửa họ và tên trong hồ sơ cá nhân.');
  const name = str(data.name, 'Họ và tên', 100);
  if (name === actor.name) return { name };
  await db.batch([
    statement(db, 'UPDATE users SET name=? WHERE id=? AND organization_id=? AND active=1', name, actor.id, actor.organization_id),
    audit(db, actor, 'user', actor.id, 'PROFILE_UPDATED', { name: actor.name }, { name }),
  ]);
  return { name };
}

export async function ordersWork(db: Database, actor: BusinessActor) {
  const [orders, lots, latest, allocations] = await Promise.all([
    listOrders(db, actor),
    listMatchLots(db, actor),
    statement(db, `SELECT m.order_id,m.lot_id,m.spec_version,m.basis,m.outcome FROM assurance_matches m
      JOIN assurance_orders o ON o.id=m.order_id
      WHERE o.organization_id=? AND m.rowid=(SELECT max(p.rowid) FROM assurance_matches p WHERE p.order_id=m.order_id AND p.lot_id=m.lot_id)`,
      actor.organization_id).all<{order_id:string; lot_id:string; spec_version:number; basis:string; outcome:string}>(),
    statement(db, `SELECT a.order_id,a.spec_version,a.status,l.lot_id,l.grams FROM assurance_allocations a
      JOIN assurance_allocation_lines l ON l.allocation_id=a.id
      WHERE a.organization_id=? AND a.status IN ('APPROVED','ISSUED')`,
      actor.organization_id).all<{order_id:string; spec_version:number; status:string; lot_id:string; grams:number}>(),
  ]);
  const byOrder = new Map(orders.map(order => [order.id, { order, evaluated: 0, eligibleAmounts: [] as number[], issued: false }]));
  const byLot = new Map(lots.map(lot => [lot.id, { lot, basis: matchBasis(lot) }]));
  const reservations = new Map<string, number>();
  for (const allocation of allocations.results) {
    const order = byOrder.get(allocation.order_id);
    if (!order) continue;
    if (allocation.status === 'ISSUED') order.issued = true;
    else if (allocation.spec_version === order.order.version) reservations.set(allocation.order_id + ':' + allocation.lot_id, allocation.grams);
  }
  for (const evaluation of latest.results) {
    const order = byOrder.get(evaluation.order_id);
    const record = byLot.get(evaluation.lot_id);
    if (!order || order.issued || !record || evaluation.spec_version !== order.order.version || evaluation.basis !== record.basis) continue;
    order.evaluated += 1;
    const { lot } = record;
    if (evaluation.outcome === 'MATCH' && isReleased(lot)) {
      order.eligibleAmounts.push(Math.max(0, lot.available_grams - lot.reserved_grams + (reservations.get(order.order.id + ':' + lot.id) ?? 0)));
    }
  }
  return [...byOrder.values()].filter(record => !record.issued).map(({ order, evaluated, eligibleAmounts }) => {
    const eligibleGrams = eligibleAmounts.sort((a, b) => b - a).slice(0, allocationLineLimit).reduce((total, grams) => total + grams, 0);
    const shortfallGrams = evaluated === 0 ? null : Math.max(0, order.required_grams - eligibleGrams);
    return { ...order, work: shortfallGrams === null ? 'matching' : shortfallGrams > 0 ? 'shortage' : 'ready', shortfallGrams };
  });
}

export type WorkRow = { code: string; issue: string; path: string; when: string; priority: number };

export async function workspaceOverview(db: Database, actor: BusinessActor) {
  const [allLots, orders, allocations, production, passports, recent] = await Promise.all([
    listLots(db, actor), ordersWork(db, actor), listAllocations(db, actor),
    listProduction(db, actor), listPassports(db, actor), listActivity(db, actor, new URLSearchParams(), 6),
  ]);
  const lots = allLots.filter(lot => lot.managed && !lot.archived);
  const held = lots.filter(lot => !!lot.hold_reason);
  const pending = lots.filter(lot => !lot.hold_reason && lot.release_status !== 'RELEASED' && lot.qc_status !== 'FAILED');
  const failed = lots.filter(lot => !lot.hold_reason && lot.qc_status === 'FAILED');
  const matching = orders.filter(order => order.work === 'matching');
  const shortage = orders.filter(order => order.work === 'shortage');
  const approvals = allocations.filter(row => row.status === 'PROPOSED');
  const activeProduction = production.filter(row => !row.run?.current_version || row.run.pending || row.run.impact);
  const reviews = passports.passports.filter(row => row.latest?.status === 'IN_REVIEW');
  const lotRoute = hasRole(actor, ['QC']) ? '/qc/' : '/lots/';
  const rows: WorkRow[] = [
    ...held.map(lot => ({ code: lot.code, issue: 'Lô đang tạm giữ', path: lotRoute + lot.id, when: lot.updated_at, priority: 0 })),
    ...failed.map(lot => ({ code: lot.code, issue: 'Kết quả kiểm tra không đạt', path: lotRoute + lot.id, when: lot.updated_at, priority: 0 })),
    ...activeProduction.filter(row => row.run?.impact).map(row => ({ code: row.run?.finished_code ?? row.code, issue: 'Cần đánh giá ảnh hưởng sau tạm giữ', path: '/genealogy/' + row.id, when: row.acted_at ?? row.created_at, priority: 0 })),
    ...shortage.map(order => ({ code: order.code, issue: 'Thiếu nguyên liệu đủ điều kiện', path: '/orders/' + order.id, when: order.created_at, priority: 1 })),
    ...pending.map(lot => ({ code: lot.code, issue: lot.evidence_pending || !lot.evidence_complete ? 'Cần bổ sung chứng từ' : 'Chờ kiểm tra chất lượng', path: lotRoute + lot.id, when: lot.updated_at, priority: 2 })),
    ...matching.map(order => ({ code: order.code, issue: 'Cần đối chiếu lô trà', path: '/orders/' + order.id, when: order.created_at, priority: 2 })),
    ...approvals.map(row => ({ code: row.code, issue: 'Cấp phát chờ duyệt', path: '/allocations/' + row.id, when: row.created_at, priority: 2 })),
    ...allocations.filter(row => row.status === 'APPROVED').map(row => ({ code: row.code, issue: 'Kiểm tra trước khi xuất kho', path: '/allocations/' + row.id, when: row.acted_at ?? row.created_at, priority: 2 })),
    ...activeProduction.filter(row => !row.run?.impact).map(row => ({ code: row.run?.finished_code ?? row.code, issue: row.run?.pending ? 'Chờ duyệt đối soát' : 'Chờ xác nhận nguyên liệu thực dùng', path: '/production/' + row.id, when: row.acted_at ?? row.created_at, priority: 2 })),
    ...reviews.map(row => ({ code: row.finished_code, issue: 'Hộ chiếu chờ duyệt', path: '/passports/' + row.id, when: row.latest?.created_at ?? row.published_at ?? '', priority: 3 })),
  ];
  rows.sort((a, b) => a.priority - b.priority || a.when.localeCompare(b.when) || a.code.localeCompare(b.code));
  return {
    hasRecords: Boolean(allLots.length || orders.length || allocations.length || production.length || passports.passports.length),
    counts: { pendingQC: pending.length, held: held.length, matching: matching.length, shortage: shortage.length,
      approvals: approvals.length, production: production.filter(row => !row.run?.current_version).length, passports: reviews.length },
    work: rows.slice(0, 25),
    workTotal: rows.length,
    recent: recent.entries,
    updatedAt: new Date().toISOString(),
  };
}
