import type { Database, DocumentBucket } from './storage';
import type { JsonObject } from './types';
import QRCode from 'qrcode';
import { ApiError, audit, json, statement, str } from './server';
import { permit, recordId, scoped, type BusinessActor } from './assurance-access';
import { genealogy } from './assurance-production';
import { httpsUrl, passportOrigin, publicCode, type PassportProjection, type PublicPassport } from './passport-public';
import { listPassportAssets, mediaResponse, publicText, type PassportAsset } from './assurance-passport-media';

type Passport = { id: string; run_id: string; public_id: string; finished_code: string; published_version: number | null; published_at: string | null; revoked_at: string | null };
type VersionRow = { version: number; status: 'DRAFT' | 'IN_REVIEW' | 'APPROVED'; run_version: number; asset_id: string | null; consent_ref: string | null; projection: string; created_at: string; approved_at: string | null; returned_reason: string | null };
const query = `SELECT p.id,p.run_id,p.public_id,r.finished_code,p.published_version,p.published_at,p.revoked_at
  FROM assurance_passports p JOIN assurance_runs r ON r.id=p.run_id WHERE p.organization_id=?`;

function publicProjection(encoded: string): PassportProjection {
  const { title, finishedLot, teaType, origins, journey, storyTitle, story, culture, brand } = JSON.parse(encoded) as PassportProjection;
  const website = brand?.website && httpsUrl(brand.website);
  return {
    title, ...(finishedLot ? { finishedLot } : {}), ...(teaType ? { teaType } : {}),
    origins: origins.map(({ region }) => ({ region })),
    journey: journey.map(({ date, event, region }) => ({ date, event, ...(region ? { region } : {}) })),
    ...(story ? { story, ...(storyTitle ? { storyTitle } : {}) } : {}), ...(culture ? { culture } : {}),
    ...(brand?.name ? {
      brand: { name: brand.name, ...(brand.description ? { description: brand.description } : {}), ...(website ? { website } : {}) },
    } : {}),
  };
}

function imageProjection({ width, height, alt, caption, credit }: Pick<PassportAsset, 'width' | 'height' | 'alt' | 'caption' | 'credit'>, src: string) {
  return { width, height, alt, caption, credit, src };
}

export async function passportDetail(db: Database, actor: BusinessActor, id: string) {
  const passport = await scoped<Passport>(db, actor, `${query} AND p.id=?`, id);
  const versions = await statement(db, `SELECT v.version,v.status,v.run_version,v.asset_id,v.consent_ref,v.projection,v.created_at,v.approved_at,
    (SELECT json_extract(a.new_value,'$.reason') FROM audit_logs a WHERE a.organization_id=? AND a.entity_type='passport'
      AND a.entity_id=v.passport_id AND a.action='PASSPORT_RETURNED_FOR_EDITS' AND json_extract(a.new_value,'$.version')=v.version
      ORDER BY a.created_at DESC LIMIT 1) AS returned_reason
    FROM assurance_passport_versions v WHERE v.passport_id=? ORDER BY v.version DESC`, actor.organization_id, id).all<VersionRow>();
  const assets = await listPassportAssets(db, id);
  const images = new Map(assets.map(asset => [asset.id, asset]));
  const trace = await genealogy(db, actor, passport.run_id);
  const publicUrl = passportOrigin(process.env.GIU_PUBLIC_ORIGIN ?? '') + '/passport/' + passport.public_id;
  return { passport, publicUrl, versions: versions.results.map(row => {
    const projection = publicProjection(row.projection);
    const asset = row.asset_id ? images.get(row.asset_id) : undefined;
    if (asset) projection.image = imageProjection(asset, '/api/business/passports/' + id + '/assets/' + asset.id);
    return { ...row, projection };
  }), assets, source: trace.run, impacts: trace.impacts ?? [] };
}

export async function listPassports(db: Database, actor: BusinessActor) {
  const rows = await statement(db, `${query} ORDER BY r.finished_code`, actor.organization_id).all<Passport>();
  const finished = await statement(db, `SELECT r.id,r.finished_code,v.product_name FROM assurance_runs r
    JOIN assurance_run_versions v ON v.run_id=r.id AND v.version=r.current_version
    WHERE r.organization_id=? AND NOT EXISTS(SELECT 1 FROM assurance_passports p WHERE p.run_id=r.id) ORDER BY r.finished_code`, actor.organization_id).all<{ id: string; finished_code: string; product_name: string }>();
  const versions = await statement(db, `SELECT v.passport_id,v.version,v.status,v.created_at FROM assurance_passport_versions v JOIN assurance_passports p ON p.id=v.passport_id
    WHERE p.organization_id=? AND v.version=(SELECT max(version) FROM assurance_passport_versions WHERE passport_id=p.id)`, actor.organization_id).all<{ passport_id: string; version: number; status: VersionRow['status']; created_at: string }>();
  const byId = new Map(versions.results.map(version => [version.passport_id, version]));
  return { passports: rows.results.map(row => ({ ...row, latest: byId.get(row.id) })), finished: finished.results };
}

export async function draftPassport(db: Database, actor: BusinessActor, id: string, data: JsonObject) {
  if (!actor.permissions.includes('BRAND')) permit(actor, 'OPERATOR');
  const detail = id ? await passportDetail(db, actor, id) : null;
  const runId = detail?.passport.run_id ?? recordId(data.run_id);
  const trace = await genealogy(db, actor, runId);
  if (!trace.run?.current_version || !trace.inputs || !trace.history) throw new ApiError(409, 'Chỉ soạn Passport sau khi xác nhận sử dụng thực tế.');
  if (detail && detail.versions[0]?.version !== data.expected_version) throw new ApiError(409, 'Phiên bản Passport đã thay đổi.');
  if (typeof data.include_regions !== 'boolean' || typeof data.include_journey !== 'boolean') throw new ApiError(400, 'Chọn rõ các trường công khai.');
  const story = publicText(data.story, 'Câu chuyện người làm trà', 2400);
  const storyTitle = publicText(data.story_title, 'Tiêu đề câu chuyện', 150);
  if (storyTitle && !story) throw new ApiError(400, 'Nhập nội dung khi đã đặt tiêu đề câu chuyện.');
  const culture = publicText(data.culture, 'Văn hóa vùng trà', 2400);
  const consent = story || culture ? str(data.consent_ref, 'Tham chiếu đồng thuận', 200) : null;
  const teaType = publicText(data.tea_type, 'Loại trà công khai', 100);
  const brandName = publicText(data.brand_name, 'Tên thương hiệu công khai', 150);
  const brandDescription = publicText(data.brand_description, 'Giới thiệu thương hiệu', 1200);
  const brandWebsite = data.brand_website === undefined || data.brand_website === '' ? '' : httpsUrl(str(data.brand_website, 'Website chính thức', 500));
  if (data.brand_website && !brandWebsite) throw new ApiError(400, 'Website thương hiệu phải là liên kết HTTPS hợp lệ.');
  if (!brandName && (brandDescription || brandWebsite)) throw new ApiError(400, 'Nhập tên thương hiệu trước khi thêm giới thiệu hoặc website.');
  if (data.include_finished_lot !== undefined && typeof data.include_finished_lot !== 'boolean') throw new ApiError(400, 'Chọn rõ có công bố mã lô thành phẩm hay không.');
  const includeFinishedLot = data.include_finished_lot ?? !!detail?.versions[0]?.projection.finishedLot;
  const asset = data.asset_id ? detail?.assets.find(row => row.id === recordId(data.asset_id)) : undefined;
  if (data.asset_id && !asset) throw new ApiError(404, 'Ảnh không thuộc hồ sơ Passport này.');
  const confirmed = trace.history.find(version => version.version === trace.run?.current_version)!;
  const regions = data.include_regions ? [...new Set(trace.inputs.map(line => publicText(line.origin, 'Vùng nguyên liệu', 200)))].sort((a, b) => a.localeCompare(b, 'vi')) : [];
  const received = new Map<string, { date: string; event: 'RECEIVED'; region?: string }>();
  for (const line of trace.inputs) {
    const region = data.include_regions ? line.origin : undefined;
    received.set(`${line.received_on}:${region ?? ''}`, { date: line.received_on, event: 'RECEIVED', ...(region ? { region } : {}) });
  }
  const journey: PassportProjection['journey'] = data.include_journey ? [...received.values(), { date: confirmed.produced_on, event: 'PRODUCED' }] : [];
  journey.sort((a, b) => a.date.localeCompare(b.date));
  const projection: PassportProjection = {
    title: publicText(confirmed.product_name, 'Tên thành phẩm', 150),
    ...(includeFinishedLot ? { finishedLot: trace.run.finished_code } : {}), ...(teaType ? { teaType } : {}),
    origins: regions.map(region => ({ region })), journey,
    ...(story ? { story, ...(storyTitle ? { storyTitle } : {}) } : {}), ...(culture ? { culture } : {}),
    ...(brandName ? {
      brand: { name: brandName, ...(brandDescription ? { description: brandDescription } : {}), ...(brandWebsite ? { website: brandWebsite } : {}) },
    } : {}),
  };
  const passportId = id || crypto.randomUUID();
  const publicId = detail?.passport.public_id ?? crypto.randomUUID().replaceAll('-', '');
  const version = (detail?.versions[0]?.version ?? 0) + 1;
  if (!detail) {
    if (await statement(db, 'SELECT 1 FROM assurance_passports WHERE run_id=?', runId).first()) throw new ApiError(409, 'Lô thành phẩm này đã có Passport.');
    await statement(db, 'INSERT INTO assurance_passports(id,organization_id,run_id,public_id) VALUES (?,?,?,?)', passportId, actor.organization_id, runId, publicId).run();
  }
  await db.batch([
    statement(db, "INSERT INTO assurance_passport_versions(passport_id,version,run_version,status,projection,consent_ref,created_by,asset_id) VALUES (?,?,?,'DRAFT',?,?,?,?)", passportId, version, trace.run.current_version, JSON.stringify(projection), consent, actor.id, asset?.id ?? null),
    audit(db, actor, 'passport', passportId, 'PASSPORT_DRAFTED', null, { version, run_version: trace.run.current_version, consent_ref: consent, asset_id: asset?.id ?? null }),
  ]);
  return { id: passportId, version, public_id: publicId };
}

export async function changePassport(db: Database, actor: BusinessActor, id: string, action: 'submit' | 'approve' | 'publish' | 'revoke' | 'return', data: JsonObject) {
  if (action !== 'submit' || !actor.permissions.includes('BRAND')) permit(actor, action === 'submit' ? 'OPERATOR' : 'BRAND');
  const detail = await passportDetail(db, actor, id);
  const { passport, source } = detail;
  const version = detail.versions.find(row => row.version === data.version);
  const now = new Date().toISOString();
  if (!version) throw new ApiError(409, 'Phiên bản Passport không tồn tại hoặc đã thay đổi.');
  if (action === 'revoke') {
    if (passport.published_version !== version.version) throw new ApiError(409, 'Phiên bản này hiện không được công bố.');
    const reason = str(data.reason, 'Lý do thu hồi', 2000);
    await db.batch([
      statement(db, 'UPDATE assurance_passports SET published_version=NULL,revoked_at=? WHERE organization_id=? AND id=?', now, actor.organization_id, id),
      audit(db, actor, 'passport', id, 'PASSPORT_REVOKED', { version: passport.published_version }, { reason }),
    ]);
    return { id };
  }
  if (action === 'return') {
    if (detail.versions[0].version !== version.version || version.status !== 'IN_REVIEW') throw new ApiError(409, 'Chỉ có thể yêu cầu chỉnh sửa phiên bản hiện đang chờ duyệt.');
    const reason = str(data.reason, 'Lý do yêu cầu chỉnh sửa', 2000);
    await db.batch([
      statement(db, "UPDATE assurance_passport_versions SET status='DRAFT' WHERE passport_id=? AND version=?", id, version.version),
      audit(db, actor, 'passport', id, 'PASSPORT_RETURNED_FOR_EDITS', { version: version.version, status: version.status }, { version: version.version, status: 'DRAFT', reason }),
    ]);
    return { id };
  }
  if (detail.versions[0].version !== version.version || version.run_version !== source?.current_version || detail.impacts.some(impact => !impact.reviewed_at || impact.created_at > version.created_at)) throw new ApiError(409, 'Hồ sơ nguồn đã thay đổi hoặc còn cảnh báo chưa xử lý. Hãy soạn phiên bản mới.');
  if (action === 'publish' && passport.published_version === version.version || action === 'approve' && version.status === 'APPROVED' || action === 'submit' && version.status === 'IN_REVIEW') return { id };
  if (action === 'publish' && (version.status !== 'APPROVED' || passport.revoked_at && passport.revoked_at >= (version.approved_at ?? ''))) throw new ApiError(409, 'Cần phê duyệt phiên bản mới trước khi công bố.');
  if (action === 'submit' && version.returned_reason) throw new ApiError(409, 'Hãy lưu phiên bản chỉnh sửa mới trước khi gửi duyệt lại.');
  if (action === 'approve' && version.status !== 'IN_REVIEW' || action === 'submit' && version.status !== 'DRAFT') throw new ApiError(409, 'Hãy gửi phiên bản để duyệt trước khi phê duyệt.');
  const change = action === 'publish'
    ? statement(db, 'UPDATE assurance_passports SET published_version=?,published_at=?,revoked_at=NULL WHERE organization_id=? AND id=?', version.version, now, actor.organization_id, id)
    : action === 'submit'
      ? statement(db, "UPDATE assurance_passport_versions SET status='IN_REVIEW' WHERE passport_id=? AND version=?", id, version.version)
      : statement(db, "UPDATE assurance_passport_versions SET status='APPROVED',approved_by=?,approved_at=? WHERE passport_id=? AND version=?", actor.id, now, id, version.version);
  await db.batch([change, audit(db, actor, 'passport', id, `PASSPORT_${action.toUpperCase()}`, { version: passport.published_version, status: version.status }, { version: version.version, run_version: version.run_version })]);
  return { id };
}

type PublicRow = Pick<PassportAsset, 'width' | 'height' | 'alt' | 'caption' | 'credit'> & {
  projection: string; published_at: string; version: number; is_demo: number; storage_key: string | null;
};

async function publishedRow(db: Database, code: string, allowTestData: boolean) {
  if (!code) return null;
  return statement(db, `SELECT v.projection,p.published_at,o.is_demo,v.version,a.storage_key,a.width,a.height,a.alt,a.caption,a.credit FROM assurance_passports p
    JOIN organizations o ON o.id=p.organization_id JOIN assurance_passport_versions v ON v.passport_id=p.id AND v.version=p.published_version
    JOIN assurance_runs r ON r.id=p.run_id AND r.current_version=v.run_version
    LEFT JOIN assurance_passport_assets a ON a.id=v.asset_id AND a.passport_id=p.id
    WHERE p.public_id=? AND v.status='APPROVED' AND p.published_at IS NOT NULL AND p.revoked_at IS NULL AND (o.is_demo=0 OR ?=1)
    AND NOT EXISTS(SELECT 1 FROM assurance_impacts i WHERE i.run_id=r.id AND i.reviewed_at IS NULL)`, code, allowTestData ? 1 : 0).first<PublicRow>();
}

function publicPassport(row: PublicRow, code: string): PublicPassport {
  const image = row.storage_key ? imageProjection(row, '/api/passport/' + code + '/media?version=' + row.version) : undefined;
  return { ...publicProjection(row.projection), ...(image ? { image } : {}), publishedAt: row.published_at, ...(row.is_demo ? { demo: true } : {}) };
}

export async function publishedPassport(db: Database, value: string, allowTestData = false): Promise<PublicPassport | null> {
  const code = publicCode(value);
  const row = await publishedRow(db, code, allowTestData);
  return row ? publicPassport(row, code) : null;
}

export async function publicPassportApi(db: Database, request: Request, parts: string[], allowTestData: boolean, bucket?: DocumentBucket) {
  const [, value, action, ...extra] = parts;
  if (request.method !== 'GET' || !value || extra.length || action && action !== 'qr' && action !== 'media') throw new ApiError(404, 'Hồ sơ Tea Passport hiện không khả dụng.');
  const code = publicCode(value);
  const row = await publishedRow(db, code, allowTestData);
  if (!row) throw new ApiError(404, 'Hồ sơ Tea Passport hiện không khả dụng.');
  if (!action) return json(publicPassport(row, code));
  if (action === 'media') {
    const version = new URL(request.url).searchParams.get('version');
    if (!row.storage_key || version !== String(row.version)) throw new ApiError(404, 'Ảnh Passport hiện không khả dụng.');
    return mediaResponse(bucket, row.storage_key, async () => (await publishedRow(db, code, allowTestData))?.version === row.version);
  }
  const configuredOrigin = process.env.GIU_PUBLIC_ORIGIN;
  const origin = configuredOrigin && passportOrigin(configuredOrigin);
  if (configuredOrigin && !origin) throw new ApiError(503, 'Địa chỉ công bố hộ chiếu chưa được cấu hình đúng.');
  const svg = await QRCode.toString(new URL('/passport/' + code, origin || request.url).href, { type: 'svg', width: 320, margin: 4 });
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } });
}
