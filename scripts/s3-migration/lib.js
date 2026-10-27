'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Parse an S3 URL into { bucket, key, region } when possible.
 * Supports virtual-hosted and path-style URLs, with or without region.
 * Returns null for non-S3 URLs.
 */
function parseS3Url(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  const url = rawUrl.trim();
  let parsed;
  try {
    parsed = new URL(url);
  } catch (_) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!host.endsWith('amazonaws.com')) return null;
  if (!/\.s3[.-]/.test(host) && host !== 's3.amazonaws.com') return null;

  let bucket = null;
  let region = null;
  let key = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));

  // virtual-hosted: <bucket>.s3[.<region>].amazonaws.com/<key>
  const virtual = host.match(/^([a-z0-9.-]+)\.s3(?:[.-]([a-z0-9-]+))?\.amazonaws\.com$/);
  // path-style: s3[.<region>].amazonaws.com/<bucket>/<key>
  const pathStyle = host.match(/^s3(?:[.-]([a-z0-9-]+))?\.amazonaws\.com$/);

  if (virtual) {
    bucket = virtual[1];
    region = virtual[2] && virtual[2] !== 'amazonaws' ? virtual[2] : null;
  } else if (pathStyle) {
    region = pathStyle[1] && pathStyle[1] !== 'amazonaws' ? pathStyle[1] : null;
    const parts = parsed.pathname.replace(/^\/+/, '').split('/');
    bucket = parts.shift();
    key = decodeURIComponent(parts.join('/'));
  } else {
    return null;
  }

  if (!bucket || !key) return null;
  return { bucket, key, region, url };
}

/**
 * Classify any string value found in the database.
 */
function classifyValue(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const s = value.trim();
  if (s.startsWith('data:')) return { kind: 'data-uri' };
  if (/^https?:\/\//i.test(s)) {
    const s3 = parseS3Url(s);
    if (s3) return { kind: 's3', ...s3 };
    try {
      const host = new URL(s).hostname.toLowerCase();
      if (host.includes('googleusercontent.com')) return { kind: 'google-avatar', host };
      if (host.includes('firebase')) return { kind: 'firebase', host };
      return { kind: 'http-other', host };
    } catch (_) {
      return { kind: 'unparseable' };
    }
  }
  if (/^\/[^/]/.test(s)) return { kind: 'app-relative' };
  return null;
}

/** Recursively walk a Mongo document, calling visit(value, jsonPath). */
function walkDocument(obj, jsonPath, visit) {
  if (obj === null || obj === undefined) return;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i += 1) {
      walkDocument(obj[i], `${jsonPath}[${i}]`, visit);
    }
    return;
  }
  if (typeof obj === 'object') {
    // Mongo types (ObjectId, Date, etc.) are objects but not plain; skip them.
    if (obj._bsontype || obj instanceof Date || obj instanceof RegExp) return;
    for (const [k, v] of Object.entries(obj)) {
      walkDocument(v, jsonPath ? `${jsonPath}.${k}` : k, visit);
    }
    return;
  }
  visit(obj, jsonPath);
}

function normalizePath(jsonPath) {
  return jsonPath.replace(/\[\d+\]/g, '[]');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Retry an async fn with exponential backoff + jitter. */
async function retry(fn, { retries = 5, baseMs = 500, shouldRetry, onRetry } = {}) {
  let attempt = 0;
  const retriesAllowed = shouldRetry || (() => true);
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      if (attempt > retries || !retriesAllowed(error)) throw error;
      const delay = baseMs * 2 ** (attempt - 1) + Math.floor(Math.random() * 250);
      if (onRetry) onRetry(error, attempt, delay);
      await sleep(delay);
    }
  }
}

/** HEAD a public object URL. Falls back to a ranged GET when HEAD is blocked. */
async function probeObject(url, { timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res;
    try {
      res = await fetch(url, { method: 'HEAD', signal: controller.signal });
    } catch (_) {
      res = null;
    }
    if (!res || res.status === 405 || res.status === 403) {
      const getRes = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-0' },
        signal: controller.signal,
      });
      res = getRes;
    }
    return {
      status: res.status,
      ok: res.ok || res.status === 206,
      contentType: res.headers.get('content-type') || null,
      contentLength: parseLength(res.headers.get('content-length')),
      etag: res.headers.get('etag') || null,
      lastModified: res.headers.get('last-modified') || null,
    };
  } finally {
    clearTimeout(timer);
  }
}

function parseLength(v) {
  if (!v) return null;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
}

/** Simple concurrency-limited map. */
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let index = 0;
  const runners = new Array(Math.min(limit, items.length)).fill(null).map(async () => {
    while (true) {
      const current = index;
      index += 1;
      if (current >= items.length) return;
      results[current] = await worker(items[current], current);
    }
  });
  await Promise.all(runners);
  return results;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

/** Strip any query parameters before logging/recording a URL. */
function stripQuery(url) {
  if (typeof url !== 'string') return url;
  const q = url.indexOf('?');
  return q === -1 ? url : url.slice(0, q);
}

module.exports = {
  parseS3Url,
  classifyValue,
  walkDocument,
  normalizePath,
  sleep,
  retry,
  probeObject,
  mapLimit,
  ensureDir,
  writeJson,
  stripQuery,
};
