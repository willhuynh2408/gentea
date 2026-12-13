import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@libsql/client';
import { applyMigrations } from '../scripts/database-migrate.mjs';
import { componentLoader } from './helpers/public-offline-harness.mjs';

async function fixture(t) {
  const client = createClient({ url: 'file::memory:' });
  t.after(() => client.close());
  await applyMigrations(client);
  await client.executeMultiple(`
    INSERT INTO organizations(id,name,is_demo) VALUES ('team','Isolated workspace QA',0),('other','Other workspace QA',0);
    INSERT INTO users(id,organization_id,name,role,email) VALUES
      ('owner','team','Owner','ADMIN','owner@fixture.test'),
      ('worker','team','Operator','OPERATOR','operator@fixture.test'),
      ('foreign','other','Other','ADMIN','other@fixture.test');
    INSERT INTO lots(id,organization_id,code,tea_type,supplier,origin,received_at,initial_grams,available_grams,created_by)
      VALUES ('pending','team','QA-PENDING','Tea','Supplier','Region','2026-12-11',200000,200000,'worker'),
             ('other-lot','other','QA-FOREIGN','Tea','Supplier','Region','2026-12-11',1000,1000,'foreign');
    INSERT INTO assurance_lots(lot_id,organization_id,managed_by)
      VALUES ('pending','team','worker'),('other-lot','other','foreign');
    INSERT INTO assurance_orders(id,organization_id,code,brand,created_by) VALUES ('order','team','QA-ORDER','Customer','owner');
    INSERT INTO assurance_specs(order_id,version,required_grams,criteria,created_by)
      VALUES ('order',1,700000,'[{"field":"moisture","expected":7}]','owner');
    INSERT INTO audit_logs(id,organization_id,entity_type,entity_id,action,actor_id,new_value) VALUES
      ('owner-event','team','lot','pending','LOT_UPDATED','owner','{"code":"QA-PENDING","token":"sensitive-fixture-token"}'),
      ('other-event','other','lot','other-lot','LOT_UPDATED','foreign','{"code":"QA-FOREIGN"}');
  `);
  const { load } = componentLoader({ globals: { process: { env: {} }, TextEncoder, TextDecoder, Headers, Uint8Array, ArrayBuffer } });
  const { runWithRuntimeBindings } = load('lib/runtime.ts');
  const { createLibsqlDatabase } = load('lib/libsql-database.ts');
  const { newSession } = load('lib/server.ts');
  const { GET, POST } = load('app/api/[...path]/route.ts');
  const db = createLibsqlDatabase(client);
  const origin = 'https://workspace.fixture.test';
  const cookies = new Map();
  for (const actor of ['owner', 'worker', 'foreign']) {
    const session = await newSession(db, new Request(origin), actor);
    cookies.set(actor, session.headers.get('set-cookie').split(';')[0]);
  }
  return {
    async call(actor, path, data) {
      const headers = { origin };
      if (actor) headers.cookie = cookies.get(actor);
      if (data) headers['content-type'] = 'application/json';
      const request = new Request(origin + '/api/business' + path, {
        headers, method: data ? 'POST' : 'GET', body: data ? JSON.stringify(data) : undefined,
      });
      const result = await runWithRuntimeBindings({ DB: db }, () => (data ? POST : GET)(request));
      return { status: result.status, payload: await result.json() };
    },
  };
}

test('Business overview counts the signed-in organization’s work', async t => {
  const { call } = await fixture(t);
  assert.equal((await call(null, '/overview')).status, 401);
  const overview = await call('worker', '/overview');
  assert.equal(overview.status, 200);
  assert.equal(overview.payload.counts.pendingQC, 1);
  assert.equal(overview.payload.counts.matching, 1);
  assert.equal(overview.payload.counts.shortage, 0);
  assert.match(JSON.stringify(overview.payload), /QA-ORDER/);
  assert.doesNotMatch(JSON.stringify(overview.payload), /QA-FOREIGN/);
  assert.equal((await call('worker', '/qc')).status, 403);
});

test('Business activity protects tenant records and preserves a personal profile audit', async t => {
  const { call } = await fixture(t);
  const owner = await call('owner', '/activity?object=lot');
  assert.equal(owner.status, 200);
  assert.equal(owner.payload.total, 1);
  assert.doesNotMatch(JSON.stringify(owner.payload), /QA-FOREIGN|sensitive-fixture-token/);
  assert.equal((await call('worker', '/activity')).payload.total, 0);
  assert.equal((await call('foreign', '/activity/owner-event')).status, 404);
  assert.equal((await call('worker', '/settings/profile', { name: 'Updated operator', user_id: 'owner' })).status, 400);
  assert.equal((await call('worker', '/settings/profile', { name: 'Updated operator' })).status, 200);
  assert.equal((await call('worker', '/settings')).payload.profile.name, 'Updated operator');
  assert.equal((await call('owner', '/settings')).payload.profile.name, 'Owner');
  const events = await call('worker', '/activity?action=PROFILE_UPDATED');
  assert.equal(events.payload.total, 1);
  const event = await call('worker', '/activity/' + events.payload.entries[0].id);
  assert.equal(event.payload.before.name, 'Operator');
  assert.equal(event.payload.after.name, 'Updated operator');
});
