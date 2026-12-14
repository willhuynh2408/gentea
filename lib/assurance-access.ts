import type { Database } from './storage';
import type { Role, User } from './types';
import { hasRole } from './types';
import { ApiError, audit, statement, str } from './server';

export type Permission = 'BRAND' | 'ALLOCATION_APPROVER';
export type BusinessActor = User & { permissions: Permission[] };

export async function businessActor(db: Database, user: User): Promise<BusinessActor> {
  const grants = await statement(db, 'SELECT permission FROM assurance_grants WHERE organization_id=? AND user_id=?', user.organization_id, user.id).all<{ permission: Permission }>();
  return { ...user, permissions: grants.results.map(row => row.permission) };
}

export function permit(actor: BusinessActor, capability: Role | Permission) {
  const allowed = capability === 'BRAND' || capability === 'ALLOCATION_APPROVER'
    ? actor.permissions.includes(capability)
    : hasRole(actor, [capability]);
  if (!allowed) throw new ApiError(403, 'Tài khoản chưa được phân quyền cho thao tác này.');
}

export async function grant(db: Database, actor: BusinessActor, userId: string, value: unknown, enabled: unknown) {
  permit(actor, 'ADMIN');
  if ((value !== 'BRAND' && value !== 'ALLOCATION_APPROVER') || typeof enabled !== 'boolean') {
    throw new ApiError(400, 'Quyền hoặc trạng thái cấp quyền không hợp lệ.');
  }
  if (userId === actor.id && enabled) throw new ApiError(403, 'Hãy chỉ định nhân sự khác để thực hiện phê duyệt.');
  if (!await statement(db, 'SELECT id FROM users WHERE id=? AND organization_id=? AND active=1', userId, actor.organization_id).first()) {
    throw new ApiError(404, 'Không tìm thấy nhân sự đang hoạt động.');
  }
  const existing = await statement(db, 'SELECT 1 FROM assurance_grants WHERE organization_id=? AND user_id=? AND permission=?', actor.organization_id, userId, value).first();
  if (!!existing === enabled) return { ok: true };
  const sql = enabled ? 'INSERT INTO assurance_grants(organization_id,user_id,permission) VALUES (?,?,?)'
    : 'DELETE FROM assurance_grants WHERE organization_id=? AND user_id=? AND permission=?';
  await db.batch([
    statement(db, sql, actor.organization_id, userId, value),
    audit(db, actor, 'user', userId, 'ASSURANCE_PERMISSION', { permission: value, enabled: !enabled }, { permission: value, enabled }),
  ]);
  return { ok: true };
}

export function recordId(value: unknown) {
  const id = str(value, 'Mã hồ sơ', 100);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new ApiError(400, 'Mã hồ sơ không hợp lệ.');
  return id;
}

export async function scoped<T>(db: Database, actor: User, sql: string, id: string) {
  const row = await statement(db, sql, actor.organization_id, recordId(id)).first<T>();
  if (!row) throw new ApiError(404, 'Không tìm thấy hồ sơ trong tổ chức của bạn.');
  return row;
}
