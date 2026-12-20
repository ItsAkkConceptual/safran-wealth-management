/**
 * Safran Wealth Management — Worker Security, Read-Only Guard & Token Encryption (SPEC §11.3)
 *
 * Hard rules:
 * 1. Only `.get` OAuth scopes may ever be requested or stored.
 * 2. The ONLY POST allowed anywhere in this backend is `POST https://api.cityrp.org/auth/token`
 *    (OAuth login handshake). Every other write method and every non-allowlisted path is refused.
 * 3. OAuth tokens (`crpoa_...`) are encrypted at rest with AES-256-GCM and never logged.
 */

export const ALLOWED_GET_PATHS = Object.freeze({
  citycorp: Object.freeze(
    new Set([
      '/corp',
      '/corp/list',
      '/corp/accounts',
      '/corp/accounts/list',
      '/corp/accounts/transactions/list',
      '/corp/shareholders/list',
      '/corp/stocks',
      '/corp/stocks/list',
      '/player',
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

export const ALLOWED_BASES = Object.freeze({
  citycorp: 'https://api.cityrp.org/citycorp',
  cityrealty: 'https://api.cityrp.org/cityrealty',
});

export const OAUTH_TOKEN_URL = 'https://cityrp.org/oauth/token';

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Generates an RFC 7636 S256 PKCE pair (64-char unreserved code_verifier + SHA-256 base64url code_challenge).
 */
export async function generatePkcePair() {
  const bytes = crypto.getRandomValues(new Uint8Array(48));
  const codeVerifier = toBase64Url(bytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier));
  const codeChallenge = toBase64Url(new Uint8Array(digest));
  return { codeVerifier, codeChallenge };
}

export class ReadOnlyViolationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ReadOnlyViolationError';
    this.code = 'READ_ONLY_VIOLATION';
  }
}

/**
 * Enforces that every requested or granted OAuth scope is strictly read-only (`*.get`).
 */
export function assertReadOnlyScopes(scopesInput) {
  const list = Array.isArray(scopesInput)
    ? scopesInput
    : String(scopesInput || '')
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  if (list.length === 0) {
    throw new ReadOnlyViolationError('Refused empty OAuth scope list.');
  }

  for (const scope of list) {
    if (!/^[a-z0-9._-]+\.get$/i.test(scope)) {
      throw new ReadOnlyViolationError(
        `Refused non-read-only OAuth scope "${scope}". Only *.get scopes are permitted (SPEC §11.1, FSA s.3(a)).`
      );
    }
  }
  return list;
}

/**
 * Validates every outbound CityRP API request.
 * Only `POST /auth/token` (OAuth handshake) and allowlisted `GET` paths are permitted.
 */
export function assertAllowedCityRpCall({ service, method = 'GET', endpointPath }) {
  const upper = String(method || '').trim().toUpperCase();

  if (service === 'auth' && upper === 'POST' && endpointPath === '/token') {
    return { method: 'POST', url: OAUTH_TOKEN_URL };
  }

  if (upper !== 'GET') {
    throw new ReadOnlyViolationError(
      `Refused ${upper} on ${service}:${endpointPath}. Only GET and POST auth:/token are allowed (SPEC §11.3).`
    );
  }

  if (!Object.prototype.hasOwnProperty.call(ALLOWED_BASES, service)) {
    throw new ReadOnlyViolationError(`Refused unknown service "${service}".`);
  }

  if (
    typeof endpointPath !== 'string' ||
    !endpointPath.startsWith('/') ||
    endpointPath.includes('..') ||
    endpointPath.includes('?') ||
    endpointPath.includes('#') ||
    endpointPath.includes('\\')
  ) {
    throw new ReadOnlyViolationError(`Refused unsafe endpoint path "${String(endpointPath)}".`);
  }

  const normalized = endpointPath.replace(/\/+$/, '') || '/';
  if (!ALLOWED_GET_PATHS[service].has(normalized)) {
    throw new ReadOnlyViolationError(
      `Refused non-allowlisted GET path "${service}:${normalized}".`
    );
  }

  return { method: 'GET', url: `${ALLOWED_BASES[service]}${normalized}` };
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

async function importAesKey(keyB64) {
  const raw = b64ToBytes(keyB64);
  if (raw.byteLength !== 32) {
    throw new Error('TOKEN_ENCRYPTION_KEY must be exactly 32 bytes (base64-encoded).');
  }
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptToken(plaintextToken, keyB64) {
  const key = await importAesKey(keyB64);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(String(plaintextToken));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  return {
    ciphertext_b64: bytesToB64(new Uint8Array(cipherBuf)),
    iv_b64: bytesToB64(iv),
  };
}

export async function decryptToken({ ciphertext_b64, iv_b64 }, keyB64) {
  const key = await importAesKey(keyB64);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBytes(iv_b64) },
    key,
    b64ToBytes(ciphertext_b64)
  );
  return new TextDecoder().decode(plainBuf);
}

export function buildBasicAuth(uuid, token) {
  const raw = new TextEncoder().encode(`${uuid}:${token}`);
  return 'Basic ' + bytesToB64(raw);
}
