import type { Database } from './storage';
import type { JsonObject } from './types';
import { ApiError, audit, date, grams, statement, str } from './server';
import { permit, scoped, type BusinessActor } from './assurance-access';
import { allocationDetail, allocationLines, listAllocations, movement, parseAmounts, verifyActualLot, type LotAmount } from './assurance-allocation';
import { businessCode } from './assurance-orders';

export type Run = { id: string; finished_code: string; current_version: number | null };
export type RunVersion = { version: number; status: 'PENDING' | 'CONFIRMED' | 'REJECTED'; product_name: string; produced_on: string; finished_grams: number; loss_grams: number | null; other_output_grams: number | null; reason: string; created_by: string; created_at: string; decided_at: string | null };
export type ActualInput = LotAmount & { code: string; origin: string; received_on: string; qc_id: string | null; release_id: string | null; match_id: string | null };
export type Impact = { lot_id: string; code: string; decision_id: string; created_at: string; reason: string; reviewed_at: string | null; review_reason: string | null };

async function findRun(db: Database, actor: BusinessActor, id: string) {
  return statement(db, 'SELECT id,finished_code,current_version FROM assurance_runs WHERE organization_id=? AND id=?', actor.organization_id, id).first<Run>();
}

async function versions(db: Database, id: string) {
  return (await statement(db, 'SELECT version,status,product_name,produced_on,finished_grams,loss_grams,other_output_grams,reason,created_by,created_at,decided_at FROM assurance_run_versions WHERE run_id=? ORDER BY version DESC', id).all<RunVersion>()).results;
}

export async function actualInputs(db: Database, id: string, version: number) {
  return (await statement(db, `SELECT a.lot_id,l.code,a.grams,a.origin,a.received_on,a.qc_id,a.release_id,a.match_id FROM assurance_actual_inputs a
    JOIN lots l ON l.id=a.lot_id WHERE a.run_id=? AND a.version=? ORDER BY a.lot_id`, id, version).all<ActualInput>()).results;
}

async function impacts(db: Database, id: string) {
  return (await statement(db, `SELECT i.lot_id,l.code,i.decision_id,i.created_at,d.reason,i.reviewed_at,i.review_reason
    FROM assurance_impacts i JOIN lots l ON l.id=i.lot_id JOIN release_decisions d ON d.id=i.decision_id
    WHERE i.run_id=? ORDER BY i.created_at DESC`, id).all<Impact>()).results;
}

export async function productionDetail(db: Database, actor: BusinessActor, id: string) {
  const allocation = await allocationDetail(db, actor, id);
  if (allocation.allocation.status !== 'ISSUED') throw new ApiError(404, 'Chưa có lệnh sản xuất cho cấp phát này.');
  const run = await findRun(db, actor, id);
  const history = run ? await versions(db, id) : [];
  const pending = history.find(row => row.status === 'PENDING') ?? null;
  return { ...allocation, run, history, pending, pendingInputs: pending ? await actualInputs(db, id, pending.version) : [],
    actual: run?.current_version ? await actualInputs(db, id, run.current_version) : [], impacts: run ? await impacts(db, id) : [] };
}

export async function listProduction(db: Database, actor: BusinessActor) {
  const rows = await listAllocations(db, actor);
  const runs = await statement(db, `SELECT r.id,r.finished_code,r.current_version,EXISTS(SELECT 1 FROM assurance_run_versions v WHERE v.run_id=r.id AND v.status='PENDING') pending,
    EXISTS(SELECT 1 FROM assurance_impacts i WHERE i.run_id=r.id AND i.reviewed_at IS NULL) impact
    FROM assurance_runs r WHERE r.organization_id=?`, actor.organization_id).all<Run & { pending: number; impact: number }>();
  const byId = new Map(runs.results.map(run => [run.id, run]));
  return rows.filter(row => row.status === 'ISSUED').map(row => ({ ...row, run: byId.get(row.id) ?? null }));
}

async function reconcile(db: Database, actor: BusinessActor, id: string, version: number, reason: string) {
  const { allocation, spec, current_spec_version: latest } = await allocationDetail(db, actor, id);
  const run = (await findRun(db, actor, id))!;
  const issued = await allocationLines(db, id);
  const booked = run.current_version ? await actualInputs(db, id, run.current_version) : issued;
  const actual = await actualInputs(db, id, version);
  const planned = new Map(booked.map(line => [line.lot_id, line.grams]));
  const current = new Map(actual.map(line => [line.lot_id, line.grams]));
  const extraRequired = actual.some(line => line.grams > (planned.get(line.lot_id) ?? 0));
  if ((!run.current_version || extraRequired) && latest !== spec.version) {
    throw new ApiError(409, 'Phiên bản yêu cầu đơn hàng đã thay đổi. Cần đối soát cấp phát đã xuất trước khi xác nhận.');
  }
  for (const line of actual) {
    const extra = line.grams - (planned.get(line.lot_id) ?? 0);
    if (run.current_version && extra <= 0) continue;
    const issuedMatch = !run.current_version ? issued.find(input => input.lot_id === line.lot_id)?.match_id : null;
    const matchId = line.match_id ?? issuedMatch;
    const { lot } = await verifyActualLot(db, actor, allocation.order_id, line.lot_id, spec, matchId);
    if (!matchId || lot.qc_id !== line.qc_id || lot.release_id !== line.release_id || lot.origin !== line.origin || lot.received_on !== line.received_on) {
      throw new ApiError(409, `${lot.code}: bằng chứng đã thay đổi. Từ chối đề nghị này và ghi lại sử dụng thực tế.`);
    }
    if (extra > 0) {
      if (extra > lot.available_grams - lot.reserved_grams) throw new ApiError(409, `${lot.code}: không đủ tồn kho để xuất bổ sung.`);
      await movement(db, actor, id, { lot_id: line.lot_id, grams: extra }, 'EXTRA_ISSUE', reason);
    }
  }
  for (const previous of booked) {
    const returned = previous.grams - (current.get(previous.lot_id) ?? 0);
    if (returned > 0) await movement(db, actor, id, { lot_id: previous.lot_id, grams: returned }, 'RETURN', reason);
  }
  const now = new Date().toISOString();
  await db.batch([
    statement(db, "UPDATE assurance_run_versions SET status='CONFIRMED',decided_by=?,decided_at=? WHERE run_id=? AND version=?", actor.id, now, id, version),
    statement(db, 'UPDATE assurance_runs SET current_version=? WHERE organization_id=? AND id=?', version, actor.organization_id, id),
    audit(db, actor, 'production', id, 'ACTUAL_CONFIRMED', { version: run.current_version, booked }, { version, inputs: actual, reason }),
  ]);
}

export async function submitActual(db: Database, actor: BusinessActor, id: string, data: JsonObject) {
  permit(actor, 'OPERATOR');
  const detail = await productionDetail(db, actor, id);
  const code = businessCode(data.code);
  const name = str(data.name, 'Tên thành phẩm', 150);
  const produced = date(data.date);
  const finished = grams(data.weight);
  const inputs = parseAmounts(data.inputs);
  const reason = str(data.reason, 'Lý do và ghi chú sử dụng', 2000);
  const inputGrams = inputs.reduce((sum, line) => sum + line.grams, 0);
  if (finished > inputGrams) throw new ApiError(400, 'Khối lượng thành phẩm vượt quá nguyên liệu sử dụng.');
  const reportsBalance = data.loss_weight !== undefined || data.other_output_weight !== undefined;
  const loss = reportsBalance ? nonnegativeWeight(data.loss_weight) : null;
  const other = reportsBalance ? nonnegativeWeight(data.other_output_weight) : null;
  if (reportsBalance && finished + (loss ?? 0) + (other ?? 0) !== inputGrams) {
    throw new ApiError(400, 'Tổng thành phẩm, hao hụt và đầu ra khác phải bằng khối lượng nguyên liệu thực dùng.');
  }
  const currentVersion = detail.history[0]?.version ?? 0;
  if (data.expected_version !== currentVersion || detail.pending) throw new ApiError(409, 'Phiên bản sử dụng đã thay đổi hoặc đang chờ phê duyệt.');
  const booked = detail.run?.current_version ? detail.actual : detail.lines;
  const reported = new Map(inputs.map(line => [line.lot_id, line.grams]));
  const extraRequired = inputs.some(line => line.grams > (booked.find(previous => previous.lot_id === line.lot_id)?.grams ?? 0));
  if ((!detail.run?.current_version || extraRequired) && detail.current_spec_version !== detail.spec.version) {
    throw new ApiError(409, 'Phiên bản yêu cầu đơn hàng đã thay đổi. Cần đối soát cấp phát đã xuất trước khi xác nhận.');
  }
  const hasReturns = booked.some(line => (reported.get(line.lot_id) ?? 0) < line.grams);
  if (hasReturns && data.returns_confirmed !== true) throw new ApiError(400, 'Xác nhận lượng chênh lệch giảm đã được hoàn kho.');
  if (detail.run && detail.run.finished_code !== code) throw new ApiError(409, 'Mã lô thành phẩm đã được gán và cần giữ nguyên.');
  if (!detail.run) {
    if (await statement(db, 'SELECT 1 FROM assurance_runs WHERE organization_id=? AND finished_code=? UNION SELECT 1 FROM finished_lots WHERE organization_id=? AND code=?', actor.organization_id, code, actor.organization_id, code).first()) throw new ApiError(409, 'Mã lô thành phẩm đã tồn tại.');
    await statement(db, 'INSERT INTO assurance_runs(id,organization_id,finished_code) VALUES (?,?,?)', id, actor.organization_id, code).run();
  }
  const version = currentVersion + 1;
  const changed = !!detail.run?.current_version || detail.lines.length !== inputs.length || inputs.some((line, index) => detail.lines[index].lot_id !== line.lot_id || detail.lines[index].grams !== line.grams);
  const rows = [];
  for (const line of inputs) {
    const previous = detail.actual.find(input => input.lot_id === line.lot_id);
    let evidence: Pick<ActualInput, 'code' | 'origin' | 'received_on' | 'qc_id' | 'release_id' | 'match_id'>;
    if (previous && previous.grams >= line.grams) {
      evidence = previous;
    } else {
      const issuedMatch = detail.run?.current_version ? null : detail.lines.find(input => input.lot_id === line.lot_id)?.match_id;
      const { lot, match } = await verifyActualLot(db, actor, detail.allocation.order_id, line.lot_id, detail.spec, issuedMatch);
      evidence = { ...lot, match_id: match.id };
    }
    if (produced < evidence.received_on) throw new ApiError(400, `${evidence.code}: ngày sản xuất phải từ ngày tiếp nhận nguyên liệu trở đi.`);
    rows.push(statement(db, 'INSERT INTO assurance_actual_inputs(run_id,version,lot_id,grams,origin,received_on,qc_id,release_id,match_id) VALUES (?,?,?,?,?,?,?,?,?)', id, version, line.lot_id, line.grams, evidence.origin, evidence.received_on, evidence.qc_id, evidence.release_id, evidence.match_id));
  }
  await db.batch([
    statement(db, "INSERT INTO assurance_run_versions(run_id,version,status,product_name,produced_on,finished_grams,loss_grams,other_output_grams,reason,created_by) VALUES (?,?,'PENDING',?,?,?,?,?,?,?)", id, version, name, produced, finished, loss, other, reason, actor.id),
    ...rows,
    audit(db, actor, 'production', id, 'ACTUAL_RECORDED', null, { version, inputs, code, name, produced, finished, loss, other, reason, returns_confirmed: hasReturns }),
  ]);
  if (!changed) await reconcile(db, actor, id, version, reason);
  return { id, version, status: changed ? 'PENDING' : 'CONFIRMED' };
}

function nonnegativeWeight(value: unknown) {
  if (value === undefined || value === null || value === '' || value === 0 || typeof value === 'string' && /^0+(?:\.0{1,3})?$/.test(value)) return 0;
  return grams(value);
}

export async function reviewActual(db: Database, actor: BusinessActor, id: string, action: 'approve' | 'reject', data: JsonObject) {
  permit(actor, 'ALLOCATION_APPROVER');
  const detail = await productionDetail(db, actor, id);
  const status = action === 'approve' ? 'CONFIRMED' : 'REJECTED';
  const version = detail.history.find(row => row.version === data.version);
  if (version?.status === status) return { id, status };
  if (!version || version.status !== 'PENDING') throw new ApiError(409, 'Phiên bản đang chờ duyệt đã thay đổi.');
  if (version.created_by === actor.id) throw new ApiError(403, 'Phải có người khác phê duyệt điều chỉnh.');
  if (action === 'approve') {
    const reason = data.reason === undefined ? version.reason : str(data.reason, 'Kết luận đối soát', 2000);
    await reconcile(db, actor, id, version.version, reason);
  } else {
    const reason = str(data.reason, 'Lý do từ chối', 2000);
    await db.batch([
      statement(db, "UPDATE assurance_run_versions SET status='REJECTED',decided_by=?,decided_at=? WHERE run_id=? AND version=?", actor.id, new Date().toISOString(), id, version.version),
      audit(db, actor, 'production', id, 'ACTUAL_REJECTED', null, { version: version.version, reason }),
    ]);
  }
  return { id, status };
}

export async function genealogy(db: Database, actor: BusinessActor, id: string) {
  const run = await findRun(db, actor, id);
  if (run?.current_version) return { run, inputs: await actualInputs(db, id, run.current_version), history: await versions(db, id), impacts: await impacts(db, id) };
  const lot = await scoped<{ id: string; code: string }>(db, actor, 'SELECT id,code FROM lots WHERE organization_id=? AND id=?', id);
  const outputs = await statement(db, `SELECT r.id,r.finished_code,v.product_name,v.produced_on,a.grams FROM assurance_actual_inputs a
    JOIN assurance_runs r ON r.id=a.run_id AND r.current_version=a.version JOIN assurance_run_versions v ON v.run_id=r.id AND v.version=a.version
    WHERE r.organization_id=? AND a.lot_id=? ORDER BY v.produced_on DESC`, actor.organization_id, id).all<{ id: string; finished_code: string; product_name: string; produced_on: string; grams: number }>();
  return { lot, outputs: outputs.results };
}

export async function reviewImpact(db: Database, actor: BusinessActor, id: string, decisionId: string, reasonValue: unknown) {
  permit(actor, 'QC');
  const result = await genealogy(db, actor, id);
  const impact = result.impacts?.find(row => row.decision_id === decisionId);
  if (!impact) throw new ApiError(404, 'Không tìm thấy cảnh báo ảnh hưởng.');
  if (impact.reviewed_at) return { ok: true };
  const reason = str(reasonValue, 'Kết luận đánh giá ảnh hưởng', 2000);
  await db.batch([
    statement(db, 'UPDATE assurance_impacts SET reviewed_by=?,reviewed_at=?,review_reason=? WHERE run_id=? AND decision_id=?', actor.id, new Date().toISOString(), reason, id, decisionId),
    audit(db, actor, 'production', id, 'HOLD_IMPACT_REVIEWED', null, { decision_id: decisionId, reason }),
  ]);
  return { ok: true };
}
