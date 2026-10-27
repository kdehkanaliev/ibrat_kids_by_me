#!/usr/bin/env node
'use strict';

/**
 * Resumable S3 file migration: old account/bucket -> new account/bucket.
 *
 * SAFETY
 *  - Never deletes source objects.
 *  - Never overwrites an existing destination object with different bytes.
 *  - Only marks an object migrated after the destination copy is verified.
 *  - Resumable via a persistent JSONL manifest.
 *
 * Usage:
 *   node scripts/s3-migration/migrate.js --dry-run
 *   node scripts/s3-migration/migrate.js --execute
 *
 * Flags:
 *   --execute              Actually download/upload (default is dry-run).
 *   --dry-run              Force dry-run.
 *   --inventory <dir>      Inventory dir (default <workdir>/inventory).
 *   --manifest <file>      Manifest path (default <workdir>/manifest.jsonl).
 *   --concurrency N        Parallel objects (default from config).
 *   --limit N              Process at most N objects.
 *   --keys <file>          Only process object keys listed (one per line).
 *   --include-missing      Attempt keys the inventory marked unreachable.
 *   --help
 *
 * Environment (see config.js):
 *   SOURCE_AWS_REGION, SOURCE_AWS_BUCKET(+optional creds)
 *   AWS_REGION, AWS_S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');

const {
  S3Client,
  HeadObjectCommand,
  GetObjectCommand,
} = require('@aws-sdk/client-s3');
const { Upload } = require('@aws-sdk/lib-storage');

const { config, destinationUrlFactory, sourceUrlFactory, describe } = require('./config');
const { mapLimit, ensureDir, retry } = require('./lib');

function isRetryableDownloadError(err) {
  const m = /source GET (\d{3})/.exec((err && err.message) || '');
  if (m) {
    const status = parseInt(m[1], 10);
    return status === 408 || status === 429 || status >= 500;
  }
  return true; // network-level failures (fetch failed, aborted, socket reset)
}

function isRetryableUploadError(err) {
  const name = (err && err.name) || '';
  const permanent = new Set([
    'AccessDenied',
    'NoSuchBucket',
    'InvalidAccessKeyId',
    'SignatureDoesNotMatch',
    'InvalidBucketName',
    'CredentialsProviderError',
  ]);
  if (permanent.has(name)) return false;
  const status = err && err.$metadata && err.$metadata.httpStatusCode;
  if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) return false;
  return true;
}

function backoffLogger(label, key) {
  return (error, attempt, delay) => {
    console.warn(`  retry ${label} [${key}] attempt=${attempt} delay=${delay}ms reason=${(error && error.message) || error}`);
  };
}

const SOURCE_MISSING_STATUS = 'source-missing';

function parseArgs(argv) {
  const args = {
    execute: false,
    dryRun: false,
    inventory: path.join(config.workdir, 'inventory'),
    manifest: path.join(config.workdir, 'manifest.jsonl'),
    concurrency: config.concurrency,
    limit: null,
    keys: null,
    includeMissing: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--execute') args.execute = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--inventory') args.inventory = argv[++i];
    else if (a === '--manifest') args.manifest = argv[++i];
    else if (a === '--concurrency') args.concurrency = parseInt(argv[++i], 10);
    else if (a === '--limit') args.limit = parseInt(argv[++i], 10);
    else if (a === '--keys') args.keys = argv[++i];
    else if (a === '--include-missing') args.includeMissing = true;
    else if (a === '--help' || a === '-h') args.help = true;
  }
  if (args.dryRun) args.execute = false;
  return args;
}

function help() {
  console.log(`S3 migration (old bucket -> new bucket)

  --execute            perform download/upload (default: dry-run)
  --dry-run            report only, no writes
  --inventory <dir>    inventory directory
  --manifest <file>    manifest path
  --concurrency N      parallel objects
  --limit N            cap number of objects
  --keys <file>        only these keys (one per line)
  --include-missing    retry inventory-unreachable keys
`);
}

function makeDestinationClient() {
  const { region, accessKeyId, secretAccessKey } = config.destination;
  if (!region || !config.destination.bucket) {
    throw new Error('Destination AWS_REGION and AWS_S3_BUCKET must be configured');
  }
  const opts = { region };
  if (accessKeyId && secretAccessKey) {
    opts.credentials = { accessKeyId, secretAccessKey };
  }
  return new S3Client(opts);
}

function makeSourceClient() {
  const { region, accessKeyId, secretAccessKey } = config.source;
  if (!accessKeyId || !secretAccessKey) return null;
  return new S3Client({ region, credentials: { accessKeyId, secretAccessKey } });
}

function loadManifest(manifestPath) {
  const done = new Map();
  if (fs.existsSync(manifestPath)) {
    const lines = fs.readFileSync(manifestPath, 'utf8').split('\n');
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const entry = JSON.parse(line);
        if (entry && entry.status && !entry.status.startsWith('failed')) {
          done.set(entry.key, entry);
        }
      } catch (_) {
        // ignore malformed trailing line
      }
    }
  }
  return done;
}

function appendManifest(manifestPath, entry) {
  fs.appendFileSync(manifestPath, JSON.stringify(entry) + '\n');
}

function readObjects(inventoryDir) {
  const file = path.join(inventoryDir, 'objects.json');
  if (!fs.existsSync(file)) {
    throw new Error(`Inventory not found at ${file}. Run inventory.js first.`);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function readKeyFilter(keysFile) {
  if (!keysFile) return null;
  const content = fs.readFileSync(keysFile, 'utf8');
  const set = new Set(
    content
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#')),
  );
  return set;
}

async function hashStream(stream) {
  const hash = crypto.createHash('sha256');
  let size = 0;
  const counter = new Transform({
    transform(chunk, _enc, cb) {
      hash.update(chunk);
      size += chunk.length;
      cb(null, chunk);
    },
  });
  await pipeline(stream, counter, new Transform({ transform: (_c, _e, cb) => cb() }));
  return { sha256: hash.digest('hex'), size };
}

async function downloadToFile({ sourceClient, url, destFile, timeoutMs = 120000 }) {
  ensureDir(path.dirname(destFile));
  const hash = crypto.createHash('sha256');
  let size = 0;
  const counter = new Transform({
    transform(chunk, _enc, cb) {
      hash.update(chunk);
      size += chunk.length;
      cb(null, chunk);
    },
  });

  if (sourceClient) {
    const res = await sourceClient.send(
      new GetObjectCommand({
        Bucket: config.source.bucket,
        Key: keyFromUrl(url),
      }),
    );
    await pipeline(res.Body, counter, fs.createWriteStream(destFile));
    return { sha256: hash.digest('hex'), size, contentType: res.ContentType || null, cacheControl: res.CacheControl || null };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`source GET ${res.status}`);
    }
    const body = Readable.fromWeb(res.body);
    await pipeline(body, counter, fs.createWriteStream(destFile));
    return {
      sha256: hash.digest('hex'),
      size,
      contentType: res.headers.get('content-type') || null,
      cacheControl: res.headers.get('cache-control') || null,
    };
  } finally {
    clearTimeout(timer);
  }
}

function keyFromUrl(url) {
  return decodeURIComponent(new URL(url).pathname.replace(/^\/+/, ''));
}

async function headObject(client, bucket, key) {
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return {
      exists: true,
      contentLength: res.ContentLength,
      contentType: res.ContentType || null,
      cacheControl: res.CacheControl || null,
      etag: res.ETag || null,
    };
  } catch (err) {
    const name = err && err.name;
    if (name === 'NotFound' || name === 'NoSuchKey' || (err && err.$metadata && err.$metadata.httpStatusCode === 404)) {
      return { exists: false };
    }
    throw err;
  }
}

async function hashDestinationObject(client, bucket, key) {
  const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return hashStream(res.Body);
}

async function putObject({ client, key, file, contentType, cacheControl }) {
  const params = {
    Bucket: config.destination.bucket,
    Key: key,
    Body: fs.createReadStream(file),
    ContentType: contentType || 'application/octet-stream',
  };
  if (cacheControl) params.CacheControl = cacheControl;

  // Multipart upload for large objects; library falls back to a single
  // PutObject for small bodies. Never overwrites with differing bytes here
  // (destination key is resolved beforehand).
  const upload = new Upload({
    client,
    params,
    queueSize: 4,
    partSize: 8 * 1024 * 1024,
    leavePartsOnError: false,
  });
  await upload.done();
}

function destUrl(key) {
  return destinationUrlFactory()(key);
}

/**
 * Determine the destination key without ever overwriting differing content.
 * Returns { action, destKey }.
 */
async function resolveDestinationKey({ destClient, sourceKey, sourceMeta }) {
  const head = await headObject(destClient, config.destination.bucket, sourceKey);
  if (!head.exists) return { action: 'upload', destKey: sourceKey, existing: null };

  if (head.contentLength === sourceMeta.size) {
    const destHash = await hashDestinationObject(destClient, config.destination.bucket, sourceKey);
    if (destHash.sha256 === sourceMeta.sha256) {
      return { action: 'reuse', destKey: sourceKey, existing: head };
    }
  }

  // Collision with different bytes -> alternate key so nothing is overwritten.
  const alt = `migrated/${sourceKey}`;
  const altHead = await headObject(destClient, config.destination.bucket, alt);
  if (!altHead.exists) return { action: 'upload-alt', destKey: alt, existing: null };
  if (altHead.contentLength === sourceMeta.size) {
    const altHash = await hashDestinationObject(destClient, config.destination.bucket, alt);
    if (altHash.sha256 === sourceMeta.sha256) {
      return { action: 'reuse', destKey: alt, existing: altHead };
    }
  }
  // Deterministic fallback including content hash.
  const fallback = `migrated/${sourceMeta.sha256.slice(0, 12)}/${sourceKey}`;
  return { action: 'upload-alt', destKey: fallback, existing: null };
}

async function verifyDestination({ destClient, destKey, sourceMeta }) {
  const head = await headObject(destClient, config.destination.bucket, destKey);
  if (!head.exists) return { ok: false, reason: 'destination missing after upload' };
  if (head.contentLength !== sourceMeta.size) {
    return { ok: false, reason: `size mismatch dest=${head.contentLength} src=${sourceMeta.size}` };
  }
  const hash = await hashDestinationObject(destClient, config.destination.bucket, destKey);
  if (hash.sha256 !== sourceMeta.sha256) {
    return { ok: false, reason: 'sha256 mismatch after upload' };
  }
  return { ok: true, size: sourceMeta.size, sha256: sourceMeta.sha256 };
}

async function processObject({ obj, ctx }) {
  const { sourceClient, destClient, args, sourceUrl, manifestPath, tmpRoot } = ctx;
  const baseEntry = {
    key: obj.key,
    sourceUrl: sourceUrl(obj.key),
    refCount: obj.refCount,
    ts: new Date().toISOString(),
  };

  if (obj.reachable === false && !args.includeMissing) {
    const entry = { ...baseEntry, status: SOURCE_MISSING_STATUS, reason: `inventory status ${obj.status || 'unreachable'}` };
    if (args.execute) appendManifest(manifestPath, entry);
    return entry;
  }

  if (!args.execute) {
    // Dry-run: classify plan without downloading/uploading.
    try {
      const head = await headObject(destClient, config.destination.bucket, obj.key);
      if (!head.exists) return { ...baseEntry, status: 'plan-upload', destKey: obj.key, destUrl: destUrl(obj.key) };
      if (head.contentLength === obj.contentLength) {
        return { ...baseEntry, status: 'plan-reuse?', destKey: obj.key, destUrl: destUrl(obj.key) };
      }
      return { ...baseEntry, status: 'plan-upload-alt', destKey: `migrated/${obj.key}`, destUrl: destUrl(`migrated/${obj.key}`) };
    } catch (err) {
      return { ...baseEntry, status: 'plan-error', reason: err.message };
    }
  }

  const tmpFile = path.join(tmpRoot, crypto.randomBytes(8).toString('hex'));
  try {
    let sourceMeta;
    try {
      sourceMeta = await retry(
        () => downloadToFile({ sourceClient, url: sourceUrl(obj.key), destFile: tmpFile }),
        {
          retries: config.maxRetries,
          baseMs: config.retryBaseMs,
          shouldRetry: isRetryableDownloadError,
          onRetry: backoffLogger('download', obj.key),
        },
      );
    } catch (err) {
      const entry = { ...baseEntry, status: 'failed-download', reason: err.message };
      appendManifest(manifestPath, entry);
      return entry;
    }

    let resolved;
    try {
      resolved = await resolveDestinationKey({ destClient, sourceKey: obj.key, sourceMeta });
    } catch (err) {
      const entry = { ...baseEntry, status: 'failed-resolve', reason: err.message };
      appendManifest(manifestPath, entry);
      return entry;
    }

    if (resolved.action !== 'reuse') {
      try {
        await retry(
          () =>
            putObject({
              client: destClient,
              key: resolved.destKey,
              file: tmpFile,
              contentType: sourceMeta.contentType,
              cacheControl: sourceMeta.cacheControl,
            }),
          {
            retries: config.maxRetries,
            baseMs: config.retryBaseMs,
            shouldRetry: isRetryableUploadError,
            onRetry: backoffLogger('upload', resolved.destKey),
          },
        );
      } catch (err) {
        const entry = { ...baseEntry, status: 'failed-upload', destKey: resolved.destKey, reason: err.message };
        appendManifest(manifestPath, entry);
        return entry;
      }
    }

    const verification = await verifyDestination({ destClient, destKey: resolved.destKey, sourceMeta });
    if (!verification.ok) {
      const entry = {
        ...baseEntry,
        status: 'failed-verification',
        destKey: resolved.destKey,
        reason: verification.reason,
      };
      appendManifest(manifestPath, entry);
      return entry;
    }

    const entry = {
      ...baseEntry,
      status: resolved.action === 'reuse' ? 'reused' : 'uploaded',
      destKey: resolved.destKey,
      destUrl: destUrl(resolved.destKey),
      size: sourceMeta.size,
      sha256: sourceMeta.sha256,
      contentType: sourceMeta.contentType,
    };
    appendManifest(manifestPath, entry);
    return entry;
  } finally {
    fs.rm(tmpFile, { force: true }, () => {});
  }
}

function summarize(entries) {
  const acc = {};
  for (const e of entries) acc[e.status] = (acc[e.status] || 0) + 1;
  return acc;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) return help();

  ensureDir(config.workdir);
  ensureDir(path.join(config.workdir, 'tmp'));

  const sourceUrl = sourceUrlFactory();
  const destClient = makeDestinationClient();
  const sourceClient = makeSourceClient();

  const objects = readObjects(args.inventory);
  const keyFilter = readKeyFilter(args.keys);
  const manifest = loadManifest(args.manifest);

  let candidates = objects.filter((o) => o.bucket === config.source.bucket);
  if (keyFilter) candidates = candidates.filter((o) => keyFilter.has(o.key));
  if (args.limit) candidates = candidates.slice(0, args.limit);

  const todo = candidates.filter((o) => !manifest.has(o.key));

  console.log('S3 migration');
  console.log('Config:', JSON.stringify(describe()));
  console.log(`Mode: ${args.execute ? 'EXECUTE' : 'DRY-RUN'}`);
  console.log(`Source objects: ${candidates.length} | already in manifest: ${candidates.length - todo.length} | to process: ${todo.length}`);
  console.log(`Manifest: ${args.manifest}`);

  let shuttingDown = false;
  const onSignal = (sig) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.warn(`\n${sig} received: finishing in-flight objects, then exiting. Resume with the same command.`);
  };
  process.on('SIGINT', () => onSignal('SIGINT'));
  process.on('SIGTERM', () => onSignal('SIGTERM'));

  const results = [];
  let processed = 0;

  await mapLimit(todo, args.concurrency, async (obj) => {
    if (shuttingDown) return;
    const entry = await processObject({
      obj,
      ctx: {
        sourceClient,
        destClient,
        args,
        sourceUrl,
        manifestPath: args.manifest,
        tmpRoot: path.join(config.workdir, 'tmp'),
      },
    });
    results.push(entry);
    processed += 1;
    if (processed % 25 === 0 || processed === todo.length) {
      console.log(`  [${processed}/${todo.length}] ${JSON.stringify(summarize(results))}`);
    }
  });

  console.log('\n=== MIGRATION SUMMARY ===');
  console.log(JSON.stringify(summarize(results), null, 2));
  console.log(`Manifest: ${args.manifest}`);
  if (!args.execute) console.log('Dry-run only: no files were downloaded or uploaded.');

  if (shuttingDown) {
    console.log(`Interrupted. Processed ${processed}/${todo.length}. Re-run to resume.`);
    process.exitCode = 130;
  } else if (results.some((r) => String(r.status).startsWith('failed'))) {
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
  });
}

module.exports = { parseArgs, resolveDestinationKey };
