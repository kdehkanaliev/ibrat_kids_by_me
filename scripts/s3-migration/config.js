'use strict';

/**
 * Shared configuration for the S3 file migration.
 *
 * Secrets are read from the environment / .env only and are never printed.
 * Source and destination are configured independently so the migration can
 * read from the old account/bucket and write to the new one.
 */

const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..', '..');

require('dotenv').config({ path: path.join(ROOT, '.env') });

function int(value, fallback) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

const config = {
  root: ROOT,

  mongoUri: process.env.MONGODB_URI,

  source: {
    region: process.env.SOURCE_AWS_REGION || 'us-east-1',
    bucket: process.env.SOURCE_AWS_BUCKET || 'ibrat-kids',
    accessKeyId: process.env.SOURCE_AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.SOURCE_AWS_SECRET_ACCESS_KEY || '',
  },

  destination: {
    region: process.env.AWS_REGION,
    bucket: process.env.AWS_S3_BUCKET,
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    urlBase: process.env.DEST_URL_BASE || '',
  },

  workdir:
    process.env.MIGRATION_WORKDIR ||
    path.join(os.homedir(), 'ibrat-kids-migration'),

  concurrency: int(process.env.MIGRATION_CONCURRENCY, 8),
  batchSize: int(process.env.MIGRATION_BATCH_SIZE, 50),
  maxRetries: int(process.env.MIGRATION_MAX_RETRIES, 5),
  retryBaseMs: int(process.env.MIGRATION_RETRY_BASE_MS, 500),
};

function destinationUrlFactory() {
  if (config.destination.urlBase) {
    const base = config.destination.urlBase.replace(/\/+$/, '');
    return (key) => `${base}/${encodeKeyForPath(key)}`;
  }
  return (key) =>
    `https://${config.destination.bucket}.s3.${config.destination.region}.amazonaws.com/${encodeKeyForPath(key)}`;
}

function sourceUrlFactory() {
  return (key) =>
    `https://${config.source.bucket}.s3.${config.source.region}.amazonaws.com/${encodeKeyForPath(key)}`;
}

function encodeKeyForPath(key) {
  return String(key)
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function describe() {
  return {
    source: { region: config.source.region, bucket: config.source.bucket },
    destination: {
      region: config.destination.region,
      bucket: config.destination.bucket,
      hasUrlBase: Boolean(config.destination.urlBase),
    },
    workdir: config.workdir,
    concurrency: config.concurrency,
    batchSize: config.batchSize,
    maxRetries: config.maxRetries,
  };
}

module.exports = { config, destinationUrlFactory, sourceUrlFactory, encodeKeyForPath, describe };
