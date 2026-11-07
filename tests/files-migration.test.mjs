import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

import * as api from '../scripts/files-migrate.mjs';
const hash = data => createHash('sha256').update(data).digest('hex');
const key = 'org/lot/550e8400-e29b-41d4-a716-446655440000';

async function fixture(t, { demo = true } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'giu-lo-files-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config = { database: join(directory, 'source.sqlite'), metadata: join(directory, 'metadata.sqlite'), blobs: join(directory, 'blobs'), mode: 'dry-run' };
  await mkdir(config.blobs);
  const db = new DatabaseSync(config.database);
  db.exec('CREATE TABLE documents(id TEXT PRIMARY KEY,storage_key TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL)');
  db.prepare('INSERT INTO documents VALUES (?,?,?,?)').run('private-document-id', key, 'application/pdf', 3);
  if (demo) db.exec("INSERT INTO documents VALUES ('synthetic','__demo__','application/pdf',9999)");
  db.close();
  const metadata = new DatabaseSync(config.metadata);
  metadata.exec('CREATE TABLE _mf_objects(key TEXT PRIMARY KEY,blob_id TEXT NOT NULL,size INTEGER NOT NULL,http_metadata TEXT)');
  metadata.prepare('INSERT INTO _mf_objects VALUES (?,?,?,?)').run(key, 'object-1', 3, '{"contentType":"application/pdf"}');
  metadata.close();
  await writeFile(join(config.blobs, 'object-1'), 'abc');
  const before = await Promise.all([config.database, config.metadata, join(config.blobs, 'object-1')].map(path => readFile(path)));
  return { config, directory, before, async unchanged() { assert.deepEqual(await Promise.all([config.database, config.metadata, join(config.blobs, 'object-1')].map(path => readFile(path))), before); } };
}

function change(path, sql, ...args) {
  const db = new DatabaseSync(path);
  try { db.prepare(sql).run(...args); } finally { db.close(); }
}

function storage(initial = []) {
  const objects = new Map(initial.map(([name, value]) => [name, Buffer.from(value)]));
  const calls = { gets: 0, puts: 0 };
  const sdk = {
    async get(name, options) {
      calls.gets++;
      assert.equal(options.access, 'private');
      assert.equal(options.useCache, false);
      assert.equal(options.token, 'private-test-token');
      const body = objects.get(name);
      if (!body) return null;
      return { statusCode: 200, stream: new Response(body).body, headers: new Headers(), blob: { url: 'https://example.private.blob.vercel-storage.com/' + name, downloadUrl: 'https://example.private.blob.vercel-storage.com/' + name + '?download=1', pathname: name, contentDisposition: '', cacheControl: '', uploadedAt: new Date(), etag: 'etag', contentType: 'application/pdf', size: body.length } };
    },
    async put(name, body, options) {
      calls.puts++;
      assert.equal(process.env.VERCEL_BLOB_RETRIES, '0');
      assert.equal(options.access, 'private');
      assert.equal(options.addRandomSuffix, false);
      assert.equal(options.allowOverwrite, false);
      assert.equal(options.multipart, false);
      assert.equal(options.token, 'private-test-token');
      assert.equal(options.contentType, 'application/pdf');
      if (objects.has(name)) throw new Error('exists');
      objects.set(name, Buffer.from(body));
      return { pathname: name, url: 'https://example.private.blob.vercel-storage.com/' + name };
    },
  };
  return { sdk, objects, calls };
}

test('manifest preserves exact document keys and digests, skips demo binaries and leaves sources untouched', async t => {
  assert.equal(typeof api.buildFileManifest, 'function', 'file manifest behavior is missing');
  const f = await fixture(t);
  const manifest = await api.buildFileManifest(f.config);
  assert.equal(manifest.documentCount, 2);
  assert.equal(manifest.skippedDemoCount, 1);
  assert.equal(manifest.fileCount, 1);
  assert.equal(manifest.totalBytes, 3);
  assert.deepEqual(Object.keys(manifest.files), [key]);
  assert.equal(manifest.files[key].sha256, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.deepEqual(manifest.files[key].documents, [{ id: 'private-document-id', storageKey: key, mime: 'application/pdf', size: 3 }]);
  await f.unchanged();
});

test('dry run hashes all source bytes without contacting Blob', async t => {
  const f = await fixture(t);
  const target = storage();
  const result = await api.migrateFiles(f.config, target.sdk);
  assert.equal(result.mode, 'dry-run');
  assert.equal(result.fileCount, 1);
  assert.equal(result.copiedCount, 0);
  assert.equal(target.calls.gets, 0);
  assert.equal(target.calls.puts, 0);
  await f.unchanged();
});

test('copy uploads private content at the original key, verifies bytes and resumes without rewriting', async t => {
  const f = await fixture(t);
  const target = storage();
  const config = { ...f.config, mode: 'copy', token: 'private-test-token' };
  const priorRetries = process.env.VERCEL_BLOB_RETRIES;
  const first = await api.migrateFiles(config, target.sdk);
  assert.equal(first.copiedCount, 1);
  assert.equal(first.existingCount, 0);
  assert.equal(target.objects.get(key).toString(), 'abc');
  assert.equal(target.calls.gets, 2);
  assert.equal(target.calls.puts, 1);
  assert.equal(process.env.VERCEL_BLOB_RETRIES, priorRetries);
  const second = await api.migrateFiles(config, target.sdk);
  assert.equal(second.copiedCount, 0);
  assert.equal(second.existingCount, 1);
  assert.equal(target.calls.puts, 1);
  await f.unchanged();
});

test('existing different bytes fail without overwriting even when byte lengths match', async t => {
  const f = await fixture(t);
  const target = storage([[key, 'xyz']]);
  await assert.rejects(api.migrateFiles({ ...f.config, mode: 'copy', token: 'private-test-token' }, target.sdk), /TARGET_CONFLICT/);
  assert.equal(target.objects.get(key).toString(), 'xyz');
  assert.equal(target.calls.puts, 0);
  await f.unchanged();
});

for (const [name, mutate, failure] of [
  ['missing metadata', f => change(f.config.metadata, 'DELETE FROM _mf_objects'), 'SOURCE_METADATA_MISSING'],
  ['missing object', f => rm(join(f.config.blobs, 'object-1')), 'SOURCE_FILE_MISSING'],
  ['wrong document size', f => change(f.config.database, 'UPDATE documents SET size=4 WHERE storage_key<>?', '__demo__'), 'SOURCE_SIZE_MISMATCH'],
  ['wrong object size', f => writeFile(join(f.config.blobs, 'object-1'), 'abcd'), 'SOURCE_SIZE_MISMATCH'],
  ['wrong metadata size', f => change(f.config.metadata, 'UPDATE _mf_objects SET size=4'), 'SOURCE_SIZE_MISMATCH'],
  ['path traversal', f => change(f.config.metadata, 'UPDATE _mf_objects SET blob_id=?', '../outside'), 'SOURCE_PATH_UNSAFE'],
]) test(`preflight rejects ${name} before any target write`, async t => {
  const f = await fixture(t);
  await mutate(f);
  const target = storage();
  await assert.rejects(api.migrateFiles({ ...f.config, mode: 'copy', token: 'private-test-token' }, target.sdk), new RegExp(failure));
  assert.equal(target.calls.puts, 0);
});

test('preflight rejects a symlink escape from the blobs directory', async t => {
  const f = await fixture(t);
  const outside = join(f.directory, 'outside');
  await mkdir(outside);
  await writeFile(join(outside, 'secret'), 'abc');
  await symlink(outside, join(f.config.blobs, 'escape'), 'junction');
  change(f.config.metadata, 'UPDATE _mf_objects SET blob_id=?', 'escape/secret');
  await assert.rejects(api.buildFileManifest(f.config), /SOURCE_PATH_UNSAFE/);
});

test('post-upload digest mismatch is reported and source remains intact', async t => {
  const f = await fixture(t);
  const target = storage();
  const put = target.sdk.put;
  target.sdk.put = async (...args) => { const result = await put(...args); target.objects.set(key, Buffer.from('xyz')); return result; };
  await assert.rejects(api.migrateFiles({ ...f.config, mode: 'copy', token: 'private-test-token' }, target.sdk), /TARGET_VERIFY_FAILED/);
  assert.equal(target.calls.puts, 1);
  await f.unchanged();
});

test('interruption after an accepted upload does not retry and the next run verifies/resumes it', async t => {
  const f = await fixture(t);
  const target = storage();
  const put = target.sdk.put;
  target.sdk.put = async (...args) => { await put(...args); throw new Error('private document key and token must not leak'); };
  const config = { ...f.config, mode: 'copy', token: 'private-test-token' };
  await assert.rejects(api.migrateFiles(config, target.sdk), /COPY_INTERRUPTED/);
  assert.equal(target.calls.puts, 1);
  target.sdk.put = put;
  assert.equal((await api.migrateFiles(config, target.sdk)).existingCount, 1);
  assert.equal(target.calls.puts, 1);
  await f.unchanged();
});

test('CLI prints counts only and refuses copy without credentials', async t => {
  const f = await fixture(t);
  const out = [], err = [];
  const options = { env: {}, stdout: text => out.push(text), stderr: text => err.push(text) };
  const args = ['--database', f.config.database, '--metadata', f.config.metadata, '--blobs', f.config.blobs];
  assert.equal(await api.main([...args, '--dry-run'], options), 0);
  assert.deepEqual(JSON.parse(out.join('')), { mode: 'dry-run', documentCount: 2, skippedDemoCount: 1, fileCount: 1, totalBytes: 3, copiedCount: 0, existingCount: 0 });
  assert.equal(await api.main([...args, '--copy'], options), 1);
  assert.match(err.join(''), /TOKEN_REQUIRED/);
  for (const secret of [key, 'private-document-id', f.directory, hash('abc')]) assert.ok(![...out, ...err].join('').includes(secret));
  await f.unchanged();
});

test('CLI suppresses provider error values after an interrupted write', async t => {
  const f = await fixture(t);
  const target = storage();
  target.sdk.put = async () => { throw new Error(`${key} private-test-token ${f.directory}`); };
  const out = [], err = [];
  const status = await api.main(['--database', f.config.database, '--metadata', f.config.metadata, '--blobs', f.config.blobs, '--copy'], {
    env: { BLOB_READ_WRITE_TOKEN: 'private-test-token' },
    stdout: text => out.push(text), stderr: text => err.push(text), sdk: target.sdk,
  });
  assert.equal(status, 1);
  assert.deepEqual(out, []);
  assert.deepEqual(err, ['COPY_INTERRUPTED\n']);
  await f.unchanged();
});

test('documents sharing a key are exported once with both document records retained', async t => {
  const f = await fixture(t);
  change(f.config.database, 'INSERT INTO documents VALUES (?,?,?,?)', 'second-private-id', key, 'application/pdf', 3);
  const manifest = await api.buildFileManifest(f.config);
  assert.equal(manifest.documentCount, 3);
  assert.equal(manifest.fileCount, 1);
  assert.equal(manifest.files[key].documents.length, 2);
  const target = storage();
  const result = await api.migrateFiles({ ...f.config, mode: 'copy', token: 'private-test-token' }, target.sdk);
  assert.equal(result.copiedCount, 1);
  assert.equal(target.calls.puts, 1);
});

test('an aborted run writes nothing and reports no completed counts', async t => {
  const f = await fixture(t);
  const target = storage();
  await assert.rejects(api.migrateFiles({ ...f.config, mode: 'copy', token: 'private-test-token', signal: AbortSignal.abort() }, target.sdk), /COPY_INTERRUPTED/);
  assert.equal(target.calls.puts, 0);
  await f.unchanged();
});
