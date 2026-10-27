#!/usr/bin/env node
'use strict';

/**
 * Read-only inventory of all file references in the database.
 *
 * - Never downloads or uploads file bytes.
 * - Never modifies the database.
 * - Deduplicates objects by bucket+key while preserving every reference.
 * - Probes source objects with HEAD/ranged GET to record accessibility.
 *
 * Usage:
 *   node scripts/s3-migration/inventory.js [--out <dir>] [--concurrency N]
 *        [--limit N] [--no-probe] [--collections a,b,c]
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const { config, sourceUrlFactory, describe } = require('./config');
const {
  classifyValue,
  walkDocument,
  normalizePath,
  probeObject,
  mapLimit,
  retry,
  ensureDir,
  writeJson,
  stripQuery,
} = require('./lib');

function parseArgs(argv) {
  const args = { out: path.join(config.workdir, 'inventory'), concurrency: config.concurrency };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--out') args.out = argv[++i];
    else if (a === '--concurrency') args.concurrency = parseInt(argv[++i], 10);
    else if (a === '--limit') args.limit = parseInt(argv[++i], 10);
    else if (a === '--no-probe') args.noProbe = true;
    else if (a === '--collections') args.collections = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
  }
  return args;
}

function nowIso() {
  return new Date().toISOString();
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!config.mongoUri) throw new Error('MONGODB_URI is not configured');

  ensureDir(args.out);
  const sourceUrl = sourceUrlFactory();
  const sourceBucket = config.source.bucket;
  const destBucket = config.destination.bucket;

  console.log('S3 file inventory (read-only)');
  console.log('Config:', JSON.stringify(describe()));
  if (args.limit) console.log(`Limit: probing at most ${args.limit} unique objects`);
  if (args.noProbe) console.log('Probe: disabled (--no-probe)');

  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db;

  let collections = (await db.listCollections().toArray()).map((c) => c.name).sort();
  if (args.collections) {
    collections = collections.filter((c) => args.collections.includes(c));
  }

  const refs = [];
  const nonS3 = [];
  const objects = new Map(); // `${bucket}/${key}` -> aggregated object
  const kindCounts = {};
  const bucketCounts = {};

  for (const col of collections) {
    const cursor = db.collection(col).find({});
    let docCount = 0;
    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      docCount += 1;
      const docId = doc._id ? doc._id.toString() : null;
      walkDocument(doc, '', (value, jsonPath) => {
        const info = classifyValue(value);
        if (!info) return;
        kindCounts[info.kind] = (kindCounts[info.kind] || 0) + 1;

        if (info.kind === 's3') {
          bucketCounts[info.bucket] = (bucketCounts[info.bucket] || 0) + 1;
          const safeUrl = stripQuery(value);
          const record = {
            collection: col,
            docId,
            path: jsonPath,
            normPath: normalizePath(jsonPath),
            url: safeUrl,
            bucket: info.bucket,
            key: info.key,
            region: info.region || null,
            kind: 's3',
          };
          refs.push(record);

          const id = `${info.bucket}/${info.key}`;
          if (!objects.has(id)) {
            objects.set(id, {
              id,
              bucket: info.bucket,
              key: info.key,
              refCount: 0,
              collections: {},
              normPaths: {},
              sampleUrl: safeUrl,
            });
          }
          const agg = objects.get(id);
          agg.refCount += 1;
          agg.collections[col] = (agg.collections[col] || 0) + 1;
          agg.normPaths[record.normPath] = (agg.normPaths[record.normPath] || 0) + 1;
        } else {
          nonS3.push({
            collection: col,
            docId,
            path: jsonPath,
            normPath: normalizePath(jsonPath),
            value: info.kind === 'data-uri' ? '<data-uri>' : stripQuery(value),
            kind: info.kind,
            host: info.host || null,
          });
        }
      });
    }
    console.log(`  scanned ${col}: ${docCount} docs`);
  }

  const allObjects = [...objects.values()];
  const sourceObjects = allObjects.filter((o) => o.bucket === sourceBucket);
  const destObjects = allObjects.filter((o) => o.bucket === destBucket);

  if (!args.noProbe) {
    const toProbe = args.limit ? sourceObjects.slice(0, args.limit) : sourceObjects;
    console.log(`Probing ${toProbe.length} source objects (concurrency ${args.concurrency})...`);
    await mapLimit(toProbe, args.concurrency, async (obj) => {
      const url = sourceUrl(obj.key);
      try {
        const result = await retry(
          () => probeObject(url),
          {
            retries: config.maxRetries,
            baseMs: config.retryBaseMs,
            shouldRetry: (err) => !err || !/abort/i.test(String(err.message)),
          },
        );
        obj.status = result.status;
        obj.reachable = result.ok;
        obj.contentType = result.contentType;
        obj.contentLength = result.contentLength;
        obj.etag = result.etag;
        obj.lastModified = result.lastModified;
      } catch (err) {
        obj.status = null;
        obj.reachable = false;
        obj.error = String(err.message || err);
      }
    });
  }

  const refsFile = path.join(args.out, 'refs.jsonl');
  fs.writeFileSync(refsFile, refs.map((r) => JSON.stringify(r)).join('\n') + (refs.length ? '\n' : ''));

  const nonS3File = path.join(args.out, 'refs-non-s3.json');
  writeJson(nonS3File, nonS3);

  const objectsFile = path.join(args.out, 'objects.json');
  writeJson(objectsFile, allObjects);

  const reached = sourceObjects.filter((o) => o.reachable);
  const unreachable = sourceObjects.filter((o) => o.reachable === false);
  const probeSkipped = args.noProbe || args.limit
    ? sourceObjects.filter((o) => typeof o.reachable === 'undefined').length
    : 0;

  const summary = {
    generatedAt: nowIso(),
    source: { region: config.source.region, bucket: sourceBucket },
    destination: { region: config.destination.region, bucket: destBucket },
    totals: {
      references: refs.length,
      uniqueObjects: allObjects.length,
      sourceObjects: sourceObjects.length,
      destinationObjects: destObjects.length,
      nonS3References: nonS3.length,
    },
    refsByKind: kindCounts,
    refsByBucket: bucketCounts,
    sourceProbe: {
      probed: sourceObjects.length - probeSkipped,
      reachable: reached.length,
      unreachable: unreachable.length,
      skipped: probeSkipped,
    },
    unreachableObjects: unreachable.map((o) => ({
      bucket: o.bucket,
      key: o.key,
      status: o.status,
      error: o.error || null,
    })),
    nonS3ByKind: nonS3.reduce((acc, r) => {
      acc[r.kind] = (acc[r.kind] || 0) + 1;
      return acc;
    }, {}),
    files: { refs: refsFile, nonS3: nonS3File, objects: objectsFile },
  };

  writeJson(path.join(args.out, 'inventory-summary.json'), summary);

  console.log('\n=== INVENTORY SUMMARY ===');
  console.log(`references:        ${summary.totals.references}`);
  console.log(`unique objects:    ${summary.totals.uniqueObjects}`);
  console.log(`  source bucket:   ${summary.totals.sourceObjects}`);
  console.log(`  dest bucket:     ${summary.totals.destinationObjects}`);
  console.log(`non-S3 refs:       ${summary.totals.nonS3References}`);
  console.log(`refs by kind:      ${JSON.stringify(kindCounts)}`);
  console.log(`refs by bucket:    ${JSON.stringify(bucketCounts)}`);
  console.log(`source unreachable:${unreachable.length}`);
  console.log(`\nArtifacts written to ${args.out}`);

  await mongoose.disconnect();
}

if (require.main === module) {
  main().catch(async (err) => {
    console.error('Inventory failed:', err.message);
    try {
      await mongoose.disconnect();
    } catch (_) {}
    process.exit(1);
  });
}

module.exports = { parseArgs };
