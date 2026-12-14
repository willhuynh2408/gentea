import type { Database, DocumentBucket } from './storage';
import { ApiError, body, json, requireUser, statement } from './server';
import { businessActor, grant, permit, recordId } from './assurance-access';
import { decideQC, listLots, lotDetail, queryLots, receiveLot, recordQC, requestEvidence, resolveEvidence } from './assurance-intake';
import { evaluate, listOrders, orderDetail, saveOrder } from './assurance-orders';
import { allocationDetail, changeAllocation, listAllocations, proposeAllocation } from './assurance-allocation';
import { genealogy, listProduction, productionDetail, reviewActual, reviewImpact, submitActual } from './assurance-production';
import { changePassport, draftPassport, listPassports, passportDetail } from './assurance-passport';
import { privatePassportAsset, uploadPassportAsset } from './assurance-passport-media';
import { activityFilters, getActivity, listActivity, ordersWork, saveWorkspaceProfile, workspaceOverview, workspaceSettings } from './assurance-workspace';

export async function handleBusiness(db: Database, request: Request, parts: string[], allowTestData: boolean, bucket?: DocumentBucket) {
  const [resource, rawId, action, ...extra] = parts;
  const assetRoute = resource === 'passports' && action === 'assets';
  if (extra.length && !(assetRoute && request.method === 'GET' && extra.length === 1)) throw new ApiError(404, 'Không tìm thấy hồ sơ Business.');
  const id = rawId ? recordId(rawId) : '';
  const query = new URL(request.url).searchParams;
  const authorized = async (target: Database) => businessActor(target, await requireUser(target, request, undefined, allowTestData));
  if (request.method === 'GET') {
    const actor = await authorized(db);
    if (assetRoute && id && extra[0]) return privatePassportAsset(db, bucket, actor, id, recordId(extra[0]));
    if (!resource) return json({ actor });
    if (resource === 'qc') permit(actor, 'QC');
    if (resource === 'overview' && !id) return json(await workspaceOverview(db, actor));
    if (resource === 'settings' && !id) return json(workspaceSettings(actor));
    if (resource === 'activity' && id === 'filters' && !action) return json(await activityFilters(db, actor));
    if (resource === 'activity' && !action) return json(id ? await getActivity(db, actor, id) : await listActivity(db, actor, query));
    if ((resource === 'lots' || resource === 'qc') && !id) {
      const filtered = ['q', 'release', 'origin', 'from', 'to', 'sort', 'page'].some(key => query.has(key));
      return json(filtered ? await queryLots(db, actor, query) : { lots: await listLots(db, actor) });
    }
    if ((resource === 'lots' || resource === 'qc') && id && !action) return json(await lotDetail(db, actor, id));
    if (resource === 'orders' && !action) {
      if (id) return json(await orderDetail(db, actor, id));
      const work = query.get('work');
      return json({ orders: work === 'matching' || work === 'shortage'
        ? (await ordersWork(db, actor)).filter(order => order.work === work)
        : await listOrders(db, actor) });
    }
    if (resource === 'allocations' && !action) return json(id ? await allocationDetail(db, actor, id) : { allocations: await listAllocations(db, actor) });
    if (resource === 'production' && !action) return json(id ? await productionDetail(db, actor, id) : { production: await listProduction(db, actor) });
    if (resource === 'genealogy' && id && !action) return json(await genealogy(db, actor, id));
    if (resource === 'passports' && !action) return json(id ? await passportDetail(db, actor, id) : await listPassports(db, actor));
    if (resource === 'queue' && !id) {
      const [lots, allocations, production, passports] = await Promise.all([listLots(db, actor), listAllocations(db, actor), listProduction(db, actor), listPassports(db, actor)]);
      return json({
        lots: lots.filter(lot => !lot.archived && lot.managed && (lot.release_status !== 'RELEASED' || lot.evidence_pending)),
        allocations: allocations.filter(row => row.status === 'PROPOSED' || row.status === 'APPROVED'),
        production: production.filter(row => !row.run?.current_version || row.run.pending || row.run.impact),
        passports: passports.passports.filter(row => row.latest?.version !== row.published_version),
      });
    }
    if (resource === 'access' && !id) {
      permit(actor, 'ADMIN');
      const staff = await statement(db, `SELECT u.id,u.name,u.role,u.roles_json,
        (SELECT json_group_array(g.permission) FROM assurance_grants g WHERE g.organization_id=u.organization_id AND g.user_id=u.id) permissions
        FROM users u WHERE u.organization_id=? AND u.active=1 ORDER BY u.name`, actor.organization_id).all<{ id: string; name: string; role: string; roles_json: string; permissions: string }>();
      return json({ staff: staff.results.map(({ permissions, ...user }) => ({ ...user, permissions: JSON.parse(permissions) })) });
    }
  }
  if (request.method === 'POST') {
    if (assetRoute && id) return json(await uploadPassportAsset(db, bucket, await authorized(db), id, request, authorized), 201);
    await requireUser(db, request, undefined, allowTestData);
    const data = await body(request);
    if (!db.atomic) throw new ApiError(503, 'Không thể mở giao dịch Business.');
    return db.atomic(async transaction => {
      const actor = await authorized(transaction);
      if (resource === 'settings' && id === 'profile' && !action) return json(await saveWorkspaceProfile(transaction, actor, data));
      if (resource === 'lots' && !id) return json(await receiveLot(transaction, actor, data), 201);
      if (resource === 'lots' && id) {
        if (action === 'qc') return json(await recordQC(transaction, actor, id, data), 201);
        if (action === 'decision') return json(await decideQC(transaction, actor, id, data));
        if (action === 'evidence') return json(await requestEvidence(transaction, actor, id, data), 201);
      }
      if (resource === 'evidence' && id && action === 'resolve') return json(await resolveEvidence(transaction, actor, id, recordId(data.document_id)));
      if (resource === 'access' && id && !action) return json(await grant(transaction, actor, id, data.permission, data.enabled));
      if (resource === 'orders') {
        if (!action) return json(await saveOrder(transaction, actor, id, data), 201);
        if (id && action === 'evaluate') return json(await evaluate(transaction, actor, id, recordId(data.lot_id)));
      }
      if (resource === 'allocations') {
        if (!id) return json(await proposeAllocation(transaction, actor, data), 201);
        if (action === 'approve' || action === 'issue' || action === 'cancel') return json(await changeAllocation(transaction, actor, id, action, data));
      }
      if (resource === 'production' && id) {
        if (!action) return json(await submitActual(transaction, actor, id, data), 201);
        if (action === 'approve' || action === 'reject') return json(await reviewActual(transaction, actor, id, action, data));
      }
      if (resource === 'genealogy' && id && action === 'review') return json(await reviewImpact(transaction, actor, id, recordId(data.decision_id), data.reason));
      if (resource === 'passports') {
        if (!action) return json(await draftPassport(transaction, actor, id, data), 201);
        if (id && (action === 'submit' || action === 'approve' || action === 'publish' || action === 'revoke' || action === 'return')) return json(await changePassport(transaction, actor, id, action, data));
      }
      throw new ApiError(404, 'Không tìm thấy thao tác Business.');
    });
  }
  throw new ApiError(404, 'Không tìm thấy hồ sơ Business.');
}
