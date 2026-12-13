import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { createClient } from '@libsql/client';
import { applyMigrations, copyDatabase, inspectSource, main, MIGRATION_TABLE } from '../scripts/database-migrate.mjs';

function fixture(t, { legacy = false } = {}) {
  mkdirSync(join(process.cwd(), 'work'), { recursive: true });
  const directory = mkdtempSync(join(process.cwd(), 'work', 'giu-lo-migration-'));
  const sourcePath = join(directory, 'source.sqlite');
  const targetPath = join(directory, 'target.sqlite');
  const clients = [];
  const readers = [];
  const client = (path = targetPath) => {
    const result = createClient({ url: pathToFileURL(path).href, intMode: 'bigint' });
    clients.push(result);
    return result;
  };
  const source = new DatabaseSync(sourcePath);
  source.exec('PRAGMA foreign_keys=ON');
  for (const file of readdirSync('drizzle').filter(file => file.endsWith('.sql') && (!legacy || file < '0006')).sort()) source.exec(readFileSync(join('drizzle', file), 'utf8'));
  t.after(() => {
    try { source.close(); } catch { /* Already closed by the test. */ }
    for (const reader of readers) reader.close();
    for (const item of clients) item.close();
    try { rmSync(directory, { recursive: true, force: true }); }
    catch (error) {
      // Native libSQL on Windows can retain a file handle until process exit,
      // even after client.close(). These temporary fixtures live in ignored work/.
      if (process.platform !== 'win32' || !['EBUSY', 'EPERM'].includes(error.code)) throw error;
    }
  });
  return { source, sourcePath, targetPath, target: client(), client, directory, readers };
}
const fileHash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const names = db => db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'_cf_METADATA' ORDER BY name").all().map(row => row.name);
const values = result => result.rows.map(row => Object.fromEntries(Object.entries(row)));

function historicalRecords(source) {
  source.exec(`
    CREATE TABLE _cf_METADATA(key TEXT PRIMARY KEY,value BLOB);
    INSERT INTO _cf_METADATA VALUES ('internal',X'00');
    INSERT INTO organizations(rowid,id,name,is_demo) VALUES (13,'o','Organization',0);
    INSERT INTO users(rowid,id,organization_id,name,role,password_hash,email) VALUES (17,'p','o','Operator','OPERATOR','scrypt:preserve-exact-hash','operator@example.test'),(103,'q','o','QC','QC',NULL,NULL);
    INSERT INTO sessions(rowid,id,user_id,expires_at) VALUES (93,'hashed-session-token','p','2030-01-01T00:00:00Z');
    INSERT INTO lots(rowid,id,organization_id,code,tea_type,supplier,origin,received_at,initial_grams,available_grams,created_by)
      VALUES (71,'l','o','L','Tea','Supplier','Origin','2026-11-05',100001,100001,'p');
    INSERT INTO documents(rowid,id,lot_id,organization_id,name,mime,size,storage_key,uploaded_by)
      VALUES (106,'d','l','o','Source','application/pdf',123,'private/documents/original.pdf','p');
    UPDATE documents SET verified=1,verified_by='q' WHERE id='d';
    INSERT INTO qc_checks(rowid,id,lot_id,organization_id,moisture,sensory,contaminants,result,note,checked_by)
      VALUES (11,'qc-first','l','o',5,1,1,'PASSED','first','q'),(9007199254740993,'qc-latest','l','o',4,1,1,'PASSED','latest','q');
    INSERT INTO release_decisions(rowid,id,lot_id,organization_id,decision,reason,decided_by)
      VALUES (3,'release-z','l','o','RELEASED','first','q'),(44,'release-a','l','o','RELEASED','latest','q');
    INSERT INTO blend_batches(rowid,id,organization_id,code,name,produced_on,total_grams,created_by)
      VALUES (30,'b','o','B','Blend','2026-11-05',60001,'p');
    INSERT INTO blend_inputs(rowid,id,batch_id,lot_id,organization_id,grams,release_id)
      VALUES (92,'i','b','l','o',60001,'release-a');
    INSERT INTO blend_revisions(rowid,id,organization_id,batch_id,revision,expected_revision,reason,name,inputs_json,total_grams,created_by)
      VALUES (66,'revision','o','b',1,0,'Adjust','Updated blend','[{"lot_id":"l","release_id":"release-a","grams":50001}]',50001,'p');
    INSERT INTO production_stages(rowid,id,organization_id,batch_id,stage,note,created_by) VALUES
      (7,'receipt','o','b','RECEIPT','recorded','p'),(29,'blending','o','b','BLENDING','recorded','p'),(111,'drying','o','b','DRYING','recorded','p'),(202,'packing','o','b','PACKING','recorded','p');
    INSERT INTO finished_lots(rowid,id,organization_id,batch_id,batch_revision,code,name,grams,notes,created_by)
      VALUES (94,'finished','o','b',1,'F','Finished',50001,'Actual output','p');
    INSERT INTO qc_start_events(rowid,id,organization_id,lot_id,actor_id) VALUES (49,'start-again','o','l','q');
    INSERT INTO suppliers(rowid,id,organization_id,name,region) VALUES (31,'supplier','o','Supplier','Region');
    INSERT INTO portal_tokens(rowid,id,organization_id,supplier_id,token_hash,expires_at,created_by) VALUES (55,'portal','o','supplier','preserve-token-hash','2030-01-01','p');
    INSERT INTO integration_keys(rowid,id,organization_id,name,token_hash,scope,created_by) VALUES (87,'key','o','Integration','preserve-api-hash','read','p');
    INSERT INTO trace_shares(rowid,id,organization_id,entity_type,entity_id,token_hash,created_by) VALUES (59,'share','o','lot','l','preserve-trace-hash','p');
    INSERT INTO audit_logs(rowid,id,organization_id,entity_type,entity_id,action,actor_id,new_value) VALUES (500,'audit-manual','o','lot','l','NOTE','p','{"preserved":true}');
  `);
  // authorization_checks normally cleans itself up. A snapshot can contain a
  // transient row; importing must preserve it without replaying cleanup.
  const cleanup = source.prepare("SELECT sql FROM sqlite_master WHERE name='authorization_cleanup'").get().sql;
  source.exec('DROP TRIGGER authorization_cleanup');
  source.exec("INSERT INTO authorization_checks(rowid,id,organization_id,actor_id,allowed_roles) VALUES (41,'transient','o','p','[\"OPERATOR\"]')");
  source.exec(cleanup);
}

test('real schema migrations retain compound triggers, are serial/idempotent and detect hash drift', async t => {
  const { target, directory } = fixture(t);
  const results = await Promise.all([applyMigrations(target), applyMigrations(target)]);
  const expected = readdirSync('drizzle').filter(file => file.endsWith('.sql')).sort();
  assert.deepEqual(results[0].applied, expected);
  assert.deepEqual(results[1].applied, []);
  assert.equal(results[0].schemaHash, results[1].schemaHash);
  assert.equal(Number((await target.execute(`SELECT count(*) n FROM ${MIGRATION_TABLE}`)).rows[0].n), expected.length);
  assert.match((await target.execute("SELECT sql FROM sqlite_master WHERE name='revision_apply'")).rows[0].sql, /UPDATE lots[\s\S]*INSERT INTO audit_logs/);
  const migrationDirectory = join(directory, 'drift');
  mkdirSync(migrationDirectory);
  for (const file of readdirSync('drizzle').filter(file => file.endsWith('.sql'))) writeFileSync(join(migrationDirectory, file), readFileSync(join('drizzle', file)));
  writeFileSync(join(migrationDirectory, '0000_overjoyed_skreet.sql'), readFileSync(join('drizzle', '0000_overjoyed_skreet.sql'), 'utf8') + '\n-- changed\n');
  await assert.rejects(applyMigrations(target, { migrationsDirectory: migrationDirectory }), /drift/);
  assert.deepEqual((await applyMigrations(target)).applied, []);
});

test('copy accepts a verified 1.0 schema and leaves new assurance tables empty', async t => {
  const { source, sourcePath, target } = fixture(t, { legacy: true });
  historicalRecords(source);
  source.close();
  await copyDatabase({ sourceSqlitePath: sourcePath, target });
  assert.equal((await target.execute("SELECT available_grams FROM lots WHERE id='l'")).rows[0].available_grams, 50000n);
  assert.equal((await target.execute('SELECT count(*) n FROM assurance_lots')).rows[0].n, 0n);
  assert.equal((await target.execute('SELECT count(*) n FROM assurance_passports')).rows[0].n, 0n);
});

test('copy preserves every row/column, exact large rowids, credentials, history, QC status, inventory and view results', async t => {
  const { source, sourcePath, target, readers } = fixture(t);
  historicalRecords(source);
  source.close();
  const before = fileHash(sourcePath);
  const report = await copyDatabase({ sourceSqlitePath: sourcePath, target });
  assert.equal(fileHash(sourcePath), before);
  assert.ok(report.ignoredTables.includes('_cf_METADATA'));
  assert.equal(report.tables.authorization_checks, 1);
  const readonly = new DatabaseSync(sourcePath, { readOnly: true });
  readers.push(readonly);
  for (const table of names(readonly)) {
    const statement = readonly.prepare(`SELECT rowid,* FROM "${table}" ORDER BY rowid`);
    statement.setReadBigInts(true);
    assert.deepEqual(values(await target.execute(`SELECT rowid,* FROM "${table}" ORDER BY rowid`)), statement.all().map(row => ({ ...row })), table);
    assert.match(report.contentHashes[table], /^[a-f0-9]{64}$/);
  }
  for (const view of readonly.prepare("SELECT name FROM sqlite_master WHERE type='view' ORDER BY name").all()) {
    const statement = readonly.prepare(`SELECT * FROM "${view.name}" ORDER BY 1`);
    statement.setReadBigInts(true);
    assert.deepEqual(values(await target.execute(`SELECT * FROM "${view.name}" ORDER BY 1`)), statement.all().map(row => ({ ...row })), view.name);
  }
  assert.equal((await target.execute('SELECT available_grams,qc_status,release_status FROM lots')).rows[0].available_grams, 50000n);
  assert.equal((await target.execute('SELECT qc_status FROM lots')).rows[0].qc_status, 'PENDING');
  assert.equal((await target.execute('SELECT id FROM release_decisions ORDER BY rowid DESC LIMIT 1')).rows[0].id, 'release-a');
  assert.equal((await target.execute('SELECT id FROM qc_checks ORDER BY rowid DESC LIMIT 1')).rows[0].id, 'qc-latest');
  const expectedTriggers = readonly.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY name").all().map(row => ({ ...row }));
  assert.deepEqual(values(await target.execute("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY name")), expectedTriggers);
  await assert.rejects(target.execute("UPDATE blend_revisions SET reason='changed'"), /HISTORY_IMMUTABLE/);
  await assert.rejects(target.execute("DELETE FROM audit_logs"), /HISTORY_IMMUTABLE/);
  const triggersBefore = values(await target.execute("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY name"));
  await assert.rejects(copyDatabase({ sourceSqlitePath: sourcePath, target }), /Target is not empty/);
  assert.deepEqual(values(await target.execute("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY name")), triggersBefore);
  assert.equal(fileHash(sourcePath), before);
});

test('dry run inspects read-only source without target credentials or writes', async t => {
  const { source, sourcePath } = fixture(t);
  historicalRecords(source);
  source.close();
  const before = fileHash(sourcePath);
  const report = await main(['--source', sourcePath, '--dry-run'], {});
  assert.equal(report.tables.lots, 1);
  assert.deepEqual(inspectSource(sourcePath), report);
  assert.ok(report.totalRows > 20);
  assert.equal(fileHash(sourcePath), before);
  await assert.rejects(main(['--source', sourcePath], {}), /Use --source/);
  await assert.rejects(main(['--copy'], {}), /require --source/);
  await assert.rejects(main([], {}), /TURSO_DATABASE_URL/);
});

test('copy rolls back all rows and restores exact triggers when an insert fails after earlier tables', async t => {
  const { source, sourcePath, target, readers } = fixture(t);
  historicalRecords(source);
  source.close();
  await applyMigrations(target);
  // Inject a transport/write failure after earlier parent-table inserts without
  // weakening or changing the schema being verified against canonical migrations.
  const failingTarget = {
    protocol: target.protocol,
    execute: target.execute.bind(target),
    async transaction(mode) {
      const tx = await target.transaction(mode);
      return {
        execute: tx.execute.bind(tx), executeMultiple: tx.executeMultiple.bind(tx),
        commit: tx.commit.bind(tx), rollback: tx.rollback.bind(tx), close: tx.close.bind(tx),
        async batch(statements) {
          if (statements.some(statement => statement.sql.startsWith('INSERT INTO "sessions"'))) throw new Error('Injected copy write failure');
          return tx.batch(statements);
        },
      };
    },
  };
  const triggers = values(await target.execute("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY rowid"));
  await assert.rejects(copyDatabase({ sourceSqlitePath: sourcePath, target: failingTarget }), /Injected copy write failure/);
  const reader = new DatabaseSync(sourcePath, { readOnly: true });
  readers.push(reader);
  for (const table of names(reader)) assert.equal(Number((await target.execute(`SELECT count(*) n FROM "${table}"`)).rows[0].n), 0, table);
  assert.deepEqual(values(await target.execute("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY rowid")), triggers);
  assert.deepEqual((await applyMigrations(target)).applied, []);
});

test('unexpected source columns/tables fail explicitly without losing user data', async t => {
  const { source, sourcePath, target } = fixture(t);
  source.exec("CREATE TABLE extra_user_records(id TEXT PRIMARY KEY, note TEXT); INSERT INTO extra_user_records VALUES ('private','preserve')");
  source.close();
  const before = fileHash(sourcePath);
  await assert.rejects(copyDatabase({ sourceSqlitePath: sourcePath, target }), /^Error: Source schema drift/);
  assert.equal(fileHash(sourcePath), before);
  assert.equal((await target.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.length, 0);
});

test('source foreign-key corruption fails before target schema is changed', async t => {
  const { source, sourcePath, target } = fixture(t);
  source.exec("PRAGMA foreign_keys=OFF; INSERT INTO sessions(id,user_id,expires_at) VALUES ('bad','missing','2030-01-01')");
  source.close();
  await assert.rejects(copyDatabase({ sourceSqlitePath: sourcePath, target }), /Source foreign key check/);
  assert.equal((await target.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.length, 0);
});

test('same local database can never be used as source and destination', async t => {
  const { source, sourcePath, client } = fixture(t);
  source.close();
  const before = fileHash(sourcePath);
  await assert.rejects(copyDatabase({ sourceSqlitePath: sourcePath, target: client(sourcePath) }), /different database/);
  assert.equal(fileHash(sourcePath), before);
});

test('a later schema migration failure rolls back earlier schema and ledger changes', async t => {
  const { target, directory } = fixture(t);
  const migrationDirectory = join(directory, 'broken');
  mkdirSync(migrationDirectory);
  writeFileSync(join(migrationDirectory, '0000.sql'), 'CREATE TABLE first(id INTEGER PRIMARY KEY);');
  writeFileSync(join(migrationDirectory, '0001.sql'), 'CREATE TABLE broken(');
  await assert.rejects(applyMigrations(target, { migrationsDirectory: migrationDirectory }));
  assert.equal((await target.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.length, 0);
});

test('cyclic foreign keys, blobs, generated columns, alias collisions and WITHOUT ROWID records survive copy', async t => {
  const { source, sourcePath, target, directory } = fixture(t);
  const migrationDirectory = join(directory, 'cycles');
  mkdirSync(migrationDirectory);
  for (const file of readdirSync('drizzle').filter(file => file.endsWith('.sql'))) writeFileSync(join(migrationDirectory, file), readFileSync(join('drizzle', file)));
  const extraSchema = `
    CREATE TABLE cycle_a(id TEXT PRIMARY KEY, b_id TEXT NOT NULL REFERENCES cycle_b(id), __migration_rowid TEXT, payload BLOB);
    CREATE TABLE cycle_b(id TEXT PRIMARY KEY, a_id TEXT NOT NULL REFERENCES cycle_a(id));
    CREATE TABLE composite_values(a TEXT,b INTEGER,grams INTEGER, doubled INTEGER GENERATED ALWAYS AS(grams*2) STORED,PRIMARY KEY(a,b)) WITHOUT ROWID;
  `;
  writeFileSync(join(migrationDirectory, '0006_cycle_test.sql'), extraSchema);
  source.exec(extraSchema);
  source.exec(`BEGIN; PRAGMA defer_foreign_keys=ON;
    INSERT INTO cycle_a(rowid,id,b_id,__migration_rowid,payload) VALUES (77,'a','b','keep',X'00FF1020');
    INSERT INTO cycle_b(rowid,id,a_id) VALUES (99,'b','a');
    INSERT INTO composite_values(a,b,grams) VALUES ('z',3,1501),('a',1,2003);
    COMMIT;`);
  source.close();
  const report = await copyDatabase({ sourceSqlitePath: sourcePath, target, migrationsDirectory: migrationDirectory });
  assert.equal(report.tables.cycle_a, 1);
  assert.equal(report.tables.composite_values, 2);
  assert.deepEqual((await target.execute('PRAGMA foreign_key_check')).rows, []);
  assert.equal((await target.execute('SELECT rowid,__migration_rowid,hex(payload) payload FROM cycle_a')).rows[0].rowid, 77n);
  assert.equal((await target.execute('SELECT __migration_rowid FROM cycle_a')).rows[0].__migration_rowid, 'keep');
  assert.equal((await target.execute('SELECT hex(payload) payload FROM cycle_a')).rows[0].payload, '00FF1020');
  assert.deepEqual((await target.execute('SELECT doubled FROM composite_values ORDER BY a')).rows.map(row => row.doubled), [4006n, 3002n]);
});

for (const [kind, customize] of [
  ['trigger', source => source.exec("DROP TRIGGER authorization_cleanup; CREATE TRIGGER authorization_cleanup AFTER INSERT ON authorization_checks BEGIN SELECT 'private-schema-literal'; END")],
  ['view', source => source.exec("CREATE VIEW custom_history AS SELECT id FROM audit_logs WHERE action='private-schema-literal'")],
  ['index', source => source.exec("CREATE INDEX custom_history_index ON audit_logs(action) WHERE action='private-schema-literal'")],
  ['missing index', source => source.exec('DROP INDEX unique_user_email')],
]) {
  test(`source ${kind} schema drift fails before any copied rows or committed schema changes`, async t => {
    const { source, sourcePath, target } = fixture(t);
    historicalRecords(source);
    customize(source);
    source.close();
    const before = fileHash(sourcePath);
    await assert.rejects(copyDatabase({ sourceSqlitePath: sourcePath, target }), error => {
      assert.match(error.message, /^Source schema drift/);
      assert.doesNotMatch(error.message, /private-schema-literal|custom_history|authorization_cleanup/);
      return true;
    });
    assert.equal(fileHash(sourcePath), before);
    assert.equal((await target.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.length, 0);
  });
}

test('schema comparison ignores layout whitespace and provider indexes', async t => {
  const { source, sourcePath, target } = fixture(t);
  historicalRecords(source);
  source.exec('CREATE INDEX provider_metadata_index ON _cf_METADATA(value)');
  const trigger = source.prepare("SELECT sql FROM sqlite_master WHERE name='authorization_cleanup'").get().sql;
  source.exec('DROP TRIGGER authorization_cleanup');
  source.exec(trigger.replaceAll(' ', '\n  '));
  source.close();
  const report = await copyDatabase({ sourceSqlitePath: sourcePath, target });
  assert.equal(report.tables.authorization_checks, 1);
});

test('schema comparison retains meaningful whitespace inside SQL literals', async t => {
  const { source, sourcePath, target, directory } = fixture(t);
  const migrationDirectory = join(directory, 'literal');
  mkdirSync(migrationDirectory);
  for (const file of readdirSync('drizzle').filter(file => file.endsWith('.sql'))) writeFileSync(join(migrationDirectory, file), readFileSync(join('drizzle', file)));
  writeFileSync(join(migrationDirectory, '0006_literal_test.sql'), "CREATE VIEW literal_view AS SELECT 'private  data' AS example");
  source.exec("CREATE VIEW literal_view AS SELECT 'private data' AS example");
  source.close();
  await assert.rejects(copyDatabase({ sourceSqlitePath: sourcePath, target, migrationsDirectory: migrationDirectory }), /^Error: Source schema drift/);
  assert.equal((await target.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.length, 0);
});

test('an empty migrated target with missing enforcement triggers fails without repairing or copying', async t => {
  const { source, sourcePath, target } = fixture(t);
  historicalRecords(source);
  source.close();
  await applyMigrations(target);
  await target.execute('DROP TRIGGER authorization_check');
  const before = values(await target.execute("SELECT type,name,sql FROM sqlite_master ORDER BY type,name"));
  await assert.rejects(copyDatabase({ sourceSqlitePath: sourcePath, target }), error => {
    assert.match(error.message, /^Target schema drift/);
    assert.doesNotMatch(error.message, /authorization_check/);
    return true;
  });
  assert.deepEqual(values(await target.execute("SELECT type,name,sql FROM sqlite_master ORDER BY type,name")), before);
  assert.equal(Number((await target.execute('SELECT count(*) n FROM organizations')).rows[0].n), 0);
  assert.equal((await target.execute("SELECT name FROM sqlite_master WHERE name='authorization_check'")).rows.length, 0);
});

for (const changed of ['Source', 'Target']) {
  test(`${changed.toLowerCase()} inline CHECK drift with identical columns fails safely`, async t => {
    const { source, sourcePath, target, directory } = fixture(t);
    const migrationDirectory = join(directory, 'inline-constraint');
    mkdirSync(migrationDirectory);
    for (const file of readdirSync('drizzle').filter(file => file.endsWith('.sql'))) writeFileSync(join(migrationDirectory, file), readFileSync(join('drizzle', file)));
    const canonical = 'CREATE TABLE inline_records(id TEXT PRIMARY KEY NOT NULL, grams INTEGER NOT NULL CHECK(grams>0))';
    const weaker = canonical.replace('grams>0', 'grams>=0');
    writeFileSync(join(migrationDirectory, '0006_inline_test.sql'), canonical);
    source.exec(changed === 'Source' ? weaker : canonical);
    source.exec("INSERT INTO inline_records(id,grams) VALUES ('history',1501)");
    source.close();
    if (changed === 'Target') {
      await applyMigrations(target, { migrationsDirectory: migrationDirectory });
      await target.execute('DROP TABLE inline_records');
      await target.execute(weaker);
    }
    const beforeSource = fileHash(sourcePath);
    const beforeTarget = values(await target.execute('SELECT type,name,sql FROM sqlite_master ORDER BY type,name'));
    await assert.rejects(copyDatabase({ sourceSqlitePath: sourcePath, target, migrationsDirectory: migrationDirectory }), error => {
      assert.match(error.message, new RegExp(`^${changed} schema drift`));
      assert.doesNotMatch(error.message, /inline_records|CHECK|grams/);
      return true;
    });
    assert.equal(fileHash(sourcePath), beforeSource);
    assert.deepEqual(values(await target.execute('SELECT type,name,sql FROM sqlite_master ORDER BY type,name')), beforeTarget);
  });
}
