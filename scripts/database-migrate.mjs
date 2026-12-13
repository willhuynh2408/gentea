import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { realpathSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@libsql/client';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MIGRATION_TABLE = '__giu_lo_migrations';
const quote = name => `"${name.replaceAll('"', '""')}"`;
const sha256 = value => createHash('sha256').update(value).digest('hex');
// Serialize this process too: local libSQL's synchronous busy wait would otherwise
// block the first transaction from completing. BEGIN IMMEDIATE locks other processes.
let pending = Promise.resolve();
function serial(operation) {
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

export async function readMigrations(migrationsDirectory = resolve(projectRoot, 'drizzle')) {
  const names = (await readdir(migrationsDirectory)).filter(name => name.endsWith('.sql')).sort();
  if (!names.length) throw new Error('No schema migrations found.');
  return Promise.all(names.map(async name => {
    const sql = await readFile(resolve(migrationsDirectory, name), 'utf8');
    return { name, sql, hash: sha256(sql) };
  }));
}

async function transaction(client, operation) {
  const tx = await client.transaction('write');
  try {
    // Never disable connection-wide foreign keys. This defers cyclic references
    // only within this transaction; explicit foreign_key_check runs before commit.
    await tx.execute('PRAGMA defer_foreign_keys = ON');
    const result = await operation(tx);
    await tx.commit();
    return result;
  } catch (error) {
    try { await tx.rollback(); } catch { /* Preserve the original failure. */ }
    throw error;
  } finally {
    tx.close();
  }
}

async function applyUnlocked(client, migrations) {
  return transaction(client, tx => applyOnTransaction(tx, migrations));
}

async function applyOnTransaction(tx, migrations) {
    await tx.execute(`CREATE TABLE IF NOT EXISTS ${quote(MIGRATION_TABLE)} (name TEXT PRIMARY KEY NOT NULL, hash TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`);
    const ledger = (await tx.execute(`SELECT name,hash FROM ${quote(MIGRATION_TABLE)} ORDER BY name`)).rows;
    // A ledger must be an unmodified prefix, not merely a set of matching names.
    for (let index = 0; index < ledger.length; index++) {
      if (ledger[index].name !== migrations[index]?.name || ledger[index].hash !== migrations[index]?.hash) {
        throw new Error('Schema migration drift detected; ledger differs from migration files.');
      }
    }
    const applied = [];
    for (const migration of migrations.slice(ledger.length)) {
      // executeMultiple understands SQLite's compound CREATE TRIGGER statements.
      // Splitting on semicolons or Drizzle markers would corrupt some migrations.
      await tx.executeMultiple(migration.sql);
      await tx.execute({ sql: `INSERT INTO ${quote(MIGRATION_TABLE)} (name,hash) VALUES (?,?)`, args: [migration.name, migration.hash] });
      applied.push(migration.name);
    }
    await validateTarget(tx);
    return { applied, migrationCount: migrations.length, schemaHash: sha256(migrations.map(m => `${m.name}:${m.hash}`).join('\n')) };
}

export async function applyMigrations(client, { migrationsDirectory } = {}) {
  return serial(async () => applyUnlocked(client, await readMigrations(migrationsDirectory)));
}

// These are provider/tool bookkeeping, never application records.
function userTable(name) {
  return !name.startsWith('sqlite_') && name !== '_cf_METADATA' &&
    ![MIGRATION_TABLE, '__drizzle_migrations', 'd1_migrations'].includes(name);
}
function sourceStatement(source, sql) {
  const statement = source.prepare(sql);
  statement.setReadBigInts(true);
  return statement;
}
function sourceTables(source) {
  return source.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name").all()
    .filter(table => userTable(table.name)).map(table => {
      const columns = source.prepare(`PRAGMA table_xinfo(${quote(table.name)})`).all();
      if (columns.some(column => Number(column.hidden) === 1) || /^CREATE\s+VIRTUAL\s+TABLE/i.test(table.sql)) {
        throw new Error(`Unsupported virtual table: ${table.name}`);
      }
      const names = new Set(columns.map(column => column.name.toLowerCase()));
      const rowid = /\bWITHOUT\s+ROWID\b/i.test(table.sql) ? null : ['rowid', '_rowid_', 'oid'].find(name => !names.has(name));
      if (rowid === undefined) throw new Error(`Cannot access original rowid for table: ${table.name}`);
      let rowidAlias = '__migration_rowid';
      while (names.has(rowidAlias.toLowerCase())) rowidAlias += '_';
      return { ...table, columns, rowid, rowidAlias, count: Number(sourceStatement(source, `SELECT count(*) n FROM ${quote(table.name)}`).get().n) };
    });
}
function assertSourceHealthy(source) {
  const integrity = source.prepare('PRAGMA integrity_check').all();
  if (integrity.length !== 1 || Object.values(integrity[0])[0] !== 'ok') throw new Error('Source integrity check failed.');
  if (source.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Source foreign key check failed.');
}
function openSource(sourceSqlitePath) {
  if (!sourceSqlitePath) throw new Error('A source SQLite path is required.');
  return new DatabaseSync(resolve(sourceSqlitePath), { readOnly: true });
}
export function inspectSource(sourceSqlitePath) {
  const source = openSource(sourceSqlitePath);
  try {
    source.exec('BEGIN');
    assertSourceHealthy(source);
    const tables = sourceTables(source);
    return { tables: Object.fromEntries(tables.map(table => [table.name, table.count])), ignoredTables: ignoredTables(source), totalRows: tables.reduce((sum, table) => sum + table.count, 0) };
  } finally { source.close(); }
}
function ignoredTables(source) {
  return source.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(row => row.name).filter(name => !userTable(name));
}

const schemaObjectQuery = "SELECT type,name,tbl_name,sql FROM sqlite_master WHERE type IN ('table','trigger','view','index') AND sql IS NOT NULL ORDER BY type,name";
function schemaObjectCatalog(rows) {
  return rows.filter(row => userTable(row.tbl_name) && !row.name.startsWith('sqlite_autoindex_')).map(row => [
    row.type, row.name, row.tbl_name,
    // Collapse layout whitespace only. Spaces inside strings and quoted
    // identifiers can change behavior and must remain byte-for-byte intact.
    row.sql.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|--[^\r\n]*(?:\r?\n|$)|\/\*[\s\S]*?\*\/|\s+/g,
      token => /^\s/.test(token) ? ' ' : token).trim(),
  ]);
}
function canonicalSchemaObjects(migrations) {
  const canonical = new DatabaseSync(':memory:');
  try {
    for (const migration of migrations) canonical.exec(migration.sql);
    return schemaObjectCatalog(canonical.prepare(schemaObjectQuery).all());
  } finally { canonical.close(); }
}
function assertSchemaObjects(actual, canonical, label) {
  if (JSON.stringify(actual) !== JSON.stringify(canonical)) {
    // Neither object SQL nor names are exposed: literals may contain secrets.
    throw new Error(`${label} schema drift detected; application tables, triggers, views, or indexes differ from canonical migrations.`);
  }
}

async function validateTarget(tx) {
  if ((await tx.execute('PRAGMA foreign_key_check')).rows.length) throw new Error('Target foreign key check failed.');
  const integrity = (await tx.execute('PRAGMA integrity_check')).rows;
  if (integrity.length !== 1 || Object.values(integrity[0])[0] !== 'ok') throw new Error('Target integrity check failed.');
}
async function assertEmptyTarget(executor) {
  const tables = (await executor.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")).rows.filter(row => userTable(row.name));
  for (const table of tables) {
    if (Number((await executor.execute(`SELECT count(*) n FROM ${quote(table.name)}`)).rows[0].n)) {
      throw new Error(`Target is not empty: ${table.name}. Refusing to overwrite records.`);
    }
  }
  return tables;
}
function sameLocalFile(first, second) {
  // Resolve symlinks and also catch two hard links to the same local database.
  const a = statSync(first), b = statSync(second);
  return realpathSync(first) === realpathSync(second) || (a.ino !== 0 && a.dev === b.dev && a.ino === b.ino);
}
function tableOrder(source, tables) {
  const remaining = new Map(tables.map(table => [table.name, table]));
  const output = [];
  while (remaining.size) {
    const ready = [...remaining.values()].filter(table => source.prepare(`PRAGMA foreign_key_list(${quote(table.name)})`).all()
      .every(fk => fk.table === table.name || !remaining.has(fk.table)));
    // Cycles are safe because constraints are deferred and verified before commit.
    const next = ready.length ? ready : [remaining.values().next().value];
    for (const table of next) { remaining.delete(table.name); output.push(table); }
  }
  return output;
}
function contentQuery(table) {
  const expressions = table.rowid ? [`CAST(${table.rowid} AS TEXT) AS "__migration_rowid"`] : [];
  for (const [index, column] of table.columns.entries()) {
    const name = quote(column.name);
    expressions.push(`typeof(${name}) AS "t${index}"`, `CASE WHEN typeof(${name})='integer' THEN CAST(${name} AS TEXT) ELSE ${name} END AS "v${index}"`);
  }
  const order = table.rowid ? table.rowid : table.columns.filter(column => Number(column.pk)).sort((a, b) => Number(a.pk) - Number(b.pk)).map(column => quote(column.name)).join(',');
  return `SELECT ${expressions.join(',')} FROM ${quote(table.name)}${order ? ` ORDER BY ${order}` : ''}`;
}
function hashRows(rows) {
  const hash = createHash('sha256');
  for (const row of rows) {
    hash.update(JSON.stringify(Object.values(row).map(value => value instanceof ArrayBuffer ? Buffer.from(value).toString('base64') : ArrayBuffer.isView(value) ? Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString('base64') : value)));
    hash.update('\n');
  }
  return hash.digest('hex');
}

/** Copy a stable read-only SQLite snapshot into an empty libSQL application schema.
 * Schema initialization, imported rows and trigger restoration commit together.
 * A failed copy rolls back all target changes. No source writes or seed data.
 */
export async function copyDatabase({ sourceSqlitePath, target, migrationsDirectory }) {
  if (!target) throw new Error('A target libSQL client is required.');
  const migrations = await readMigrations(migrationsDirectory);
  return serial(async () => {
    const source = openSource(sourceSqlitePath);
    try {
      source.exec('BEGIN');
      assertSourceHealthy(source);
      const tables = sourceTables(source);
      const canonicalObjects = canonicalSchemaObjects(migrations);
      const sourceObjects = schemaObjectCatalog(source.prepare(schemaObjectQuery).all());
      // Historical exports can predate the additive assurance tables. They must
      // still match the entire supported legacy schema, including its guards.
      const assuranceStart = migrations.findIndex(item => item.name === '0006_assurance_intake.sql');
      const legacyObjects = assuranceStart > 0 ? canonicalSchemaObjects(migrations.slice(0, assuranceStart)) : null;
      if (!legacyObjects || JSON.stringify(sourceObjects) !== JSON.stringify(legacyObjects)) {
        assertSchemaObjects(sourceObjects, canonicalObjects, 'Source');
      }
      const databases = (await target.execute('PRAGMA database_list')).rows;
      if (target.protocol === 'file' && databases.some(database => database.file && sameLocalFile(sourceSqlitePath, database.file))) {
        throw new Error('Target must be a different database from the read-only source.');
      }
      return await transaction(target, async tx => {
        // Check under the write lock before applying any pending migration.
        await assertEmptyTarget(tx);
        const schema = await applyOnTransaction(tx, migrations);
        const targetTables = await assertEmptyTarget(tx);
        // Validate every source column before changing triggers or inserting rows.
        for (const table of tables) {
          if (!targetTables.some(candidate => candidate.name === table.name)) throw new Error(`Source table missing from target schema: ${table.name}`);
          const targetColumns = (await tx.execute(`PRAGMA table_xinfo(${quote(table.name)})`)).rows;
          for (const column of table.columns) {
            const match = targetColumns.find(candidate => candidate.name === column.name);
            if (!match || String(match.type).toUpperCase() !== String(column.type).toUpperCase() || Number(match.hidden) !== Number(column.hidden)) throw new Error(`Source column differs from target schema: ${table.name}.${column.name}`);
          }
        }
        assertSchemaObjects(schemaObjectCatalog((await tx.execute(schemaObjectQuery)).rows), canonicalObjects, 'Target');
        const triggers = (await tx.execute("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY rowid")).rows;
        for (const trigger of triggers) await tx.execute(`DROP TRIGGER ${quote(trigger.name)}`);
        const counts = {}, hashes = {};
        for (const table of tableOrder(source, tables)) {
          const columns = table.columns.filter(column => Number(column.hidden) === 0).map(column => column.name);
          const select = `${table.rowid ? `CAST(${table.rowid} AS TEXT) AS ${quote(table.rowidAlias)},` : ''}${columns.map(quote).join(',')}`;
          const rows = sourceStatement(source, `SELECT ${select} FROM ${quote(table.name)}${table.rowid ? ` ORDER BY ${table.rowid}` : ''}`).iterate();
          const insertColumns = [...(table.rowid ? [table.rowid] : []), ...columns];
          const sql = `INSERT INTO ${quote(table.name)} (${insertColumns.map(quote).join(',')}) VALUES (${insertColumns.map(() => '?').join(',')})`;
          let batch = [];
          for (const row of rows) {
            const args = [...(table.rowid ? [BigInt(row[table.rowidAlias])] : []), ...columns.map(name => row[name])];
            batch.push({ sql, args });
            if (batch.length === 50) { await tx.batch(batch); batch = []; }
          }
          if (batch.length) await tx.batch(batch);
          const count = Number((await tx.execute(`SELECT count(*) n FROM ${quote(table.name)}`)).rows[0].n);
          if (count !== table.count) throw new Error(`Row count differs after copy: ${table.name}`);
          const query = contentQuery(table);
          const expectedHash = hashRows(source.prepare(query).iterate());
          const actualHash = hashRows((await tx.execute(query)).rows);
          if (actualHash !== expectedHash) throw new Error(`Content verification failed: ${table.name}`);
          counts[table.name] = count;
          hashes[table.name] = actualHash;
        }
        for (const trigger of triggers) await tx.executeMultiple(trigger.sql);
        const restored = (await tx.execute("SELECT name,sql FROM sqlite_master WHERE type='trigger' ORDER BY rowid")).rows;
        if (JSON.stringify(restored.map(row => [row.name, row.sql])) !== JSON.stringify(triggers.map(row => [row.name, row.sql]))) throw new Error('Trigger restoration verification failed.');
        await validateTarget(tx);
        return { ...schema, tables: counts, contentHashes: hashes, ignoredTables: ignoredTables(source), totalRows: Object.values(counts).reduce((sum, count) => sum + count, 0) };
      });
    } finally { source.close(); }
  });
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  let source, copy = false, dryRun = false;
  for (let index = 0; index < argv.length; index++) {
    if (argv[index] === '--source') { source = argv[++index]; if (!source || source.startsWith('--')) throw new Error('--source requires a SQLite file path.'); }
    else if (argv[index] === '--copy') copy = true;
    else if (argv[index] === '--dry-run') dryRun = true;
    else throw new Error(`Unknown argument: ${argv[index]}`);
  }
  if (copy && dryRun) throw new Error('Choose --copy or --dry-run.');
  if ((copy || dryRun) && !source) throw new Error('--copy and --dry-run require --source.');
  if (source && !copy && !dryRun) throw new Error('Use --source with --dry-run or --copy.');
  if (dryRun) return inspectSource(source);
  if (!env.TURSO_DATABASE_URL) throw new Error('TURSO_DATABASE_URL is required.');
  if (!env.TURSO_AUTH_TOKEN && !env.TURSO_DATABASE_URL.startsWith('file:')) throw new Error('TURSO_AUTH_TOKEN is required for a remote target.');
  const client = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN, intMode: 'bigint' });
  try { return copy ? await copyDatabase({ sourceSqlitePath: source, target: client }) : await applyMigrations(client); }
  finally { client.close(); }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().then(result => console.log(JSON.stringify(result))).catch(error => {
    // Drivers can include SQL values/URLs in error details; never print those.
    const safe = error instanceof Error && /^(No schema|Schema migration|Source |Target |Unsupported virtual|Cannot access|Content verification|Row count|Trigger restoration|A source|A target|Unknown argument|Choose |Use --source|--source|--copy|TURSO_)/.test(error.message);
    console.error(safe ? error.message : 'Database migration failed; target copy was rolled back. Check schema compatibility and connectivity.');
    process.exitCode = 1;
  });
}
