import { getSessionClientId, clearSession } from './sessions.js';

/**
 * Client Portal Read-Only API & Owner Backup Importer (portal/API_CONTRACT.md, T-020)
 *
 * Security & privacy (FSA s.21):
 * - Every /api/me* endpoint resolves client_id EXCLUSIVELY from the HttpOnly session cookie.
 * - No client_id query parameter is ever trusted.
 * - Zero money-moving or CityRP write operations exist here.
 */

export const PORTAL_CSP =
  "default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'";

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders },
  });
}

function cutoffIsoDate(monthsBack) {
  const m = Math.max(1, Math.min(120, parseInt(monthsBack || '6', 10) || 6));
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - m);
  return d.toISOString().slice(0, 10);
}

export async function handlePortalApi(request, env, url) {
  if (request.method === 'POST' && url.pathname === '/api/logout') {
    const clearCookie = await clearSession(request, env.DB);
    return json({ ok: true }, 200, { 'Set-Cookie': clearCookie });
  }

  if (request.method !== 'GET' || !url.pathname.startsWith('/api/me')) {
    return null;
  }

  const clientId = await getSessionClientId(request, env.DB);
  if (!clientId) {
    return json({ error: 'login_required' }, 401);
  }

  if (url.pathname === '/api/me') {
    const client = await env.DB.prepare(
      `SELECT display_name, mc_username, status, risk_profile, goals, oauth_read_access, created
       FROM clients WHERE id = ?1`
    )
      .bind(clientId)
      .first();

    if (!client) {
      return json({ error: 'login_required' }, 401);
    }

    const latestAcc = await env.DB.prepare(
      'SELECT MAX(as_of) AS max_as_of FROM accounts WHERE client_id = ?1'
    )
      .bind(clientId)
      .first();

    return json({
      client: {
        display_name: client.display_name || client.mc_username,
        mc_username: client.mc_username,
        status: client.status,
        risk_profile: client.risk_profile || null,
        goals: client.goals || null,
        oauth_read_access: Boolean(client.oauth_read_access),
        created: client.created,
      },
      firm: {
        name: 'Safran Wealth Management Ltd',
        owner: 'Robidemon2',
        contact: 'In-game /mail Robidemon2',
      },
      as_of: latestAcc?.max_as_of || new Date().toISOString().slice(0, 10),
    });
  }

  if (url.pathname === '/api/me/accounts') {
    const res = await env.DB.prepare(
      `SELECT id, corp_name, account_name, kind, balance, as_of
       FROM accounts WHERE client_id = ?1 ORDER BY corp_name, account_name`
    )
      .bind(clientId)
      .all();
    return json({ accounts: res.results || [] });
  }

  if (url.pathname === '/api/me/holdings') {
    const res = await env.DB.prepare(
      `SELECT id, type, ref, qty, value, as_of
       FROM holdings WHERE client_id = ?1 AND type IN ('shares', 'other') ORDER BY ref`
    )
      .bind(clientId)
      .all();
    return json({ holdings: res.results || [] });
  }

  if (url.pathname === '/api/me/plots') {
    const [plotsRes, tenantsRes] = await Promise.all([
      env.DB.prepare(
        `SELECT id, plot_id, name, borough, class, area, distance, value, lien, managed
         FROM plots WHERE client_id = ?1 ORDER BY name`
      )
        .bind(clientId)
        .all(),
      env.DB.prepare(
        `SELECT id, plot_id, mc_username, rent, period_days, start, "end", paid_through, status
         FROM tenants WHERE client_id = ?1 ORDER BY start DESC`
      )
        .bind(clientId)
        .all(),
    ]);

    return json({
      plots: (plotsRes.results || []).map((p) => ({
        ...p,
        distance: Number(p.distance) || 0,
        lien: Boolean(p.lien),
        managed: Boolean(p.managed),
      })),
      tenants: tenantsRes.results || [],
    });
  }

  if (url.pathname === '/api/me/ledger') {
    const since = cutoffIsoDate(url.searchParams.get('months'));
    const res = await env.DB.prepare(
      `SELECT id, date, category, description, amount, type
       FROM ledger_entries WHERE client_id = ?1 AND date >= ?2 ORDER BY date DESC, id DESC`
    )
      .bind(clientId, since)
      .all();

    const entries = (res.results || []).map((e) => {
      const num = Number(e.amount) || 0;
      const entryType = e.type === 'income' || e.type === 'expense' ? e.type : num < 0 ? 'expense' : 'income';
      return {
        id: e.id,
        date: e.date,
        category: e.category,
        description: e.description || '',
        amount: Math.abs(num),
        type: entryType,
      };
    });
    return json({ entries });
  }

  if (url.pathname === '/api/me/invoices') {
    const res = await env.DB.prepare(
      `SELECT id, period, description, amount, status, issued, paid_on
       FROM invoices WHERE client_id = ?1 ORDER BY issued DESC, id DESC`
    )
      .bind(clientId)
      .all();
    return json({ invoices: res.results || [] });
  }

  if (url.pathname === '/api/me/documents') {
    const res = await env.DB.prepare(
      `SELECT id, template, title, created, fields_json
       FROM documents WHERE client_id = ?1 ORDER BY created DESC, id DESC`
    )
      .bind(clientId)
      .all();

    const documents = (res.results || []).map((d) => {
      let fields = {};
      try {
        fields = JSON.parse(d.fields_json || '{}');
      } catch {
        fields = {};
      }
      return {
        id: d.id,
        template: d.template,
        title: d.title,
        created: d.created,
        fields,
      };
    });
    return json({ documents });
  }

  return json({ error: 'Not found' }, 404);
}

/**
 * Owner-only Console Backup JSON importer (POST /api/admin/import).
 * Explicitly ignores `complaints`, `incidents`, and `settings` (portal/API_CONTRACT.md).
 */
export async function handleAdminImport(request, env) {
  const payload = await request.json();
  if (!payload || typeof payload !== 'object') {
    return json({ error: 'Invalid JSON backup payload.' }, 400);
  }

  const today = new Date().toISOString().slice(0, 10);
  const counts = {
    clients: 0,
    accounts: 0,
    holdings: 0,
    plots: 0,
    tenants: 0,
    ledger: 0,
    documents: 0,
    invoices: 0,
  };

  // Map existing D1 clients by lowercase mc_username to preserve verified mc_uuid
  const existingClientsRes = await env.DB.prepare('SELECT id, mc_uuid, mc_username FROM clients').all();
  const uuidByUsername = new Map();
  for (const row of existingClientsRes.results || []) {
    if (row.mc_username && row.mc_uuid) {
      uuidByUsername.set(String(row.mc_username).toLowerCase(), row.mc_uuid);
    }
  }

  for (const c of payload.clients || []) {
    if (!c?.id || !c?.mc_username) continue;
    const mcUuid = c.mc_uuid || uuidByUsername.get(String(c.mc_username).toLowerCase()) || `unlinked-${c.id}`;
    await env.DB.prepare(
      `INSERT INTO clients (id, mc_uuid, mc_username, discord, display_name, risk_profile, goals, status, fee_plan_id, oauth_read_access, created, notes)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
       ON CONFLICT(id) DO UPDATE SET
         mc_uuid=COALESCE(NULLIF(excluded.mc_uuid, ''), clients.mc_uuid),
         mc_username=excluded.mc_username,
         discord=excluded.discord,
         display_name=excluded.display_name,
         risk_profile=excluded.risk_profile,
         goals=excluded.goals,
         status=excluded.status,
         fee_plan_id=excluded.fee_plan_id,
         oauth_read_access=excluded.oauth_read_access,
         notes=excluded.notes`
    )
      .bind(
        String(c.id),
        mcUuid,
        String(c.mc_username),
        c.discord || null,
        c.display_name || c.mc_username,
        c.risk_profile || null,
        c.goals || null,
        ['pending', 'active', 'inactive', 'closed'].includes(c.status) ? c.status : 'pending',
        c.fee_plan_id || null,
        c.oauth_read_access ? 1 : 0,
        c.created || today,
        c.notes || null
      )
      .run();
    counts.clients++;
  }

  for (const a of payload.accounts || []) {
    if (!a?.id || !a?.client_id) continue;
    const kind = ['corp-sub', 'personal', 'corp-main'].includes(a.kind) ? a.kind : 'corp-sub';
    await env.DB.prepare(
      `INSERT INTO accounts (id, client_id, corp_name, account_name, kind, owner, balance, as_of)
       VALUES (?1, ?2, ?3, ?4, ?5, 'client', ?6, ?7)
       ON CONFLICT(id) DO UPDATE SET corp_name=excluded.corp_name, account_name=excluded.account_name, kind=excluded.kind, balance=excluded.balance, as_of=excluded.as_of`
    )
      .bind(String(a.id), String(a.client_id), a.corp_name || '', a.account_name || 'Main', kind, Number(a.balance) || 0, a.as_of || today)
      .run();
    counts.accounts++;
  }

  for (const h of payload.holdings || []) {
    if (!h?.id || !h?.client_id) continue;
    if (h.type !== 'shares' && h.type !== 'other') continue; // No cash/plot duplication
    await env.DB.prepare(
      `INSERT INTO holdings (id, client_id, type, ref, qty, value, as_of)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT(id) DO UPDATE SET type=excluded.type, ref=excluded.ref, qty=excluded.qty, value=excluded.value, as_of=excluded.as_of`
    )
      .bind(String(h.id), String(h.client_id), h.type, h.ref || '', Number(h.qty) || 0, Number(h.value) || 0, h.as_of || today)
      .run();
    counts.holdings++;
  }

  for (const p of payload.plots || []) {
    if (!p?.id || !p?.client_id) continue;
    await env.DB.prepare(
      `INSERT INTO plots (id, client_id, plot_id, name, borough, class, area, distance, value, lien, lien_max, tenant_id, managed)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, borough=excluded.borough, class=excluded.class, area=excluded.area, distance=excluded.distance, value=excluded.value, lien=excluded.lien, lien_max=excluded.lien_max, tenant_id=excluded.tenant_id, managed=excluded.managed`
    )
      .bind(
        String(p.id),
        String(p.client_id),
        String(p.plot_id ?? p.name ?? p.id),
        p.name || '',
        p.borough || '',
        p.class || 'B',
        Number(p.area) || 0,
        Number(p.distance) || 0,
        Number(p.value) || 0,
        p.lien ? 1 : 0,
        Number(p.lien_max) || 0,
        p.tenant_id || null,
        p.managed ? 1 : 0
      )
      .run();
    counts.plots++;
  }

  for (const t of payload.tenants || []) {
    if (!t?.id || !t?.client_id) continue;
    await env.DB.prepare(
      `INSERT INTO tenants (id, client_id, plot_id, mc_username, rent, period_days, start, "end", paid_through, status)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
       ON CONFLICT(id) DO UPDATE SET plot_id=excluded.plot_id, mc_username=excluded.mc_username, rent=excluded.rent, period_days=excluded.period_days, start=excluded.start, "end"=excluded."end", paid_through=excluded.paid_through, status=excluded.status`
    )
      .bind(
        String(t.id),
        String(t.client_id),
        t.plot_id || null,
        t.mc_username || '',
        Number(t.rent) || 0,
        Number(t.period_days) || 7,
        t.start || null,
        t.end || null,
        t.paid_through || null,
        t.status || 'active'
      )
      .run();
    counts.tenants++;
  }

  for (const l of payload.ledger || payload.ledger_entries || []) {
    if (!l?.id || !l?.client_id) continue;
    const rawAmt = Number(l.amount) || 0;
    const entryType = l.type === 'income' || l.type === 'expense' ? l.type : rawAmt < 0 ? 'expense' : 'income';
    await env.DB.prepare(
      `INSERT INTO ledger_entries (id, client_id, date, category, description, amount, type, source)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       ON CONFLICT(id) DO UPDATE SET date=excluded.date, category=excluded.category, description=excluded.description, amount=excluded.amount, type=excluded.type`
    )
      .bind(String(l.id), String(l.client_id), l.date || today, l.category || 'other', l.description || '', Math.abs(rawAmt), entryType, l.source || 'console-import')
      .run();
    counts.ledger++;
  }

  for (const d of payload.docs || payload.documents || []) {
    if (!d?.id || !d?.client_id) continue;
    const fieldsJson = typeof d.fields === 'string' ? d.fields : JSON.stringify(d.fields || {});
    await env.DB.prepare(
      `INSERT INTO documents (id, client_id, template, title, created, fields_json)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(id) DO UPDATE SET template=excluded.template, title=excluded.title, created=excluded.created, fields_json=excluded.fields_json`
    )
      .bind(String(d.id), String(d.client_id), d.template || '', d.title || d.template || 'Document', d.created || today, fieldsJson)
      .run();
    counts.documents++;
  }

  for (const inv of payload.invoices || []) {
    if (!inv?.id || !inv?.client_id) continue;
    await env.DB.prepare(
      `INSERT INTO invoices (id, client_id, period, description, amount, status, issued, paid_on)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       ON CONFLICT(id) DO UPDATE SET period=excluded.period, description=excluded.description, amount=excluded.amount, status=excluded.status, issued=excluded.issued, paid_on=excluded.paid_on`
    )
      .bind(
        String(inv.id),
        String(inv.client_id),
        inv.period || '',
        inv.description || '',
        Number(inv.amount) || 0,
        inv.status === 'paid' ? 'paid' : 'unpaid',
        inv.issued || today,
        inv.paid_on || null
      )
      .run();
    counts.invoices++;
  }

  return json({ ok: true, imported: counts });
}

export function renderAdminUploadPage() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SWM Owner Backup Import</title>
  <style>
    body { margin:0; font-family: system-ui, sans-serif; background:#0d1014; color:#ece7de; padding:40px 20px; }
    .box { max-width:520px; margin:0 auto; background:#151a21; border:1px solid #29313c; border-radius:10px; padding:28px; }
    h1 { margin:0 0 8px; font-family: Georgia, serif; font-size:1.6rem; }
    p { color:#98a1ac; font-size:0.92rem; line-height:1.5; }
    label { display:block; margin:16px 0 6px; font-size:0.85rem; color:#8fb0d4; }
    input { width:100%; box-sizing:border-box; padding:10px; background:#1b212a; border:1px solid #29313c; border-radius:6px; color:#ece7de; }
    button { margin-top:18px; width:100%; padding:11px; border:none; border-radius:6px; background:#ece7de; color:#0d1014; font-weight:600; cursor:pointer; }
    pre { margin-top:16px; background:#090c10; border:1px solid #29313c; padding:12px; border-radius:6px; overflow:auto; font-size:0.82rem; color:#6cc49a; }
  </style>
</head>
<body>
  <div class="box">
    <h1>Safran Wealth Management — Owner Import</h1>
    <p>Upload a Console Backup JSON file to update the client portal database. Complaints, incidents, and settings are never imported.</p>
    <label for="key">Owner Admin Key (kept in sessionStorage only)</label>
    <input id="key" type="password" placeholder="Paste OWNER_ADMIN_KEY" />
    <label for="file">Console Backup JSON</label>
    <input id="file" type="file" accept=".json,application/json" />
    <button id="go" type="button">Upload &amp; Import to Portal</button>
    <pre id="out" style="display:none;"></pre>
  </div>
  <script>
    const keyEl = document.getElementById('key');
    const outEl = document.getElementById('out');
    const saved = sessionStorage.getItem('swm_owner_key');
    if (saved) keyEl.value = saved;
    document.getElementById('go').addEventListener('click', async () => {
      const k = keyEl.value.trim();
      const f = document.getElementById('file').files[0];
      if (!k || !f) { outEl.style.display='block'; outEl.textContent='Provide both admin key and backup JSON file.'; return; }
      sessionStorage.setItem('swm_owner_key', k);
      const text = await f.text();
      const res = await fetch('/api/admin/import', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + k, 'Content-Type': 'application/json' },
        body: text
      });
      outEl.style.display = 'block';
      outEl.textContent = 'HTTP ' + res.status + '\\n' + await res.text();
    });
  </script>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
    },
  });
}
