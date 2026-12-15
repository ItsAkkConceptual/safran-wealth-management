import {
  assertReadOnlyScopes,
  assertAllowedCityRpCall,
  encryptToken,
  buildBasicAuth,
} from './security.js';

/**
 * Builds the CityRP OAuth 2.0 consent URL after verifying all scopes are strictly `.get`.
 */
export function buildAuthorizeUrl({ appId, redirectUri, scopes, state }) {
  // Enforce strictly read-only `.get` scopes locally even though CityRP binds scopes to the app ID
  assertReadOnlyScopes(scopes);
  const url = new URL('https://dashboard.cityrp.org/authorize');
  url.searchParams.set('app_id', String(appId));
  url.searchParams.set('redirect_uri', String(redirectUri));
  url.searchParams.set('state', String(state));
  return url.toString();
}

/**
 * Exchanges a one-time OAuth `client_secret` code via the ONLY permitted POST (`POST /auth/token`),
 * validates the granted scopes are strictly `.get`, and encrypts the resulting `crpoa_...` token.
 */
export async function exchangeOAuthCode({
  clientSecret,
  appId,
  appToken,
  encryptionKeyB64,
  fetchImpl = globalThis.fetch,
}) {
  const { url } = assertAllowedCityRpCall({
    service: 'auth',
    method: 'POST',
    endpointPath: '/token',
  });

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_secret: String(clientSecret),
    app_id: String(appId),
    token: String(appToken),
  });

  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`OAuth token exchange failed with HTTP ${res.status}`);
  }

  const data = await res.json();
  const grantedScopes = assertReadOnlyScopes(data.scope);
  if (!data.token || !data.minecraft_uuid) {
    throw new Error('OAuth response missing token or minecraft_uuid.');
  }

  const encrypted = await encryptToken(data.token, encryptionKeyB64);
  return {
    minecraft_uuid: data.minecraft_uuid,
    scopes: grantedScopes,
    encrypted,
    // Read-only initial player lookup using the newly issued token (never returned to browser)
    authHeader: buildBasicAuth(data.minecraft_uuid, data.token),
  };
}

/**
 * Performs a strictly allowlisted GET call to CityCorp or CityRealty.
 */
export async function cityrpGet({
  service,
  endpointPath,
  query = {},
  authHeader,
  fetchImpl = globalThis.fetch,
}) {
  const { url } = assertAllowedCityRpCall({ service, method: 'GET', endpointPath });
  const u = new URL(url);
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  const res = await fetchImpl(u.toString(), {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      Accept: 'application/json',
      'User-Agent': 'SafranWealthManagement-Worker/1.0 (read-only)',
    },
  });
  if (!res.ok) {
    const err = new Error(`GET ${service}${endpointPath} failed: HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}
