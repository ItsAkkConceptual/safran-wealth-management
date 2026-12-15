/**
 * Client Portal Session Management (portal/API_CONTRACT.md, FSA s.21)
 * - Random 32-byte token in HttpOnly; Secure; SameSite=Lax; Path=/ cookie (7-day TTL)
 * - Only the SHA-256 hex digest is stored in D1 `sessions.token_hash`
 */

const SESSION_COOKIE_NAME = 'swm_session';
const SESSION_TTL_SEC = 7 * 24 * 60 * 60; // 7 days

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(hashBuf));
}

export function readCookie(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    if (trimmed.slice(0, eq).trim() === name) {
      return trimmed.slice(eq + 1).trim();
    }
  }
  return null;
}

export async function createSession(db, clientId) {
  const rawBytes = crypto.getRandomValues(new Uint8Array(32));
  const rawToken = bytesToHex(rawBytes);
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SEC * 1000);

  await db
    .prepare(
      `INSERT INTO sessions (token_hash, client_id, created, expires)
       VALUES (?1, ?2, ?3, ?4)`
    )
    .bind(tokenHash, clientId, now.toISOString(), expires.toISOString())
    .run();

  const cookieHeader = `${SESSION_COOKIE_NAME}=${rawToken}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SEC}`;
  return { rawToken, tokenHash, cookieHeader };
}

export async function getSessionClientId(request, db) {
  const rawToken = readCookie(request, SESSION_COOKIE_NAME);
  if (!rawToken) return null;
  const tokenHash = await sha256Hex(rawToken);
  const row = await db
    .prepare('SELECT client_id, expires FROM sessions WHERE token_hash = ?1')
    .bind(tokenHash)
    .first();
  if (!row || !row.client_id) return null;
  if (new Date(row.expires).getTime() <= Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(tokenHash).run();
    return null;
  }
  return row.client_id;
}

export async function clearSession(request, db) {
  const rawToken = readCookie(request, SESSION_COOKIE_NAME);
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(tokenHash).run();
  }
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}
