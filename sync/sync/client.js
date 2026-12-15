'use strict';

/**
 * Safran Wealth Management — Hardened Read-Only CityRP API Client
 *
 * Legal & custody basis:
 * - Financial Services Act (FSA) s.2(b)-(d), s.3(a): Safran Wealth Management must never
 *   accept deposits or move client funds.
 * - docs/SPEC.md §3 & §8: This sync script may ONLY call allowlisted GET endpoints.
 *   All POST, PATCH, PUT, DELETE requests and all non-allowlisted paths are unconditionally
 *   refused before any network call can occur.
 */

const fs = require('fs');
const path = require('path');

const ALLOWED_BASES = Object.freeze({
  citycorp: 'https://api.cityrp.org/citycorp',
  cityrealty: 'https://api.cityrp.org/cityrealty',
});

/**
 * Strict allowlist of read-only GET paths per service.
 * No write/mutation endpoint may EVER be added to this set.
 */
const ALLOWED_GET_PATHS = Object.freeze({
  citycorp: Object.freeze(
    new Set([
      '/corp',
      '/corp/list',
      '/corp/types/list',
      '/corp/staff',
      '/corp/staff/list',
      '/corp/accounts',
      '/corp/accounts/list',
      '/corp/accounts/transactions/list',
      '/corp/shareholders/list',
      '/corp/stocks',
      '/corp/stocks/list',
      '/corp/shops',
      '/corp/shops/list',
      '/corp/sales',
      '/corp/sales/list',
      '/corp/tasks',
      '/corp/tasks/list',
      '/corp/universalprices',
      '/commodity',
      '/items/list',
      '/player',
      '/player/sales',
      '/player/sales/list',
      '/player/shops',
    ])
  ),
  cityrealty: Object.freeze(
    new Set([
      '/plot',
      '/plot/list',
      '/realty/player',
    ])
  ),
});

class ReadOnlyViolationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ReadOnlyViolationError';
    this.code = 'READ_ONLY_VIOLATION';
  }
}

/**
 * Minimal .env loader (no external dependencies). Reads repo root .env without
 * overriding already-set process.env variables.
 */
function loadEnvFile(envPath = path.resolve(__dirname, '..', '.env')) {
  if (!fs.existsSync(envPath)) return {};
  const loaded = {};
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    loaded[key] = val;
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
  return loaded;
}

/**
 * Validates that a request is strictly GET and targets an allowlisted read-only path.
 * Throws ReadOnlyViolationError on any violation (including path traversal).
 */
function assertReadOnlyRequest({ service, method = 'GET', endpointPath }) {
  const upperMethod = String(method || '').trim().toUpperCase();
  if (upperMethod !== 'GET') {
    throw new ReadOnlyViolationError(
      `Refused non-GET HTTP method "${upperMethod}". Safran Wealth Management sync is strictly read-only (SPEC §3, §8; FSA s.3(a)).`
    );
  }

  if (!Object.prototype.hasOwnProperty.call(ALLOWED_BASES, service)) {
    throw new ReadOnlyViolationError(`Refused unknown service "${service}". Allowed: citycorp, cityrealty.`);
  }

  if (typeof endpointPath !== 'string' || !endpointPath.startsWith('/')) {
    throw new ReadOnlyViolationError(`Refused invalid endpoint path "${String(endpointPath)}".`);
  }

  // Reject path traversal, embedded query strings, fragments, or backslashes in endpointPath
  if (
    endpointPath.includes('..') ||
    endpointPath.includes('?') ||
    endpointPath.includes('#') ||
    endpointPath.includes('\\')
  ) {
    throw new ReadOnlyViolationError(
      `Refused unsafe endpoint path "${endpointPath}" (traversal or query smuggling blocked).`
    );
  }

  const normalized = endpointPath.replace(/\/+$/, '') || '/';
  const allowedSet = ALLOWED_GET_PATHS[service];
  if (!allowedSet.has(normalized)) {
    throw new ReadOnlyViolationError(
      `Refused non-allowlisted endpoint "${service}:${normalized}". Only explicitly allowlisted GET paths may be called.`
    );
  }

  return {
    method: 'GET',
    baseUrl: ALLOWED_BASES[service],
    normalizedPath: normalized,
  };
}

function buildBasicAuthHeader(uuid, token) {
  if (!uuid || !token) {
    throw new Error('Missing CITYRP_MINECRAFT_UUID or CITYRP_APP_TOKEN in .env');
  }
  return 'Basic ' + Buffer.from(`${uuid}:${token}`).toString('base64');
}

/**
 * Creates a strictly read-only CityRP API client.
 * Accepts optional custom `fetchImpl` for unit testing.
 */
function createReadOnlyClient({ uuid, token, fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  const authHeader = uuid && token ? buildBasicAuthHeader(uuid, token) : null;

  async function request({ service, method = 'GET', endpointPath, query = {} }) {
    const { baseUrl, normalizedPath } = assertReadOnlyRequest({ service, method, endpointPath });

    if (!authHeader) {
      throw new Error('Client has no credentials configured. Set CITYRP_MINECRAFT_UUID and CITYRP_APP_TOKEN in .env.');
    }

    const url = new URL(`${baseUrl}${normalizedPath}`);
    for (const [k, v] of Object.entries(query || {})) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url.toString(), {
        method: 'GET', // Hardcoded GET regardless of caller input
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
          'User-Agent': 'SafranWealthManagement-Sync/1.0 (read-only)',
        },
        signal: controller.signal,
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        const err = new Error(`HTTP ${res.status} on GET ${service}${normalizedPath}: ${bodyText.slice(0, 160)}`);
        err.status = res.status;
        throw err;
      }
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function getAllPages({ service, endpointPath, query = {}, listKey, maxPages = 100 }) {
    const items = [];
    const first = await request({ service, method: 'GET', endpointPath, query: { ...query, page: 1 } });
    if (Array.isArray(first?.[listKey])) {
      items.push(...first[listKey]);
    }
    const totalPages = Math.min(maxPages, Number(first?.totalPages) || 1);
    for (let page = 2; page <= totalPages; page++) {
      const next = await request({ service, method: 'GET', endpointPath, query: { ...query, page } });
      if (Array.isArray(next?.[listKey])) {
        items.push(...next[listKey]);
      }
    }
    return items;
  }

  return Object.freeze({
    get: (service, endpointPath, query) => request({ service, method: 'GET', endpointPath, query }),
    request,
    getAllPages,
  });
}

module.exports = {
  ALLOWED_BASES,
  ALLOWED_GET_PATHS,
  ReadOnlyViolationError,
  loadEnvFile,
  assertReadOnlyRequest,
  buildBasicAuthHeader,
  createReadOnlyClient,
};
