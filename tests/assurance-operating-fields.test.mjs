import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createClient } from '@libsql/client';
import { componentLoader } from './helpers/public-offline-harness.mjs';

const origin = 'https://operating-fields.example.test';
const intake = { tea_type: 'Trà xanh', supplier: 'Sample supplier', origin: 'Vùng mẫu', received_at: '2026-12-05', weight: '500' };
const check = { moisture: '6', sensory: true, contaminants: true, note: 'Isolated fixture' };
const spec = { weight: '400', criteria: [{ field: 'moisture', expected: '7' }] };

async function fixture(t) {
  const client = createClient({ url: 'file::memory:', intMode: 'number' });
  t.after(() => client.close());
  for (const file of readdirSync('drizzle').filter(name => name.endsWith('.sql')).sort()) {
    await client.executeMultiple(readFileSync(`drizzle/${file}`, 'utf8'));
  }
  await client.executeMultiple(`
    INSERT INTO organizations(id,name,is_demo) VALUES ('test-org','Test organization',0),('other-org','Another organization',0);
    INSERT INTO users(id,organization_id,name,role) VALUES
      ('qc','test-org','Quality','QC'),('operator','test-org','Operator','OPERATOR'),
      ('reviewer','test-org','Reviewer','OPERATOR'),('other','other-org','Other operator','OPERATOR');
    INSERT INTO assurance_grants(organization_id,user_id,permission) VALUES ('test-org','reviewer','ALLOCATION_APPROVER'),('test-org','reviewer','BRAND');
    INSERT INTO organization_settings(organization_id,moisture_max,required_document_types,criteria,version)
      VALUES ('test-org',8,'["SOURCE"]','[]',1);
  `);
  const { load } = componentLoader({ globals: { Headers, TextDecoder, TextEncoder } });
  const db = load('lib/libsql-database.ts').createLibsqlDatabase(client);
  const { handleBusiness } = load('lib/assurance-api.ts');
  const { newSession } = load('lib/server.ts');
  const cookies = new Map();
  for (const actor of ['qc', 'operator', 'reviewer', 'other']) {
    const session = await newSession(db, new Request(origin), actor);
    cookies.set(actor, session.headers.get('set-cookie').split(';')[0]);
  }
  async function call(actor, path, data, expected = 200) {
    const request = new Request(`${origin}/api/business/${path}`, {
      method: data ? 'POST' : 'GET', headers: { Cookie: cookies.get(actor), Origin: origin },
      body: data ? JSON.stringify(data) : undefined,
    });
    const parts = path.split('?')[0].split('/');
    try {
      const response = await handleBusiness(db, request, parts, false);
      assert.equal(response.status, expected);
      return response.json();
    } catch (error) {
      if (!Number.isInteger(error.status)) throw error;
      assert.equal(error.status, expected, `${actor} ${path}: ${error.message}`);
      return { error: error.message };
    }
  }
  async function receive(code, data = {}) {
    const { id } = await call('operator', 'lots', { ...intake, code, ...data }, 201);
    return id;
  }
  async function readyLot(code, data = {}) {
    const id = await receive(code, data);
    await client.execute({ sql: `INSERT INTO documents(id,lot_id,organization_id,name,mime,size,storage_key,uploaded_by,document_type)
      VALUES (?,?, 'test-org','qa.pdf','application/pdf',20,?,'operator','SOURCE')`, args: [id + '-source', id, id + '-file'] });
    await client.execute({ sql: "UPDATE documents SET verified=1,verified_by='qc' WHERE id=?", args: [id + '-source'] });
    await call('qc', `lots/${id}/qc`, check, 201);
    await call('qc', `lots/${id}/decision`, { decision: 'RELEASED', reason: 'Fixture evidence checked' });
    return id;
  }
  async function createOrder(code, data = {}) {
    return (await call('reviewer', 'orders', { ...spec, code, brand: 'Internal customer', ...data }, 201)).id;
  }
  async function issue(lotId, orderId) {
    await call('operator', `orders/${orderId}/evaluate`, { lot_id: lotId });
    const { id } = await call('operator', 'allocations', { order_id: orderId, inputs: [{ lot_id: lotId, weight: spec.weight }] }, 201);
    await call('reviewer', `allocations/${id}/approve`, { reason: 'Approved full request' });
    await call('operator', `allocations/${id}/issue`, { reason: 'Warehouse handoff' });
    return id;
  }
  return { call, client, createOrder, issue, readyLot };
}

const actual = (lotId, overrides = {}) => ({ code: 'FINISHED-ONE', name: 'Trà mẫu', date: '2026-12-06', weight: '380',
  inputs: [{ lot_id: lotId, weight: '400' }], reason: 'Weights checked', expected_version: 0, loss_weight: '20', ...overrides });

test('first confirmation rechecks issued inputs and spec even with the issued weight unchanged', async t => {
  const { call, client, createOrder, issue, readyLot } = await fixture(t);
  const lot = await readyLot('RETEST');
  const order = await createOrder('RETEST');
  const run = await issue(lot, order);
  const path = `production/${run}`;
  const details = await call('qc', `lots/${lot}`);
  await call('qc', `lots/${lot}/qc`, check, 201);
  await call('qc', `lots/${lot}/decision`, { decision: 'RELEASED', reason: 'Old screen', expected_check_id: details.checks[0].id }, 409);
  assert.match((await call('operator', path, actual(lot), 409)).error, /RELEASE/);
  await call('qc', `lots/${lot}/decision`, { decision: 'RELEASED', reason: 'Quality reapproved' });
  await call('operator', `orders/${order}/evaluate`, { lot_id: lot });
  await call('operator', path, actual(lot), 409);
  const untouched = await call('operator', path);
  assert.equal(untouched.run, null);
  assert.equal((await call('operator', `lots/${lot}`)).lot.available_grams, 100000);
  assert.equal((await client.execute("SELECT count(*) n FROM assurance_inventory WHERE kind='ISSUE'")).rows[0].n, 1);

  const specLot = await readyLot('SPEC-SOURCE');
  const specOrder = await createOrder('SPEC-CHANGE');
  const otherRun = await issue(specLot, specOrder);
  await call('reviewer', `orders/${specOrder}`, { ...spec, expected_version: 1 }, 201);
  assert.match((await call('operator', `production/${otherRun}`, actual(specLot), 409)).error, /Phiên bản/);
});

test('reconciliation requires a saved current match and a second actor; historical corrections keep the earlier evidence', async t => {
  const { call, client, createOrder, issue, readyLot } = await fixture(t);
  const planned = await readyLot('PLANNED');
  const substitute = await readyLot('SUBSTITUTE');
  const order = await createOrder('GENEALOGY');
  const run = await issue(planned, order);
  const path = `production/${run}`;
  const alternate = actual(substitute, { returns_confirmed: true });
  await call('operator', path, alternate, 409);
  await call('operator', `orders/${order}/evaluate`, { lot_id: substitute });
  await call('operator', path, { ...alternate, loss_weight: '18' }, 400);
  const queued = await call('operator', path, alternate, 201);
  await call('operator', `${path}/approve`, { version: queued.version }, 403);
  await call('qc', `lots/${substitute}/evidence`, { kind: 'SOURCE', reason: 'Review supplier evidence' }, 201);
  await call('reviewer', `${path}/approve`, { version: queued.version }, 409);
  assert.equal((await call('operator', `lots/${planned}`)).lot.available_grams, 100000);
  assert.equal((await call('operator', `lots/${substitute}`)).lot.available_grams, 500000);
  await call('reviewer', `${path}/reject`, { version: queued.version, reason: 'Evidence changed before reconciliation' });

  const recorded = await call('operator', path, actual(planned, { expected_version: 1 }), 201);
  assert.equal(recorded.status, 'CONFIRMED');
  const before = (await call('operator', `genealogy/${run}`)).inputs[0];
  await call('qc', `lots/${planned}/decision`, { decision: 'BLOCKED', reason: 'Investigate after confirmed use' });
  const correction = await call('operator', path, actual(planned, { expected_version: 2, weight: '379', loss_weight: '21' }), 201);
  await call('reviewer', `${path}/approve`, { version: correction.version, reason: 'Reconciled recorded weights' });
  const genealogy = await call('operator', `genealogy/${run}`);
  assert.deepEqual(genealogy.inputs[0], before);
  assert.deepEqual(genealogy.history.filter(row => row.status === 'CONFIRMED').map(row => row.loss_grams), [21000, 20000]);
  assert.ok(genealogy.impacts.some(impact => !impact.reviewed_at));
  const [approval] = (await client.execute({ sql: "SELECT actor_id,json_extract(new_value,'$.reason') reason FROM audit_logs WHERE entity_id=? AND action='ACTUAL_CONFIRMED' ORDER BY rowid DESC LIMIT 1", args: [run] })).rows;
  assert.equal(approval.actor_id, 'reviewer');
  assert.equal(approval.reason, 'Reconciled recorded weights');
});

test('intake metadata is scoped and filterable, and allocation reports a 20 kg shortfall without holding stock', async t => {
  const { call, createOrder, readyLot } = await fixture(t);
  await call('operator', 'lots', { ...intake, code: 'INVALID-DATE', harvested_on: '2026-12-06' }, 400);
  const lot = await readyLot('TWENTY-SHORT', { weight: '380', harvested_on: '2026-12-01', intake_note: 'Internal intake note' });
  const detail = await call('operator', `lots/${lot}`);
  assert.equal(detail.lot.harvested_on, '2026-12-01');
  assert.equal(detail.lot.intake_note, 'Internal intake note');
  await call('other', `lots/${lot}`, undefined, 404);
  const params = new URLSearchParams({ q: 'TWENTY', origin: 'Sample', from: '2026-12-04', to: '2026-12-05', release: 'RELEASED', page: '9' });
  const filtered = await call('operator', `lots?${params}`);
  assert.equal(filtered.page, 1);
  assert.equal(filtered.total, 1);
  assert.equal(filtered.lots[0].id, lot);
  assert.equal((await call('other', `lots?${params}`)).total, 0);
  assert.equal((await call('operator', 'lots?q=%25')).total, 0);

  const order = await createOrder('TWENTY-SHORT', { delivery_on: '2026-12-30', note: 'Keep internal' });
  await call('operator', `orders/${order}/evaluate`, { lot_id: lot });
  const { proposal, spec: savedSpec } = await call('operator', `orders/${order}`);
  assert.equal(savedSpec.delivery_on, '2026-12-30');
  assert.equal(savedSpec.note, 'Keep internal');
  assert.equal(proposal.shortfall_grams, 20000);
  assert.deepEqual(proposal.suggested, [{ lot_id: lot, grams: 380000 }]);
  await call('operator', 'allocations', { order_id: order, inputs: [{ lot_id: lot, weight: '380' }] }, 400);
  assert.equal((await call('operator', `lots/${lot}`)).lot.reserved_grams, 0);
});

test('recommendation stays within the line limit and includes larger later lots when needed', () => {
  const { load } = componentLoader();
  const { allocationLineLimit, recommendAllocation } = load('lib/assurance-matching.ts');
  const lots = Array.from({ length: allocationLineLimit }, (_, index) => ({ id: `lot-${index}`, available_grams: 1100, reserved_grams: 100 }));
  lots.push({ id: 'last-lot', available_grams: 2000, reserved_grams: 0 });

  const full = recommendAllocation(lots, 31000);
  assert.equal(full.suggested.length, allocationLineLimit);
  assert.equal(full.suggested[0].lot_id, 'last-lot');
  assert.equal(full.shortfall_grams, 0);
  const limited = recommendAllocation(lots, 32000);
  assert.equal(limited.suggested.length, allocationLineLimit);
  assert.equal(limited.available_grams, 32000);
  assert.equal(limited.shortfall_grams, 1000);
  assert.equal(limited.limited, true);
});
