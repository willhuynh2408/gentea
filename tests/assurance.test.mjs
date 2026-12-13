import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@libsql/client';
import { readdirSync, readFileSync } from 'node:fs';
import { componentLoader } from './helpers/public-offline-harness.mjs';
import { provisionOrganization } from '../scripts/provision-organization.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import QRCode from 'qrcode';
import { crc32, deflateSync } from 'node:zlib';

async function fixture(t, demo = false) {
  const client = createClient({ url: 'file::memory:', intMode: 'number' });
  t.after(() => client.close());
  for (const file of readdirSync('drizzle').filter(name => name.endsWith('.sql')).sort()) {
    await client.executeMultiple(readFileSync(`drizzle/${file}`, 'utf8'));
  }
  const env = { TURSO_DATABASE_URL: 'libsql://qa.turso.io', TURSO_AUTH_TOKEN: 'test-token', BLOB_READ_WRITE_TOKEN: 'test-blob', ...(demo ? { GIU_ENVIRONMENT: 'test' } : {}) };
  const files = new Map();
  const { load } = componentLoader({
    globals: { process: { env }, Headers, AbortSignal, Uint8Array, ArrayBuffer, TextEncoder, TextDecoder, File, Blob },
    stubs: {
      '@libsql/client/http': { createClient: () => client },
      'next/navigation': { notFound() { throw new Error('PASSPORT_NOT_FOUND'); } },
      '@vercel/blob': {
        async put(key, bytes) { files.set(key, new Uint8Array(await bytes.arrayBuffer())); return { pathname: key }; },
        async get(key) { return files.has(key) ? { statusCode: 200, stream: new Response(files.get(key)).body } : null; },
        async del(key) { files.delete(key); },
      },
    },
  });
  const api = load('app/api/[...path]/route.ts');
  const cookies = new Map();
  const origin = 'https://assurance.example.test';
  async function call(actor, path, method = 'GET', payload, expected = 200) {
    const multipart = payload instanceof FormData;
    const request = new Request(`${origin}/api${path}`, {
      method, headers: { Origin: origin, Cookie: cookies.get(actor) ?? '', ...(!multipart && payload ? { 'Content-Type': 'application/json' } : {}) },
      body: multipart ? payload : payload === undefined ? undefined : JSON.stringify(payload),
    });
    const response = await api[method](request);
    const isImage = response.headers.get('content-type') === 'image/png';
    const text = isImage ? await response.arrayBuffer() : await response.text();
    assert.ok([expected].flat().includes(response.status), `${actor} ${method} ${path}: ${response.status} ${text}`);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    const cookie = response.headers.get('set-cookie');
    if (cookie) cookies.set(actor, cookie.split(';')[0]);
    return isImage || response.headers.get('content-type')?.includes('image/svg+xml') ? text : JSON.parse(text);
  }
  const password = 'Assurance-example-password';
  const team = await provisionOrganization(client, { name: 'QA Administrator', organization: 'Isolated QA', email: 'admin@example.test', password }, 'test');
  await provisionOrganization(client, { name: 'Other administrator', organization: 'Other QA', email: 'foreign@example.test', password }, 'test');
  await call('admin', '/auth/login', 'POST', { email: 'admin@example.test', password });
  await call('foreign', '/auth/login', 'POST', { email: 'foreign@example.test', password });
  const users = {};
  for (const [name, role] of [['qc', 'QC'], ['operator', 'OPERATOR'], ['reviewer', 'OPERATOR']]) {
    users[name] = await call('admin', '/users', 'POST', { name, role, roles: [role], email: `${name}@example.test`, password }, 201);
    await call(name, '/auth/login', 'POST', { email: `${name}@example.test`, password });
  }
  return { call, client, users, load, origin, organizationId: team.organizationId };
}

const lotInput = { code: 'QA-LOT', tea_type: 'Trà xanh', supplier: 'Private supplier', origin: 'Vùng thử nghiệm', received_at: '2026-12-11', weight: '500' };
const qcInput = { moisture: '6', sensory: true, contaminants: true, note: 'Test fixture only' };

function pngChunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const chunk = Buffer.alloc(data.length + 12);
  chunk.writeUInt32BE(data.length);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), data.length + 8);
  return chunk;
}

function fixtureImage() {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header), pngChunk('tEXt', Buffer.from('Comment\0INTERNAL-QA-METADATA')),
    pngChunk('IDAT', deflateSync(Buffer.from([0, 48, 89, 60]))), pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

test('Business intake shares the existing lot, keeps evidence requests and requires explicit QC authority', async t => {
  const { call, client } = await fixture(t);
  await call('anonymous', '/business', 'GET', undefined, 401);
  const lot = await call('operator', '/business/lots', 'POST', lotInput, 201);
  const path = `/business/lots/${lot.id}`;
  assert.equal((await call('operator', path)).lot.code, lotInput.code);
  assert.equal((await call('operator', '/state')).lots[0].id, lot.id);
  await call('foreign', path, 'GET', undefined, 404);
  await call('admin', `${path}/qc`, 'POST', qcInput, 403);
  await call('qc', `${path}/decision`, 'POST', { decision: 'RELEASED', reason: 'Incomplete' }, 409);
  const request = await call('qc', `${path}/evidence`, 'POST', { kind: 'SOURCE', reason: 'Hồ sơ nguồn gốc' }, 201);
  assert.equal((await call('operator', path)).requests[0].id, request.id);
  await call('qc', `${path}/decision`, 'POST', { decision: 'BLOCKED', reason: 'Chờ hồ sơ' });
  assert.equal((await call('qc', path)).lot.release_status, 'BLOCKED');
  assert.equal((await client.execute("SELECT count(*) n FROM audit_logs WHERE entity_type='lot'")).rows[0].n > 2, true);
});

async function readyFixture(t, demo = false) {
  const context = await fixture(t, demo);
  const { call, users } = context;
  await call('admin', '/settings', 'PATCH', { name: 'Isolated QA', moisture_max: 8, required_document_types: ['SOURCE'], criteria: [] });
  for (const permission of ['BRAND', 'ALLOCATION_APPROVER']) {
    await call('admin', `/business/access/${users.reviewer.id}`, 'POST', { permission, enabled: true });
  }
  if (demo) await context.client.execute({ sql: 'UPDATE organizations SET is_demo=1 WHERE id=?', args: [context.organizationId] });
  async function lot(code, origin = lotInput.origin) {
    const { id } = await call('operator', '/business/lots', 'POST', { ...lotInput, code, origin }, 201);
    const form = new FormData();
    form.set('file', new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), 'qa.pdf');
    form.set('document_type', 'SOURCE');
    const document = await call('operator', `/lots/${id}/documents`, 'POST', form, 201);
    await call('qc', `/documents/${document.id}/verify`, 'POST', {});
    await call('qc', `/business/lots/${id}/qc`, 'POST', qcInput, 201);
    await call('qc', `/business/lots/${id}/decision`, 'POST', { decision: 'RELEASED', reason: 'Isolated test fixture' });
    return id;
  }
  const spec = { weight: '400', criteria: [{ field: 'moisture', expected: '7' }] };
  async function order(code, version = spec) {
    return (await call('reviewer', '/business/orders', 'POST', { code, brand: 'Internal QA brand', ...version }, 201)).id;
  }
  return { ...context, lot, order, spec };
}

test('matching uses versioned criteria. Approval reserves stock atomically and HOLD blocks issue', async t => {
  const { call, lot, order, spec } = await readyFixture(t);
  const raw = await lot('QA-A');
  const first = await order('QA-A');
  const second = await order('QA-B');
  const mismatch = await order('QA-C', { ...spec, criteria: [{ field: 'moisture', expected: '5' }] });
  const evaluate = (id, lotId = raw) => call('operator', `/business/orders/${id}/evaluate`, 'POST', { lot_id: lotId });
  assert.equal((await evaluate(first)).outcome, 'MATCH');
  assert.equal((await evaluate(mismatch)).outcome, 'MISMATCH');
  await evaluate(second);
  const draft = (order_id, expected = 201) => call('operator', '/business/allocations', 'POST', { order_id, inputs: [{ lot_id: raw, weight: '400' }] }, expected);
  await draft(mismatch, 409);
  const a = await draft(first);
  const b = await draft(second);
  await call('operator', `/business/allocations/${a.id}/approve`, 'POST', { reason: 'Denied' }, 403);
  const claims = await Promise.all([a, b].map(row => call('reviewer', `/business/allocations/${row.id}/approve`, 'POST', { reason: 'Competing claim' }, [200, 409])));
  const winners = claims.filter(claim => claim.status === 'APPROVED');
  assert.equal(winners.length, 1);
  const winner = winners[0].id;
  const wait = winner === a.id ? b.id : a.id;
  await call('reviewer', `/business/allocations/${winner}/approve`, 'POST', { reason: 'Duplicate submission' });
  await call('reviewer', `/business/allocations/${winner}/cancel`, 'POST', { reason: 'Release reservation' });
  await call('reviewer', `/business/allocations/${wait}/approve`, 'POST', { reason: 'Stock restored' });
  await call('qc', `/business/lots/${raw}/decision`, 'POST', { decision: 'BLOCKED', reason: 'Deviation' });
  await call('operator', `/business/allocations/${wait}/issue`, 'POST', { reason: 'Invalid after HOLD' }, 409);
  const detail = await call('operator', `/business/lots/${raw}`);
  assert.equal(detail.lot.available_grams, 500000);
  assert.equal(detail.lot.reserved_grams, 400000);
});

test('missing measurements yield UNKNOWN and spec changes invalidate approval before issue', async t => {
  const { call, lot, order, spec } = await readyFixture(t);
  const raw = await lot('QA-SPEC-READY');
  const pending = await call('operator', '/business/lots', 'POST', { ...lotInput, code: 'QA-SPEC-PENDING' }, 201);
  const id = await order('QA-SPEC');
  const path = '/business/orders/' + id;
  assert.equal((await call('operator', path + '/evaluate', 'POST', { lot_id: pending.id })).outcome, 'UNKNOWN');
  await call('operator', path + '/evaluate', 'POST', { lot_id: raw });
  const proposed = await call('operator', '/business/allocations', 'POST', { order_id: id, inputs: [{ lot_id: raw, weight: '400' }] }, 201);
  await call('reviewer', '/business/allocations/' + proposed.id + '/approve', 'POST', { reason: 'Original request' });
  await call('reviewer', path, 'POST', { ...spec, expected_version: 1 }, 201);
  assert.equal((await call('operator', path)).candidates.find(lot => lot.id === raw).state, 'STALE');
  await call('operator', '/business/allocations/' + proposed.id + '/issue', 'POST', { reason: 'Stale request' }, 409);
});

test('actual blend after authorized reconciliation feeds a versioned public Passport', async t => {
  const { call, lot, order, spec, load, origin } = await readyFixture(t, true);
  assert.equal((await call('operator', '/business')).actor.is_demo, 1);
  const first = await lot('GL-001', 'Vùng A');
  const second = await lot('GL-003', 'Vùng B');
  const held = await lot('GL-002');
  await call('qc', `/business/lots/${held}/decision`, 'POST', { decision: 'BLOCKED', reason: 'Dữ liệu minh họa' });
  const unknown = await call('operator', '/business/lots', 'POST', { ...lotInput, code: 'GL-004' }, 201);
  const orderId = await order('QA-PASSPORT', { ...spec, weight: '700' });
  const orderPath = `/business/orders/${orderId}`;
  for (const lot_id of [first, second, held, unknown.id]) await call('operator', orderPath + '/evaluate', 'POST', { lot_id });
  const candidates = (await call('operator', orderPath)).candidates;
  assert.deepEqual(candidates.filter(row => row.eligible).map(row => row.code), ['GL-001', 'GL-003']);
  assert.equal(candidates.find(row => row.id === unknown.id).state, 'UNKNOWN');
  const items = (a, b) => [{ lot_id: first, weight: a }, { lot_id: second, weight: b }];
  const allocation = await call('operator', '/business/allocations', 'POST', { order_id: orderId, inputs: items('400', '300'), request_key: 'qa-issue' }, 201);
  await call('reviewer', `/business/allocations/${allocation.id}/approve`, 'POST', { reason: 'Checked' });
  for (let attempt = 0; attempt < 2; attempt++) await call('operator', `/business/allocations/${allocation.id}/issue`, 'POST', { reason: 'Warehouse handoff' });
  const run = `/business/production/${allocation.id}`;
  const usage = { code: 'TP-0387', name: 'Trà thử nghiệm', date: '2026-12-11', weight: '650', loss_weight: '50', inputs: items('390', '310'), reason: 'Verified weighed amounts', expected_version: 0, returns_confirmed: true };
  await call('operator', run, 'POST', { ...usage, returns_confirmed: false }, 400);
  const pending = await call('operator', run, 'POST', usage, 201);
  assert.equal(pending.status, 'PENDING');
  await call('operator', `${run}/approve`, 'POST', { version: pending.version }, 403);
  await call('reviewer', `${run}/approve`, 'POST', { version: pending.version });
  const genealogy = await call('operator', `/business/genealogy/${allocation.id}`);
  assert.deepEqual(genealogy.inputs.map(line => line.grams).sort(), [310000, 390000]);
  assert.equal((await call('operator', `/business/genealogy/${second}`)).outputs[0].id, allocation.id);
  assert.equal((await call('operator', `/business/lots/${first}`)).lot.available_grams, 110000);
  assert.equal((await call('operator', `/business/lots/${second}`)).lot.available_grams, 190000);
  const passport = await call('operator', '/business/passports', 'POST', { run_id: allocation.id, include_regions: true, include_journey: true }, 201);
  const internal = `/business/passports/${passport.id}`;
  const url = `/passport/${passport.public_id}`;
  const image = fixtureImage();
  const media = new FormData();
  media.set('file', new Blob([image], { type: 'image/png' }), 'fixture-only.png');
  media.set('alt', 'Ảnh kiểm thử');
  media.set('caption', 'Mẫu kiểm thử cô lập');
  media.set('credit', 'QA fixture');
  media.set('consent_ref', 'INTERNAL-QA-ASSET');
  const asset = await call('operator', internal + '/assets', 'POST', media, 201);
  await call('foreign', internal + '/assets/' + asset.id, 'GET', undefined, 404);
  await call('operator', internal, 'POST', { include_regions: true, include_journey: true, expected_version: 1, asset_id: asset.id }, 201);
  await call('anonymous', url, 'GET', undefined, 404);
  await call('anonymous', url + '/media?version=2', 'GET', undefined, 404);
  await call('foreign', internal, 'GET', undefined, 404);
  await call('operator', `${internal}/submit`, 'POST', { version: 2 });
  await call('operator', `${internal}/approve`, 'POST', { version: 2 }, 403);
  await call('reviewer', `${internal}/approve`, 'POST', { version: 2 });
  await call('reviewer', `${internal}/publish`, 'POST', { version: 2 });
  const published = await call('anonymous', url);
  assert.equal(published.demo, true);
  assert.deepEqual(published.origins.map(origin => origin.region).sort(), ['Vùng A', 'Vùng B']);
  assert.doesNotMatch(JSON.stringify(published), /Private supplier|moisture|required_grams|stock|available_grams|310000|390000|Internal QA brand/);
  assert.equal(published.image.alt, 'Ảnh kiểm thử');
  assert.doesNotMatch(JSON.stringify(published), /INTERNAL-QA-ASSET|fixture-only/);
  const publicImage = Buffer.from(await call('anonymous', url + '/media?version=2'));
  assert.ok(publicImage.length > 0 && publicImage.length < image.length);
  assert.doesNotMatch(publicImage.toString('ascii'), /INTERNAL-QA-METADATA/);
  const { default: renderPassport } = load('app/passport/[publicId]/page.tsx');
  const params = Promise.resolve({ publicId: passport.public_id });
  const html = renderToStaticMarkup(await renderPassport({ params }));
  assert.match(html, /DỮ LIỆU MINH HỌA/);
  assert.match(html, /Trà thử nghiệm/);
  assert.match(html, /Vùng A/);
  assert.doesNotMatch(html, /Private supplier|moisture|required_grams|available_grams|Internal QA brand/);
  assert.equal(await call('anonymous', url + '/qr'), await QRCode.toString(origin + url, { type: 'svg', width: 320, margin: 4 }));
  await call('operator', internal, 'POST', { include_regions: false, include_journey: false, expected_version: 2 }, 201);
  await call('reviewer', `${internal}/publish`, 'POST', { version: 3 }, 409);
  assert.deepEqual(await call('anonymous', url), published);
  await call('reviewer', `${internal}/revoke`, 'POST', { version: 2, reason: 'QA revocation' });
  await call('anonymous', url, 'GET', undefined, 404);
  await call('anonymous', url + '/media?version=2', 'GET', undefined, 404);
  await assert.rejects(renderPassport({ params }), /PASSPORT_NOT_FOUND/);
  await call('operator', `${internal}/submit`, 'POST', { version: 3 });
  await call('reviewer', `${internal}/approve`, 'POST', { version: 3 });
  await call('reviewer', `${internal}/publish`, 'POST', { version: 3 });
  const revision = await call('operator', run, 'POST', { ...usage, inputs: items('395', '305'), expected_version: 1 }, 201);
  await call('reviewer', `${run}/approve`, 'POST', { version: revision.version });
  const corrected = await call('operator', `/business/genealogy/${allocation.id}`);
  assert.deepEqual(corrected.inputs.map(line => line.grams).sort(), [305000, 395000]);
  assert.equal(corrected.history.filter(row => row.status === 'CONFIRMED').length, 2);
  await call('anonymous', url, 'GET', undefined, 404);
  await call('qc', `/business/lots/${second}/decision`, 'POST', { decision: 'BLOCKED', reason: 'Impact fixture' });
  assert.equal((await call('operator', `/business/genealogy/${allocation.id}`)).impacts.length, 1);
});
