import { buildAuthorizeUrl, exchangeOAuthCode, cityrpGet } from './oauth.js';
import { decryptToken, buildBasicAuth, assertReadOnlyScopes, generatePkcePair } from './security.js';
import { InvoiceWatcherDO } from './invoiceWatcher.js';
import { createSession, readCookie } from './sessions.js';
import { handlePortalApi, handleAdminImport, PORTAL_CSP } from './portalApi.js';
import { handleAdminApi, renderAdminAreaPage } from './adminArea.js';

export { InvoiceWatcherDO };

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function isOwnerAuthorized(request, env) {
  const auth = request.headers.get('Authorization') || '';
  return Boolean(env.OWNER_ADMIN_KEY) && auth === `Bearer ${env.OWNER_ADMIN_KEY}`;
}

/**
 * Filters a CityCorp `/corp/list` response to ONLY corporations owned by the client's UUID
 * (never counting an employer's corporation as the client's wealth — M-012 #1).
 */
export function filterOwnedCorps(corps, clientMcUuid) {
  const target = String(clientMcUuid || '').trim().toLowerCase();
  if (!target || !Array.isArray(corps)) return [];
  return corps.filter((c) => String(c?.owner || '').trim().toLowerCase() === target);
}

/**
 * Classifies an HTTP sync error:
 * - 401 => token revoked (stop syncing, delete ciphertext, keep last data + as_of)
 * - 403 => missing scope on a single endpoint (log to sync_errors without deleting token)
 */
export function classifySyncError(status) {
  if (status === 401) return 'revoked';
  if (status === 403) return 'scope_denied';
  return 'transient';
}

function inferPlotClass(name, labels = []) {
  const n = String(name || '').toLowerCase();
  if (/^[ry]\d+/.test(n)) return 'R';
  if (/^i\d+/.test(n)) return 'I';
  if (/^f\d+/.test(n)) return 'F';
  if (/^b\d+/.test(n)) return 'B';
  const txt = (labels || []).map((l) => String(l?.label || l || '').toLowerCase()).join(' ');
  if (txt.includes('residential')) return 'R';
  if (txt.includes('industrial')) return 'I';
  if (txt.includes('farm')) return 'F';
  return 'B';
}

async function logSyncError(db, clientId, endpoint, status, message) {
  await db
    .prepare(
      `INSERT INTO sync_errors (timestamp, client_id, endpoint, http_status, message)
       VALUES (?1, ?2, ?3, ?4, ?5)`
    )
    .bind(new Date().toISOString(), clientId, endpoint, Number(status) || 0, String(message || '').slice(0, 200))
    .run();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        service: 'swm-cityrp-backend',
        read_only_enforced: true,
        scopes: assertReadOnlyScopes(env.REQUESTED_SCOPES || 'corp.player.info.get,corp.info.get'),
      });
    }

    // 1. Start CityRP Read-Only OAuth 2.0 + S256 PKCE Sign-Up or Portal Login
    if (request.method === 'GET' && url.pathname === '/api/oauth/start') {
      const mode = url.searchParams.get('mode') === 'login' ? 'login' : 'signup';
      const state = crypto.randomUUID();
      const { codeVerifier, codeChallenge } = await generatePkcePair();
      const authorizeUrl = buildAuthorizeUrl({
        appId: env.CITYRP_APP_ID,
        redirectUri: env.CITYRP_REDIRECT_URI,
        scopes: env.REQUESTED_SCOPES,
        state,
        codeChallenge,
      });
      return new Response(null, {
        status: 302,
        headers: {
          Location: authorizeUrl,
          'Set-Cookie': `swm_oauth_state=${state}:${mode}:${codeVerifier}; HttpOnly; Secure; SameSite=Lax; Max-Age=600; Path=/api/oauth/callback`,
        },
      });
    }

    // 2. OAuth Callback -> verify state + PKCE -> exchange code -> login session OR pending signup
    if (request.method === 'GET' && url.pathname === '/api/oauth/callback') {
      const code = url.searchParams.get('client_secret') || url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const cookieVal = readCookie(request, 'swm_oauth_state') || '';
      const [expectedState, mode, codeVerifier] = cookieVal.split(':');

      if (!code || !state || !expectedState || expectedState !== state || !codeVerifier) {
        return jsonResponse({ error: 'Invalid or expired OAuth state.' }, 400);
      }

      if (!env.CITYRP_APP_TOKEN || !env.TOKEN_ENCRYPTION_KEY) {
        return jsonResponse(
          { error: 'Worker secrets not fully configured (requires CITYRP_APP_TOKEN and TOKEN_ENCRYPTION_KEY).' },
          503
        );
      }

      let result;
      try {
        result = await exchangeOAuthCode({
          clientSecret: code,
          appId: env.CITYRP_APP_ID,
          appToken: env.CITYRP_APP_TOKEN,
          redirectUri: env.CITYRP_REDIRECT_URI,
          codeVerifier,
          encryptionKeyB64: env.TOKEN_ENCRYPTION_KEY,
        });
      } catch (err) {
        const msg = err?.name === 'ReadOnlyViolationError'
          ? 'Refused non-read-only OAuth scopes (only .get scopes are permitted).'
          : (err?.message || 'OAuth token exchange failed.');
        return jsonResponse({ error: msg }, 400);
      }

      let mcUsername = result.minecraft_uuid;
      try {
        const player = await cityrpGet({
          service: 'citycorp',
          endpointPath: '/player',
          authHeader: result.authHeader,
        });
        if (player?.name) mcUsername = player.name;
      } catch {
        // Fallback to UUID if player lookup is unavailable
      }

      const existing = await env.DB.prepare('SELECT id FROM clients WHERE mc_uuid = ?1')
        .bind(result.minecraft_uuid)
        .first();

      const today = new Date().toISOString().slice(0, 10);
      const clientId = existing?.id || `cl-${result.minecraft_uuid.slice(0, 8)}`;

      await env.DB.prepare(
        `INSERT INTO clients (id, mc_uuid, mc_username, display_name, status, oauth_read_access, created)
         VALUES (?1, ?2, ?3, ?3, 'pending', 1, ?4)
         ON CONFLICT(mc_uuid) DO UPDATE SET mc_username=excluded.mc_username, oauth_read_access=1`
      )
        .bind(clientId, result.minecraft_uuid, mcUsername, today)
        .run();

      await env.DB.prepare(
        `INSERT INTO oauth_tokens (client_id, mc_uuid, scopes, ciphertext_b64, iv_b64, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(client_id) DO UPDATE SET scopes=excluded.scopes, ciphertext_b64=excluded.ciphertext_b64, iv_b64=excluded.iv_b64, updated_at=excluded.updated_at`
      )
        .bind(
          clientId,
          result.minecraft_uuid,
          result.scopes.join(','),
          result.encrypted.ciphertext_b64,
          result.encrypted.iv_b64,
          new Date().toISOString()
        )
        .run();

      const clearOAuthCookie = 'swm_oauth_state=; HttpOnly; Secure; SameSite=Lax; Max-Age=0; Path=/api/oauth/callback';

      // Login mode for existing client -> set HttpOnly swm_session cookie & redirect to /portal/
      if (mode === 'login' && existing?.id) {
        const { cookieHeader } = await createSession(env.DB, existing.id);
        const headers = new Headers({ Location: '/portal/' });
        headers.append('Set-Cookie', clearOAuthCookie);
        headers.append('Set-Cookie', cookieHeader);
        return new Response(null, { status: 302, headers });
      }

      const siteBase = String(env.PUBLIC_SITE_URL || 'https://itsakkconceptual.github.io/safran-wealth-management').replace(/\/+$/, '');
      return new Response(null, {
        status: 302,
        headers: {
          Location: `${siteBase}/apply.html?status=pending`,
          'Set-Cookie': clearOAuthCookie,
        },
      });
    }

    // 2b. Client Portal read-only endpoints (/api/me*, /api/logout)
    const portalResp = await handlePortalApi(request, env, url);
    if (portalResp) return portalResp;

    // 2c. Owner Admin Account Area (/admin/, /api/admin/*)
    if (request.method === 'POST' && url.pathname === '/api/admin/import') {
      if (!isOwnerAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
      return handleAdminImport(request, env);
    }

    if (url.pathname.startsWith('/api/admin/') && url.pathname !== '/api/admin/export-console') {
      if (!isOwnerAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }
      const adminResp = await handleAdminApi(request, env, url);
      if (adminResp) return adminResp;
    }

    if (request.method === 'GET' && (url.pathname === '/admin' || url.pathname === '/admin/')) {
      return renderAdminAreaPage(env.PUBLIC_SITE_URL);
    }

    // 2d. Serve portal/public/ static assets at /portal/* with strict CSP
    if (request.method === 'GET' && (url.pathname === '/portal' || url.pathname.startsWith('/portal/'))) {
      if (url.pathname === '/portal') {
        return new Response(null, { status: 302, headers: { Location: '/portal/' } });
      }
      if (env.ASSETS) {
        const stripped = url.pathname.slice('/portal'.length) || '/';
        const assetUrl = new URL(stripped, url.origin);
        const assetRes = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: 'GET', headers: request.headers }));
        const headers = new Headers(assetRes.headers);
        headers.set('Content-Security-Policy', PORTAL_CSP);
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(assetRes.body, { status: assetRes.status, headers });
      }
    }

    // 3. Owner-only "Export for Console" JSON (SPEC §9 & §11.5 — includes invoices)
    if (request.method === 'GET' && url.pathname === '/api/admin/export-console') {
      if (!isOwnerAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }

      const [clients, accounts, holdings, plots, ledgerEntries, invoices] = await Promise.all([
        env.DB.prepare('SELECT id, mc_username, discord, display_name, risk_profile, goals, status, fee_plan_id, oauth_read_access, created, notes FROM clients').all(),
        env.DB.prepare('SELECT id, client_id, corp_name, account_name, kind, owner, balance, as_of FROM accounts').all(),
        env.DB.prepare('SELECT id, client_id, type, ref, qty, value, as_of FROM holdings').all(),
        env.DB.prepare('SELECT id, client_id, plot_id, name, borough, class, area, value, lien, lien_max, tenant_id, managed FROM plots').all(),
        env.DB.prepare('SELECT id, client_id, date, category, description, amount, source FROM ledger_entries').all(),
        env.DB.prepare('SELECT id, client_id, period, amount, status, issued, paid_on FROM invoices').all(),
      ]);

      return jsonResponse({
        meta: {
          schema: 'swm-spec-v9',
          source: 'swm-worker-export',
          as_of: new Date().toISOString().slice(0, 10),
          read_only_verified: true,
        },
        clients: clients.results || [],
        accounts: accounts.results || [],
        holdings: holdings.results || [],
        plots: plots.results || [],
        ledger_entries: ledgerEntries.results || [],
        invoices: invoices.results || [],
      });
    }

    return jsonResponse({ error: 'Not found' }, 404);
  },

  // Scheduled 6-hour per-client read-only refresh (SPEC §11.2, M-012 #1-#3)
  async scheduled(_event, env) {
    const rows = await env.DB.prepare(
      `SELECT t.client_id, t.mc_uuid, t.ciphertext_b64, t.iv_b64
       FROM oauth_tokens t
       JOIN clients c ON c.id = t.client_id
       WHERE c.oauth_read_access = 1`
    ).all();

    const asOf = new Date().toISOString().slice(0, 10);

    for (const row of rows.results || []) {
      const plainToken = await decryptToken(row, env.TOKEN_ENCRYPTION_KEY);
      const authHeader = buildBasicAuth(row.mc_uuid, plainToken);
      let revoked = false;

      const handleEndpointError = async (endpoint, err) => {
        const kind = classifySyncError(err.status);
        if (kind === 'revoked') {
          revoked = true;
          await env.DB.prepare('UPDATE clients SET oauth_read_access = 0 WHERE id = ?1').bind(row.client_id).run();
          await env.DB.prepare('DELETE FROM oauth_tokens WHERE client_id = ?1').bind(row.client_id).run();
        } else if (kind === 'scope_denied') {
          await logSyncError(env.DB, row.client_id, endpoint, 403, 'Missing scope on endpoint (token kept)');
        } else {
          await logSyncError(env.DB, row.client_id, endpoint, err.status || 0, err.message);
        }
      };

      // A. Owned corporations + sub-accounts + transactions
      try {
        const corpList = await cityrpGet({
          service: 'citycorp',
          endpointPath: '/corp/list',
          query: { player_uuid: 'me', page: 1 },
          authHeader,
        });
        const ownedCorps = filterOwnedCorps(corpList.corps || [], row.mc_uuid);

        for (const corp of ownedCorps) {
          await env.DB.prepare(
            `INSERT INTO accounts (id, client_id, corp_name, account_name, kind, owner, balance, as_of)
             VALUES (?1, ?2, ?3, 'Main', 'corp-main', 'client', ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET balance=excluded.balance, as_of=excluded.as_of`
          )
            .bind(`acc-${row.client_id}-${corp.name.toLowerCase()}-main`, row.client_id, corp.name, Number(corp.balance) || 0, asOf)
            .run();

          // Sub-accounts (e.g. SWM-Managed)
          try {
            const accList = await cityrpGet({
              service: 'citycorp',
              endpointPath: '/corp/accounts/list',
              query: { corp_name: corp.name, page: 1 },
              authHeader,
            });
            for (const sub of accList.accounts || []) {
              if (!sub?.name) continue;
              const slug = `${corp.name}-${sub.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
              await env.DB.prepare(
                `INSERT INTO accounts (id, client_id, corp_name, account_name, kind, owner, balance, as_of)
                 VALUES (?1, ?2, ?3, ?4, 'corp-sub', 'client', ?5, ?6)
                 ON CONFLICT(id) DO UPDATE SET balance=excluded.balance, as_of=excluded.as_of`
              )
                .bind(`acc-${row.client_id}-${slug}`, row.client_id, corp.name, sub.name, Number(sub.balance) || 0, asOf)
                .run();

              // Sub-account transactions -> ledger_entries
              try {
                const txList = await cityrpGet({
                  service: 'citycorp',
                  endpointPath: '/corp/accounts/transactions/list',
                  query: { corp_name: corp.name, account_name: sub.name, page: 1 },
                  authHeader,
                });
                for (let i = 0; i < (txList.transactions || []).length; i++) {
                  const tx = txList.transactions[i];
                  const txType = String(tx.type || tx.action || 'transaction').toLowerCase();
                  const rawAmt = Number(tx.amount) || 0;
                  const signedAmt = /withdraw|fee|tax|out/.test(txType) ? -Math.abs(rawAmt) : rawAmt;
                  const txDate = tx.timestamp ? new Date(tx.timestamp).toISOString().slice(0, 10) : asOf;
                  await env.DB.prepare(
                    `INSERT OR IGNORE INTO ledger_entries (id, client_id, date, category, description, amount, source)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'cityrp-sync')`
                  )
                    .bind(`led-${row.client_id}-${tx.id ?? `${slug}-${txDate}-${i}`}`, row.client_id, txDate, txType, tx.description || `${sub.name} ${txType}`, signedAmt)
                    .run();
                }
              } catch (err) {
                await handleEndpointError('/corp/accounts/transactions/list', err);
                if (revoked) break;
              }
            }
          } catch (err) {
            await handleEndpointError('/corp/accounts/list', err);
            if (revoked) break;
          }
        }
      } catch (err) {
        await handleEndpointError('/corp/list', err);
      }

      if (revoked) continue;

      // B. Client-owned plots (CityRealty)
      try {
        const plotList = await cityrpGet({
          service: 'cityrealty',
          endpointPath: '/plot/list',
          query: { owner_uuid: 'me', page: 1 },
          authHeader,
        });
        for (const p of plotList.plots || []) {
          if (!p?.name) continue;
          const pClass = inferPlotClass(p.name, p.regionLabelList);
          const borough = p.borough || (Array.isArray(p.regionLabelList) && p.regionLabelList[0]?.label) || 'Unknown';
          await env.DB.prepare(
            `INSERT INTO plots (id, client_id, plot_id, name, borough, class, area, value, lien, lien_max, tenant_id, managed)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 0)
             ON CONFLICT(id) DO UPDATE SET borough=excluded.borough, area=excluded.area, value=excluded.value, tenant_id=excluded.tenant_id`
          )
            .bind(
              `plot-${row.client_id}-${String(p.name).toLowerCase()}`,
              row.client_id,
              String(p.id ?? p.name),
              p.name,
              borough,
              pClass,
              Number(p.area) || 0,
              Number(p.price || p.value) || 0,
              p.lien ? 1 : 0,
              Number(p.lien_max) || 0,
              p.tenant?.uuid || p.renter || null
            )
            .run();
        }
      } catch (err) {
        await handleEndpointError('/plot/list', err);
      }
    }
  },
};
