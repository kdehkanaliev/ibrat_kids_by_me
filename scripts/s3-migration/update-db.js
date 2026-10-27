#!/usr/bin/env node
'use strict';

/**
 * Update database references from old S3 URLs to new S3 URLs.
 *
 * SAFETY
 *  - Dry-run by default. Requires --execute to modify the database.
 *  - Only updates a field when it still contains the expected original URL,
 *    so concurrent application changes are never overwritten.
 *  - Only updates references whose destination object is present in the
 *    verified migration manifest.
 *  - Writes a rollback file mapping new URL -> original URL.
 *
 * Usage:
 *   node scripts/s3-migration/update-db.js --dry-run
 *   node scripts/s3-migration/update-db.js --execute
 *   node scripts/s3-migration/update-db.js --rollback --execute
 *
 * Flags:
 *   --execute             Apply changes (default: dry-run).
 *   --dry-run             Report only.
 *   --rollback            Reverse verified updates using the rollback file.
 *   --inventory <dir>     Inventory dir (default <workdir>/inventory).
 *   --manifest <file>     Manifest path (default <workdir>/manifest.jsonl).
 *   --rollback-file <f>   Rollback mapping (default <workdir>/rollback.jsonl).
 *   --concurrency N       Parallel document updates.
 *   --limit N             Cap number of references processed.
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const { config } = require('./config');
const { mapLimit, ensureDir, writeJson } = require('./lib');

const VERIFIED_STATUSES = new Set(['uploaded', 'reused']);

function parseArgs(argv) {
  const args = {
    execute: false,
    rollback: false,
    inventory: path.join(config.workdir, 'inventory'),
    manifest: path.join(config.workdir, 'manifest.jsonl'),
    rollbackFile: path.join(config.workdir, 'rollback.jsonl'),
    concurrency: config.concurrency,
    limit: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--execute') args.execute = true;
    else if (a === '--dry-run') args.execute = false;
    else if (a === '--rollback') args.rollback = true;
    else if (a === '--inventory') args.inventory = argv[++i];
    else if (a === '--manifest') args.manifest = argv[++i];
    else if (a === '--rollback-file') args.rollbackFile = argv[++i];
    else if (a === '--concurrency') args.concurrency = parseInt(argv[++i], 10);
    else if (a === '--limit') args.limit = parseInt(argv[++i], 10);
    else if (a === '--help' || a === '-h') args.help = true;
  }
  return args;
}

function help() {
  console.log(`Update DB references to migrated S3 URLs.

  --execute            apply (default: dry-run)
  --dry-run            report only
  --rollback           reverse updates using the rollback file
  --inventory <dir>    inventory directory
  --manifest <file>    manifest path
  --rollback-file <f>  rollback mapping path
  --concurrency N      parallel updates
  --limit N            cap processed references
`);
}

function loadManifest(manifestPath) {
  const map = new Map();
  if (!fs.existsSync(manifestPath)) return map;
  const lines = fs.readFileSync(manifestPath, 'utf8').split('\n');
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line);
      if (e && e.key && VERIFIED_STATUSES.has(e.status) && e.destUrl) {
        map.set(e.key, e);
      }
    } catch (_) {
      /* skip */
    }
  }
  return map;
}

function loadRefs(inventoryDir) {
  const file = path.join(inventoryDir, 'refs.jsonl');
  if (!fs.existsSync(file)) throw new Error(`refs.jsonl not found in ${inventoryDir}`);
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

function loadRollback(rollbackFile) {
  if (!fs.existsSync(rollbackFile)) return [];
  return fs
    .readFileSync(rollbackFile, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

/** Convert a walker JSON path (a.b[0].c) into a Mongo $set key (a.b.0.c). */
function toSetKey(jsonPath) {
  return jsonPath.replace(/\[(\d+)\]/g, '.$1');
}

async function applyForward({ RefModel, ref, newUrl, execute, rollbackFile }) {
  const setKey = toSetKey(ref.path);
  const _id = new mongoose.Types.ObjectId(ref.docId);
  const oldQuery = { _id, [setKey]: ref.url };
  const newQuery = { _id, [setKey]: newUrl };
  const update = { $set: { [setKey]: newUrl } };

  const docExists = async (query) => (await RefModel.countDocuments(query, { limit: 1 })) > 0;

  if (!execute) {
    if (await docExists(oldQuery)) return { status: 'would-update', setKey };
    if (await docExists(newQuery)) return { status: 'already-updated', setKey };
    return { status: 'skipped-value-changed', setKey };
  }

  // Idempotency: already migrated -> nothing to do.
  if (await docExists(newQuery)) return { status: 'already-updated', setKey };

  const res = await RefModel.updateOne(oldQuery, update, { runValidators: false });
  if (res.matchedCount === 0) return { status: 'skipped-value-changed', setKey };
  fs.appendFileSync(
    rollbackFile,
    JSON.stringify({ collection: ref.collection, docId: ref.docId, path: ref.path, newUrl, oldUrl: ref.url }) + '\n',
  );
  return { status: 'updated', setKey };
}

async function applyRollback({ RefModel, entry, execute, rollbackFile }) {
  const setKey = toSetKey(entry.path);
  const query = { _id: new mongoose.Types.ObjectId(entry.docId), [setKey]: entry.newUrl };
  if (!execute) return { status: 'would-rollback', setKey };
  const res = await RefModel.updateOne(query, { $set: { [setKey]: entry.oldUrl } }, { runValidators: false });
  if (res.matchedCount === 0) return { status: 'skipped', setKey };
  return { status: 'rolled-back', setKey };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) return help();
  if (!config.mongoUri) throw new Error('MONGODB_URI is not configured');

  ensureDir(config.workdir);

  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db;

  let results;
  let labels;

  if (args.rollback) {
    const entries = loadRollback(args.rollbackFile);
    const limited = args.limit ? entries.slice(0, args.limit) : entries;
    console.log(`Rollback mode: ${limited.length} entries (execute=${args.execute})`);
    const out = await mapLimit(limited, args.concurrency, async (entry) => {
      const RefModel = db.collection(entry.collection);
      const r = await applyRollback({ RefModel, entry, execute: args.execute, rollbackFile: args.rollbackFile });
      return { ...r, collection: entry.collection };
    });
    results = out;
    labels = ['would-rollback', 'rolled-back', 'skipped'];
  } else {
    const manifest = loadManifest(args.manifest);
    if (manifest.size === 0) throw new Error(`No verified entries in manifest ${args.manifest}`);
    let refs = loadRefs(args.inventory).filter((r) => r.bucket === config.source.bucket);
    refs = refs.filter((r) => manifest.has(r.key));
    if (args.limit) refs = refs.slice(0, args.limit);

    console.log(`Forward mode: ${refs.length} references (execute=${args.execute})`);
    const out = await mapLimit(refs, args.concurrency, async (ref) => {
      const destUrl = manifest.get(ref.key).destUrl;
      if (ref.url === destUrl) return { status: 'already-updated', collection: ref.collection };
      const RefModel = db.collection(ref.collection);
      const r = await applyForward({ RefModel, ref, newUrl: destUrl, execute: args.execute, rollbackFile: args.rollbackFile });
      return { ...r, collection: ref.collection };
    });
    results = out;
    labels = ['updated', 'already-updated', 'would-update', 'skipped-value-changed'];
  }

  const summary = results.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});

  console.log('\n=== UPDATE SUMMARY ===');
  console.log(JSON.stringify(summary, null, 2));
  const byCollection = results.reduce((acc, r) => {
    acc[r.collection] = (acc[r.collection] || 0) + 1;
    return acc;
  }, {});
  console.log('by collection:', JSON.stringify(byCollection));

  writeJson(path.join(config.workdir, 'update-report.json'), {
    generatedAt: new Date().toISOString(),
    mode: args.rollback ? 'rollback' : 'forward',
    execute: args.execute,
    summary,
    byCollection,
    labels,
  });

  if (!args.execute) console.log('Dry-run only: no database changes were made.');

  await mongoose.disconnect();
}

if (require.main === module) {
  main().catch(async (err) => {
    console.error('Update failed:', err.message);
    try {
      await mongoose.disconnect();
    } catch (_) {}
    process.exit(1);
  });
}

module.exports = { parseArgs, toSetKey };
