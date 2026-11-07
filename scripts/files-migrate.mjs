import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep, win32 } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_FILE_SOURCES = Object.freeze({
  database: resolve(root, '.wrangler/state/v3/d1/miniflare-D1DatabaseObject/faaf2b0445ab934c3aac48ddf0cdfade8f9bac050be98993748742cdd2cb05fb.sqlite'),
  metadata: resolve(root, '.wrangler/state/v3/r2/miniflare-R2BucketObject/49e6826fd41b4990fd0dd7b3ba19a3021a358ffb618ea1ab8f4454a592996ae7.sqlite'),
  blobs: resolve(root, '.wrangler/state/v3/r2/site-creator-r2/blobs'),
});

// Error messages deliberately contain no document values, filenames or tokens.
class MigrationError extends Error {
  constructor(code) { super(code); this.name = 'FileMigrationError'; this.code = code; }
}
const fail = code => { throw new MigrationError(code); };
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const within = (base, path) => { const part = relative(base, path); return part !== '' && !isAbsolute(part) && part !== '..' && !part.startsWith(`..${sep}`); };
const validSize = value => Number.isSafeInteger(value) && value >= 0;
function aborted(signal) { if (signal?.aborted) fail('COPY_INTERRUPTED'); }

function assertKey(key) {
  if (typeof key !== 'string' || !key || key.includes('\\') || key.startsWith('/') || win32.isAbsolute(key) || /[\u0000-\u001f\u007f?#]/.test(key) || key.split('/').some(part => !part || part === '.' || part === '..')) fail('SOURCE_KEY_UNSAFE');
}

async function sourceBytes(blobsRoot, blobId) {
  if (typeof blobId !== 'string' || !blobId || blobId.includes('\\') || isAbsolute(blobId) || win32.isAbsolute(blobId) || blobId.split('/').some(part => !part || part === '.' || part === '..') || /[\u0000-\u001f\u007f:]/.test(blobId)) fail('SOURCE_PATH_UNSAFE');
  const path = resolve(blobsRoot, blobId);
  if (!within(blobsRoot, path)) fail('SOURCE_PATH_UNSAFE');
  try {
    // Reject symlinks/junctions along the entire object path, including links
    // inside the root. Checking the final resolved path also catches escapes.
    let cursor = blobsRoot;
    for (const part of relative(blobsRoot, path).split(sep)) {
      cursor = resolve(cursor, part);
      if ((await lstat(cursor)).isSymbolicLink()) fail('SOURCE_PATH_UNSAFE');
    }
    const canonical = await realpath(path);
    if (!within(blobsRoot, canonical)) fail('SOURCE_PATH_UNSAFE');
    const file = await open(canonical, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      if (!(await file.stat()).isFile()) fail('SOURCE_PATH_UNSAFE');
      return await file.readFile();
    } finally { await file.close(); }
  } catch (error) {
    if (error instanceof MigrationError) throw error;
    fail(error.code === 'ENOENT' ? 'SOURCE_FILE_MISSING' : 'SOURCE_FILE_UNREADABLE');
  }
}

/** Private in-memory manifest: never print or commit its document values.
 * Both SQLite inputs are opened read-only. No storage_key values are rewritten.
 * Stop the source application (or use a consistent owner-exported snapshot)
 * before running this migration so database and object files remain stable.
 */
export async function buildFileManifest(config = {}) {
  const sources = { ...DEFAULT_FILE_SOURCES, ...config };
  let database, metadata;
  try {
    aborted(sources.signal);
    const blobsRoot = await realpath(resolve(sources.blobs));
    if (!(await lstat(blobsRoot)).isDirectory()) fail('SOURCE_PATH_UNSAFE');
    database = new DatabaseSync(resolve(sources.database), { readOnly: true });
    metadata = new DatabaseSync(resolve(sources.metadata), { readOnly: true });
    database.exec('BEGIN');
    metadata.exec('BEGIN');
    const documents = database.prepare('SELECT id,storage_key,mime,size FROM documents ORDER BY id').all();
    const lookup = metadata.prepare('SELECT blob_id,size,http_metadata FROM _mf_objects WHERE key=?');
    const manifest = { files: Object.create(null), documentCount: documents.length, skippedDemoCount: 0, fileCount: 0, totalBytes: 0, blobsRoot };
    for (const document of documents) {
      aborted(sources.signal);
      if (document.storage_key === '__demo__') { manifest.skippedDemoCount++; continue; }
      assertKey(document.storage_key);
      if (typeof document.id !== 'string' || typeof document.mime !== 'string' || !document.mime || !validSize(document.size)) fail('SOURCE_DOCUMENT_INVALID');
      const record = { id: document.id, storageKey: document.storage_key, mime: document.mime, size: document.size };
      const existing = manifest.files[document.storage_key];
      if (existing) {
        if (existing.size !== document.size || existing.contentType !== document.mime) fail('SOURCE_DOCUMENT_CONFLICT');
        existing.documents.push(record);
        continue;
      }
      const object = lookup.get(document.storage_key);
      if (!object) fail('SOURCE_METADATA_MISSING');
      if (!validSize(object.size) || object.size !== document.size) fail('SOURCE_SIZE_MISMATCH');
      const bytes = await sourceBytes(blobsRoot, object.blob_id);
      if (bytes.length !== document.size) fail('SOURCE_SIZE_MISMATCH');
      manifest.files[document.storage_key] = { documents: [record], blobId: object.blob_id, size: document.size, contentType: document.mime, sha256: digest(bytes) };
      manifest.fileCount++;
      manifest.totalBytes += bytes.length;
      if (!Number.isSafeInteger(manifest.totalBytes)) fail('SOURCE_SIZE_INVALID');
    }
    return manifest;
  } catch (error) {
    if (error instanceof MigrationError) throw error;
    fail('SOURCE_PREFLIGHT_FAILED');
  } finally { metadata?.close(); database?.close(); }
}

function summary(manifest, mode) {
  return { mode, documentCount: manifest.documentCount, skippedDemoCount: manifest.skippedDemoCount, fileCount: manifest.fileCount, totalBytes: manifest.totalBytes, copiedCount: 0, existingCount: 0 };
}

async function targetMatches(result, file, key, signal) {
  if (!result || result.statusCode !== 200 || !result.stream || result.blob?.pathname !== key || result.blob.size !== file.size) {
    if (result?.stream) await result.stream.cancel();
    return false;
  }
  const hash = createHash('sha256');
  let bytes = 0;
  // Hash streams without buffering a second copy of the remote object.
  for await (const chunk of result.stream) {
    aborted(signal);
    bytes += chunk.byteLength;
    if (bytes > file.size) return false;
    hash.update(chunk);
  }
  return bytes === file.size && hash.digest('hex') === file.sha256;
}

// SDK retry control is process-wide in @vercel/blob 2.8.x. Serialize copy runs
// in this process so one run cannot restore another run's retry setting early.
let pendingCopy = Promise.resolve();
function serialCopy(operation) {
  const result = pendingCopy.then(operation);
  pendingCopy = result.catch(() => {});
  return result;
}

/** Preflight everything first; copy only absent private targets. Existing targets
 * must match SHA-256 and size. An upload is counted only after origin readback.
 * A rejected/interrupted request is never retried here; rerun to verify/resume.
 * Optional sdk={get,put} is a test seam, using the @vercel/blob SDK contracts.
 */
export async function migrateFiles(config = {}, sdk) {
  const mode = config.mode ?? 'dry-run';
  if (!['dry-run', 'copy'].includes(mode)) fail('MODE_INVALID');
  const token = config.token ?? process.env.BLOB_READ_WRITE_TOKEN;
  if (mode === 'copy' && !token) fail('TOKEN_REQUIRED');
  const manifest = await buildFileManifest(config);
  const counts = summary(manifest, mode);
  if (mode === 'dry-run') return counts;
  return serialCopy(async () => {
    const previousRetries = process.env.VERCEL_BLOB_RETRIES;
    process.env.VERCEL_BLOB_RETRIES = '0';
    try {
      const provider = sdk ?? await import('@vercel/blob');
      const options = { access: 'private', token, useCache: false, abortSignal: config.signal };
      for (const [key, file] of Object.entries(manifest.files)) {
        aborted(config.signal);
        const bytes = await sourceBytes(manifest.blobsRoot, file.blobId);
        if (bytes.length !== file.size || digest(bytes) !== file.sha256) fail('SOURCE_CHANGED');
        const existing = await provider.get(key, options);
        if (existing !== null) {
          if (!(await targetMatches(existing, file, key, config.signal))) fail('TARGET_CONFLICT');
          counts.existingCount++;
          continue;
        }
        aborted(config.signal);
        await provider.put(key, bytes, { access: 'private', token, contentType: file.contentType, addRandomSuffix: false, allowOverwrite: false, multipart: false, abortSignal: config.signal });
        if (!(await targetMatches(await provider.get(key, options), file, key, config.signal))) fail('TARGET_VERIFY_FAILED');
        counts.copiedCount++;
      }
      aborted(config.signal);
      return counts;
    } catch (error) {
      if (error instanceof MigrationError) throw error;
      fail('COPY_INTERRUPTED');
    } finally {
      if (previousRetries === undefined) delete process.env.VERCEL_BLOB_RETRIES;
      else process.env.VERCEL_BLOB_RETRIES = previousRetries;
    }
  });
}

/** CLI returns exit status; output is counts or a safe failure code only. */
export async function main(argv = process.argv.slice(2), { env = process.env, stdout = text => process.stdout.write(text), stderr = text => process.stderr.write(text), sdk } = {}) {
  try {
    const config = {};
    for (let index = 0; index < argv.length; index++) {
      const flag = argv[index];
      if (['--database', '--metadata', '--blobs'].includes(flag)) {
        const name = flag.slice(2);
        if (config[name] || !argv[index + 1] || argv[index + 1].startsWith('--')) fail('ARGUMENT_INVALID');
        config[name] = argv[++index];
      } else if (flag === '--dry-run' || flag === '--copy') {
        if (config.mode) fail('ARGUMENT_INVALID');
        config.mode = flag === '--copy' ? 'copy' : 'dry-run';
      } else fail('ARGUMENT_INVALID');
    }
    if (!config.mode) fail('MODE_REQUIRED');
    if (config.mode === 'copy' && !env.BLOB_READ_WRITE_TOKEN) fail('TOKEN_REQUIRED');
    config.token = env.BLOB_READ_WRITE_TOKEN;
    const result = await migrateFiles(config, sdk);
    stdout(`${JSON.stringify(result)}\n`);
    return 0;
  } catch (error) {
    stderr(`${error instanceof MigrationError ? error.code : 'MIGRATION_FAILED'}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = await main();
