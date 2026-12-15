import { buildAuthorizeUrl, exchangeOAuthCode, cityrpGet } from './oauth.js';
import { decryptToken, buildBasicAuth, assertReadOnlyScopes } from './security.js';
import { InvoiceWatcherDO } from './invoiceWatcher.js';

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

    // 1. Start CityRP Read-Only OAuth Sign-Up (SPEC §11.1)
    if (request.method === 'GET' && url.pathname === '/api/oauth/start') {
      const state = crypto.randomUUID();
      const authorizeUrl = buildAuthorizeUrl({
        appId: env.CITYRP_APP_ID,
        redirectUri: env.CITYRP_REDIRECT_URI,
        scopes: env.REQUESTED_SCOPES,
        state,
      });
      return new Response(null, {
        status: 302,
        headers: {
          Location: authorizeUrl,
          'Set-Cookie': `swm_oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Max-Age=600; Path=/api/oauth/callback`,
        },
      });
    }

    // 2. OAuth Callback -> verify state -> exchange code -> store encrypted token -> pending client
    if (request.method === 'GET' && url.pathname === '/api/oauth/callback') {
      const code = url.searchParams.get('client_secret');
      const state = url.searchParams.get('state');
      const cookie = request.headers.get('Cookie') || '';
      const cookieMatch = cookie.match(/swm_oauth_state=([^;]+)/);

      if (!code || !state || !cookieMatch || cookieMatch[1] !== state) {
        return jsonResponse({ error: 'Invalid or expired OAuth state.' }, 400);
      }

      const result = await exchangeOAuthCode({
        clientSecret: code,
        appId: env.CITYRP_APP_ID,
        appToken: env.CITYRP_APP_TOKEN,
        encryptionKeyB64: env.TOKEN_ENCRYPTION_KEY,
      });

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

      const today = new Date().toISOString().slice(0, 10);
      const clientId = `cl-${result.minecraft_uuid.slice(0, 8)}`;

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

      return jsonResponse({
        ok: true,
        status: 'pending',
        client_id: clientId,
        mc_username: mcUsername,
        scopes_granted: result.scopes,
        message: 'Application recorded as pending. No client funds are held by Safran Wealth Management.',
      });
    }

    // 3. Owner-only "Export for Console" JSON (SPEC §11.5)
    if (request.method === 'GET' && url.pathname === '/api/admin/export-console') {
      if (!isOwnerAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }

      const [clients, accounts, holdings, plots, ledgerEntries] = await Promise.all([
        env.DB.prepare('SELECT id, mc_username, discord, display_name, risk_profile, goals, status, fee_plan_id, oauth_read_access, created, notes FROM clients').all(),
        env.DB.prepare('SELECT id, client_id, corp_name, account_name, kind, owner, balance, as_of FROM accounts').all(),
        env.DB.prepare('SELECT id, client_id, type, ref, qty, value, as_of FROM holdings').all(),
        env.DB.prepare('SELECT id, client_id, plot_id, name, borough, class, area, value, lien, lien_max, tenant_id, managed FROM plots').all(),
        env.DB.prepare('SELECT id, client_id, date, category, description, amount, source FROM ledger_entries').all(),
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
      });
    }

    return jsonResponse({ error: 'Not found' }, 404);
  },

  // Scheduled 6-hour per-client read-only refresh (SPEC §11.2)
  async scheduled(_event, env) {
    const rows = await env.DB.prepare(
      `SELECT t.client_id, t.mc_uuid, t.ciphertext_b64, t.iv_b64
       FROM oauth_tokens t
       JOIN clients c ON c.id = t.client_id
       WHERE c.oauth_read_access = 1`
    ).all();

    const asOf = new Date().toISOString().slice(0, 10);

    for (const row of rows.results || []) {
      try {
        const plainToken = await decryptToken(row, env.TOKEN_ENCRYPTION_KEY);
        const authHeader = buildBasicAuth(row.mc_uuid, plainToken);
        const corpList = await cityrpGet({
          service: 'citycorp',
          endpointPath: '/corp/list',
          query: { player_uuid: 'me', page: 1 },
          authHeader,
        });
        for (const corp of corpList.corps || []) {
          await env.DB.prepare(
            `INSERT INTO accounts (id, client_id, corp_name, account_name, kind, owner, balance, as_of)
             VALUES (?1, ?2, ?3, 'Main', 'corp-main', 'client', ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET balance=excluded.balance, as_of=excluded.as_of`
          )
            .bind(`acc-${row.client_id}-${corp.name.toLowerCase()}-main`, row.client_id, corp.name, Number(corp.balance) || 0, asOf)
            .run();
        }
      } catch (err) {
        if (err.status === 401 || err.status === 403) {
          // Client revoked OAuth access: stop syncing, delete token, preserve last data + as_of (SPEC §11.2)
          await env.DB.prepare('UPDATE clients SET oauth_read_access = 0 WHERE id = ?1').bind(row.client_id).run();
          await env.DB.prepare('DELETE FROM oauth_tokens WHERE client_id = ?1').bind(row.client_id).run();
        }
      }
    }
  },
};
