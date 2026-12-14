import { crc32 } from 'node:zlib';
import { Buffer } from 'node:buffer';
import type { Database, DocumentBucket } from './storage';
import { ApiError, audit, limitedBytes, statement, str } from './server';
import { permit, scoped, type BusinessActor } from './assurance-access';

const limit = 2 * 1024 * 1024;
const signature = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
const essential = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']);
const badImage = () => new ApiError(400, 'Chọn ảnh PNG hợp lệ, tối đa 2 MB và 3200 × 3200 px.');

function cleanPng(bytes: Uint8Array<ArrayBuffer>) {
  if (bytes.length < 45 || bytes.length > limit || !signature.every((byte, index) => bytes[index] === byte)) throw badImage();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts = [signature];
  let width = 0;
  let height = 0;
  let hasData = false;
  let offset = signature.length;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const payload = offset + 8;
    const checksum = payload + length;
    const end = checksum + 4;
    if (end > bytes.length || view.getUint32(checksum) !== crc32(bytes.subarray(offset + 4, checksum))) throw badImage();
    const kind = String.fromCharCode(...bytes.subarray(offset + 4, payload));
    if (!/^[A-Za-z]{4}$/.test(kind)) throw badImage();
    if (!width && kind !== 'IHDR') throw badImage();
    if (kind === 'IHDR') {
      if (width || length !== 13) throw badImage();
      width = view.getUint32(payload);
      height = view.getUint32(payload + 4);
      if (!width || !height || width > 3200 || height > 3200) throw badImage();
    }
    if (kind === 'IDAT') hasData ||= length > 0;
    if (essential.has(kind)) parts.push(bytes.subarray(offset, end));
    else if (kind.charAt(0) === kind.charAt(0).toUpperCase()) throw badImage();
    if (kind === 'IEND') {
      if (!hasData || length !== 0 || end !== bytes.length) throw badImage();
      return { image: new Uint8Array(Buffer.concat(parts)), width, height };
    }
    offset = end;
  }
  throw badImage();
}

export function publicText(input: unknown, label: string, max: number) {
  if (input === undefined || input === '') return '';
  const value = str(input, label, max);
  if (/https?:\/\/|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:^|[^\d])(?:\+?84|0)[ .()-]*[2-9](?:[ .()-]*\d){7,9}(?:$|[^\d])/i.test(value)) {
    throw new ApiError(400, 'Nội dung công khai cần bỏ thông tin liên hệ và đường dẫn cá nhân.');
  }
  return value;
}

export type PassportAsset = { id: string; width: number; height: number; alt: string; caption: string; credit: string; consent_ref: string };
type StoredAsset = PassportAsset & { storage_key: string };
const assetFields = 'a.id,a.width,a.height,a.alt,a.caption,a.credit,a.consent_ref';

export async function listPassportAssets(db: Database, passportId: string) {
  return (await statement(db, 'SELECT ' + assetFields + ' FROM assurance_passport_assets a WHERE a.passport_id=? ORDER BY a.rowid DESC', passportId).all<PassportAsset>()).results;
}

async function ownPassport(db: Database, actor: BusinessActor, passportId: string) {
  return scoped(db, actor, 'SELECT id FROM assurance_passports WHERE organization_id=? AND id=?', passportId);
}

function mediaEditor(actor: BusinessActor) {
  if (!actor.permissions.includes('BRAND')) permit(actor, 'OPERATOR');
}

export async function uploadPassportAsset(db: Database, bucket: DocumentBucket | undefined, actor: BusinessActor, passportId: string, request: Request, getFreshActor: (tx: Database) => Promise<BusinessActor>) {
  mediaEditor(actor);
  await ownPassport(db, actor, passportId);
  if (!bucket || !db.atomic) throw new ApiError(503, 'Kho ảnh Passport chưa được cấu hình.');
  const bytes = await limitedBytes(request, limit + 16384);
  let form: FormData;
  try { form = await new Response(bytes, { headers: request.headers }).formData(); }
  catch { throw badImage(); }
  const file = form.get('file');
  if (!(file instanceof File) || file.type !== 'image/png' || file.size > limit) throw badImage();
  const { image, width, height } = cleanPng(new Uint8Array(await file.arrayBuffer()));
  const alt = publicText(str(form.get('alt'), 'Mô tả ảnh', 200), 'Mô tả ảnh', 200);
  const caption = publicText(str(form.get('caption'), 'Chú thích ảnh', 300), 'Chú thích ảnh', 300);
  const credit = publicText(str(form.get('credit'), 'Nguồn ảnh', 150), 'Nguồn ảnh', 150);
  const consent = str(form.get('consent_ref'), 'Tham chiếu đồng thuận ảnh', 200);
  const id = crypto.randomUUID();
  const key = [actor.organization_id, 'passport', passportId, id].join('/');
  await bucket.put(key, image, { httpMetadata: { contentType: 'image/png' } });
  try {
    await db.atomic(async tx => {
      const current = await getFreshActor(tx);
      mediaEditor(current);
      await ownPassport(tx, current, passportId);
      await tx.batch([
        statement(tx, 'INSERT INTO assurance_passport_assets(id,passport_id,storage_key,width,height,alt,caption,credit,consent_ref,uploaded_by) VALUES (?,?,?,?,?,?,?,?,?,?)', id, passportId, key, width, height, alt, caption, credit, consent, current.id),
        audit(tx, current, 'passport', passportId, 'PASSPORT_ASSET_UPLOADED', null, { id, width, height, consent_ref: consent }),
      ]);
    });
  } catch (error) {
    const certain = error instanceof ApiError && [401,403,404].includes(error.status)
      || error && typeof error === 'object' && 'confirmedRollback' in error && error.confirmedRollback === true;
    if (certain) await bucket.delete(key).catch(() => {});
    throw error;
  }
  return { id };
}

export async function mediaResponse(bucket: DocumentBucket | undefined, key: string, check?: () => Promise<boolean>) {
  if (!bucket) throw new ApiError(503, 'Kho ảnh Passport chưa được cấu hình.');
  const asset = await bucket.get(key);
  if (!asset || check && !await check()) {
    if (asset) await asset.body.cancel();
    throw new ApiError(404, 'Ảnh Passport hiện không khả dụng.');
  }
  return new Response(asset.body, { headers: {
    'Content-Type': 'image/png', 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
  } });
}

export async function privatePassportAsset(db: Database, bucket: DocumentBucket | undefined, actor: BusinessActor, passportId: string, assetId: string) {
  await ownPassport(db, actor, passportId);
  const asset = await statement(db, 'SELECT ' + assetFields + ',a.storage_key FROM assurance_passport_assets a WHERE a.passport_id=? AND a.id=?', passportId, assetId).first<StoredAsset>();
  if (!asset) throw new ApiError(404, 'Ảnh Passport hiện không khả dụng.');
  return mediaResponse(bucket, asset.storage_key);
}
