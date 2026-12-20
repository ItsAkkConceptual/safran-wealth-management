/**
 * Owner Admin Account Area API & UI (/admin/, /api/admin/*).
 * Strictly owner-authenticated via Authorization: Bearer <OWNER_ADMIN_KEY>.
 * Never exposes OAuth tokens, never makes outbound CityRP write calls.
 */

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

const VALID_CLIENT_STATUSES = new Set(['pending', 'active', 'inactive']);

export async function handleAdminApi(request, env, url) {
  const path = url.pathname;

  // GET /api/admin/overview
  if (request.method === 'GET' && path === '/api/admin/overview') {
    const [clients, accounts, invoices, syncErrors] = await Promise.all([
      env.DB.prepare(
        `SELECT id, mc_uuid, mc_username, display_name, status, oauth_read_access, created
         FROM clients ORDER BY created DESC, id ASC`
      ).all(),
      env.DB.prepare(
        `SELECT id, client_id, corp_name, account_name, kind, balance, as_of
         FROM accounts ORDER BY client_id, corp_name`
      ).all(),
      env.DB.prepare(
        `SELECT id, client_id, period, description, amount, status, issued, paid_on
         FROM invoices ORDER BY issued DESC, id DESC`
      ).all(),
      env.DB.prepare(
        `SELECT id, timestamp, client_id, endpoint, http_status, message
         FROM sync_errors ORDER BY id DESC LIMIT 25`
      ).all(),
    ]);

    const clientRows = clients.results || [];
    const accountRows = accounts.results || [];
    const invoiceRows = invoices.results || [];
    const errorRows = syncErrors.results || [];

    const totalTrackedBalance = accountRows.reduce((s, a) => s + (Number(a.balance) || 0), 0);
    const unpaidInvoices = invoiceRows.filter((i) => i.status !== 'paid');

    return json({
      summary: {
        total_clients: clientRows.length,
        active_clients: clientRows.filter((c) => c.status === 'active').length,
        pending_clients: clientRows.filter((c) => c.status === 'pending').length,
        total_tracked_balance: totalTrackedBalance,
        unpaid_invoice_count: unpaidInvoices.length,
        unpaid_invoice_total: unpaidInvoices.reduce((s, i) => s + (Number(i.amount) || 0), 0),
        sync_error_count: errorRows.length,
      },
      clients: clientRows,
      accounts: accountRows,
      invoices: invoiceRows,
      sync_errors: errorRows,
    });
  }

  // POST /api/admin/clients/:id/status
  const statusMatch = path.match(/^\/api\/admin\/clients\/([^/]+)\/status$/);
  if (request.method === 'POST' && statusMatch) {
    const clientId = decodeURIComponent(statusMatch[1]);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'Invalid JSON body.' }, 400);
    }
    const nextStatus = String(body?.status || '').toLowerCase();
    if (!VALID_CLIENT_STATUSES.has(nextStatus)) {
      return json({ error: 'Invalid status (expected pending, active, or inactive).' }, 400);
    }
    await env.DB.prepare('UPDATE clients SET status = ?1 WHERE id = ?2')
      .bind(nextStatus, clientId)
      .run();
    return json({ ok: true, id: clientId, status: nextStatus });
  }

  // POST /api/admin/invoices
  if (request.method === 'POST' && path === '/api/admin/invoices') {
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'Invalid JSON body.' }, 400);
    }
    const clientId = String(body?.client_id || '').trim();
    const period = String(body?.period || new Date().toISOString().slice(0, 7)).trim();
    const description = String(body?.description || 'Monthly management fee ($1,000) + 12% net gains').trim();
    const amount = Number(body?.amount);
    if (!clientId || !Number.isFinite(amount) || amount < 0) {
      return json({ error: 'Valid client_id and non-negative amount are required.' }, 400);
    }
    const today = new Date().toISOString().slice(0, 10);
    const id = `inv-${Date.now().toString(36)}`;
    await env.DB.prepare(
      `INSERT INTO invoices (id, client_id, period, description, amount, status, issued, paid_on)
       VALUES (?1, ?2, ?3, ?4, ?5, 'unpaid', ?6, NULL)`
    )
      .bind(id, clientId, period, description, amount, today)
      .run();
    return json({ ok: true, invoice: { id, client_id: clientId, period, description, amount, status: 'unpaid', issued: today } }, 201);
  }

  // POST /api/admin/invoices/:id/paid
  const paidMatch = path.match(/^\/api\/admin\/invoices\/([^/]+)\/paid$/);
  if (request.method === 'POST' && paidMatch) {
    const invoiceId = decodeURIComponent(paidMatch[1]);
    const today = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(`UPDATE invoices SET status = 'paid', paid_on = ?1 WHERE id = ?2`)
      .bind(today, invoiceId)
      .run();
    return json({ ok: true, id: invoiceId, status: 'paid', paid_on: today });
  }

  return null;
}

export function renderAdminAreaPage(publicSiteUrl = 'https://safranwealth.pages.dev') {
  const safeSite = String(publicSiteUrl || 'https://safranwealth.pages.dev').replace(/\/+$/, '');
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Owner Admin — Safran Wealth Management</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" />
  <style>
    :root {
      --bg:#f5f2eb; --panel:#ffffff; --raised:#faf8f3; --ink:#17191f; --muted:#525866;
      --line:#d4cec1; --accent:#1d4ed8; --saffron:#b45309; --saffron-dim:#fef3c7;
      --pos:#15803d; --pos-dim:#ecfdf5; --neg:#b91c1c; --neg-dim:#fef2f2;
    }
    * { box-sizing:border-box; }
    body {
      margin:0; font-family:'IBM Plex Sans',system-ui,sans-serif; color:var(--ink);
      background:var(--bg); background-image:radial-gradient(rgba(23,25,31,.055) 1px,transparent 1px);
      background-size:22px 22px; line-height:1.55; font-size:15px;
    }
    .mono { font-family:'IBM Plex Mono',ui-monospace,monospace; }
    .topbar {
      background:var(--ink); color:#e7e3da; border-bottom:2px solid var(--saffron);
      padding:10px 24px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;
      font-family:'IBM Plex Mono',monospace; font-size:0.78rem;
    }
    .topbar a { color:#fbbf24; text-decoration:none; }
    .topbar a:hover { text-decoration:underline; }
    .wrap { max-width:1120px; margin:32px auto; padding:0 20px 60px; }
    .card {
      background:var(--panel); border:1.5px solid var(--ink); border-radius:6px;
      padding:24px; box-shadow:3px 3px 0 #d4cec1; margin-bottom:22px;
    }
    h1 { margin:0 0 6px; font-size:1.75rem; letter-spacing:-0.02em; }
    h2 { margin:0 0 12px; font-size:1.2rem; }
    p.sub { margin:0 0 18px; color:var(--muted); font-size:0.92rem; }
    label { display:block; margin:12px 0 5px; font-family:'IBM Plex Mono',monospace; font-size:0.76rem; color:var(--muted); text-transform:uppercase; }
    input, select {
      width:100%; padding:9px 11px; border:1.5px solid var(--line); border-radius:4px;
      background:var(--raised); color:var(--ink); font-family:inherit; font-size:0.92rem;
    }
    input:focus, select:focus { outline:none; border-color:var(--ink); background:#fff; }
    button {
      font-family:'IBM Plex Mono',monospace; font-weight:600; font-size:0.8rem;
      padding:9px 16px; border-radius:4px; border:1.5px solid var(--ink); cursor:pointer;
      background:var(--ink); color:#fff; box-shadow:2px 2px 0 var(--saffron);
    }
    button:hover { background:var(--accent); border-color:var(--accent); }
    button.sec { background:#fff; color:var(--ink); box-shadow:2px 2px 0 var(--line); }
    button.sec:hover { background:var(--bg); color:var(--accent); border-color:var(--accent); }
    button.sm { padding:5px 10px; font-size:0.72rem; box-shadow:none; }
    .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:14px; margin-bottom:22px; }
    .stat { background:var(--panel); border:1.5px solid var(--line); border-radius:6px; padding:16px; box-shadow:3px 3px 0 #dcd6c8; }
    .stat-k { font-family:'IBM Plex Mono',monospace; font-size:0.7rem; text-transform:uppercase; color:var(--muted); }
    .stat-v { font-family:'IBM Plex Mono',monospace; font-size:1.35rem; font-weight:600; margin-top:4px; }
    .tabs { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:18px; border-bottom:1.5px solid var(--ink); padding-bottom:12px; }
    .tab { background:#fff; color:var(--muted); border:1.5px solid var(--line); box-shadow:none; }
    .tab.active { background:var(--ink); color:#fff; border-color:var(--ink); box-shadow:2px 2px 0 var(--saffron); }
    table { width:100%; border-collapse:collapse; font-size:0.88rem; }
    th, td { text-align:left; padding:10px 10px; border-bottom:1px dashed var(--line); vertical-align:middle; }
    th { font-family:'IBM Plex Mono',monospace; font-size:0.72rem; text-transform:uppercase; color:var(--muted); background:var(--bg); border-bottom:1.5px solid var(--ink); }
    .pill { display:inline-block; font-family:'IBM Plex Mono',monospace; font-size:0.68rem; font-weight:600; padding:2px 7px; border-radius:3px; text-transform:uppercase; }
    .pill-active, .pill-paid { background:var(--pos-dim); color:var(--pos); border:1px solid #bbf7d0; }
    .pill-pending, .pill-unpaid { background:var(--saffron-dim); color:var(--saffron); border:1px solid #f5d08a; }
    .pill-inactive { background:#f3f4f6; color:var(--muted); border:1px solid var(--line); }
    .row-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:12px; align-items:end; }
    pre { background:var(--ink); color:#86efac; padding:12px; border-radius:4px; overflow:auto; font-size:0.78rem; margin-top:12px; }
    .hidden { display:none !important; }
    .err { color:var(--neg); font-family:'IBM Plex Mono',monospace; font-size:0.82rem; margin-top:10px; }
  </style>
</head>
<body>
  <div class="topbar">
    <span><strong>SAFRAN WEALTH MANAGEMENT</strong> // OWNER ADMIN AREA</span>
    <span>
      <a href="${safeSite}">Public Site</a> &nbsp;|&nbsp;
      <a href="/portal/">Client Portal</a> &nbsp;|&nbsp;
      <a href="#" id="logoutLink" class="hidden">Sign Out</a>
    </span>
  </div>

  <div class="wrap">
    <!-- Login View -->
    <div id="loginBox" class="card" style="max-width:480px;margin:48px auto;">
      <div class="mono" style="font-size:0.72rem;color:var(--saffron);font-weight:600;margin-bottom:6px;">// OWNER AUTHENTICATION</div>
      <h1>Admin Account Sign-In</h1>
      <p class="sub">Enter your <code>OWNER_ADMIN_KEY</code> to manage clients, invoices ($1,000/mo + 12% gains), and Console sync. Stored in tab <code>sessionStorage</code> only.</p>
      <label for="keyInput">Owner Admin Key</label>
      <input id="keyInput" type="password" placeholder="Paste OWNER_ADMIN_KEY" autocomplete="off" />
      <div style="margin-top:16px;"><button id="loginBtn" type="button" style="width:100%;">Sign In to Admin Area →</button></div>
      <div id="loginErr" class="err hidden"></div>
    </div>

    <!-- Dashboard View -->
    <div id="dash" class="hidden">
      <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
        <div>
          <div class="mono" style="font-size:0.72rem;color:var(--saffron);font-weight:600;">// NON-CUSTODIAL OPERATIONS · READ-ONLY CITYRP</div>
          <h1>Owner Admin Dashboard</h1>
        </div>
        <div style="display:flex;gap:8px;">
          <button id="refreshBtn" class="sec" type="button">↻ Refresh Data</button>
          <button id="exportBtn" class="sec" type="button">↓ Export for Console</button>
        </div>
      </div>

      <div id="stats" class="stats"></div>

      <div class="tabs">
        <button class="tab active" data-tab="clients" type="button">Clients</button>
        <button class="tab" data-tab="invoices" type="button">Invoices ($1k + 12%)</button>
        <button class="tab" data-tab="sync" type="button">Console Backup Import</button>
        <button class="tab" data-tab="health" type="button">Sync Health</button>
      </div>

      <section id="tab-clients" class="card">
        <h2>Clients &amp; Read-Only OAuth Status</h2>
        <p class="sub">Approve pending CityRP sign-ups after written agreements are signed. Zero client funds are ever held by SWM.</p>
        <div style="overflow-x:auto;">
          <table>
            <thead><tr><th>ID</th><th>MC Username</th><th>Status</th><th>Read-Only OAuth</th><th>Created</th><th>Action</th></tr></thead>
            <tbody id="clientsBody"></tbody>
          </table>
        </div>
      </section>

      <section id="tab-invoices" class="card hidden">
        <h2>Create Invoice — Fee Calculator ($1,000/mo + 12% Net Gains)</h2>
        <div class="row-grid" style="margin-bottom:20px;padding-bottom:18px;border-bottom:1px dashed var(--line);">
          <div>
            <label for="invClient">Client</label>
            <select id="invClient"></select>
          </div>
          <div>
            <label for="invPeriod">Period (YYYY-MM)</label>
            <input id="invPeriod" type="text" />
          </div>
          <div>
            <label for="invGains">Net Gains Above HWM ($)</label>
            <input id="invGains" type="number" min="0" step="1" value="0" />
          </div>
          <div>
            <label for="invTotal">Invoice Total ($)</label>
            <input id="invTotal" type="number" min="0" step="1" value="1000" />
          </div>
          <div>
            <button id="createInvBtn" type="button" style="width:100%;">Issue Invoice</button>
          </div>
        </div>
        <div id="invMsg" class="mono" style="font-size:0.8rem;color:var(--pos);margin-bottom:14px;"></div>

        <h2>Issued Invoices</h2>
        <div style="overflow-x:auto;">
          <table>
            <thead><tr><th>ID</th><th>Client</th><th>Period</th><th>Description</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
            <tbody id="invoicesBody"></tbody>
          </table>
        </div>
      </section>

      <section id="tab-sync" class="card hidden">
        <h2>Upload SWM Console Backup JSON</h2>
        <p class="sub">Sync client profiles, plots, tenants, invoices, and documents from your private SWM Console into the Client Portal. Complaints, incidents, and settings are automatically excluded.</p>
        <label for="fileInput">Console Backup JSON File</label>
        <input id="fileInput" type="file" accept=".json,application/json" />
        <div style="margin-top:14px;"><button id="importBtn" type="button">Upload &amp; Import to Portal</button></div>
        <pre id="importOut" class="hidden"></pre>
      </section>

      <section id="tab-health" class="card hidden">
        <h2>Recent Sync Errors (No Tokens Logged)</h2>
        <p class="sub">401 errors revoke the token automatically; 403 scope notices are logged here for inspection.</p>
        <div style="overflow-x:auto;">
          <table>
            <thead><tr><th>Time</th><th>Client</th><th>Endpoint</th><th>HTTP</th><th>Message</th></tr></thead>
            <tbody id="errorsBody"></tbody>
          </table>
        </div>
      </section>
    </div>
  </div>

  <script>
    let adminKey = sessionStorage.getItem('swm_owner_key') || '';
    let state = null;
    const $ = (id) => document.getElementById(id);
    const fmt = (n) => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

    async function api(path, opts = {}) {
      const headers = Object.assign({ 'Authorization': 'Bearer ' + adminKey }, opts.headers || {});
      const res = await fetch(path, Object.assign({}, opts, { headers }));
      const text = await res.text();
      let data = null;
      try { data = JSON.parse(text); } catch {}
      if (!res.ok) throw new Error((data && data.error) || ('HTTP ' + res.status));
      return data;
    }

    function render() {
      const s = state.summary;
      $('stats').innerHTML = [
        ['Total Clients', s.total_clients],
        ['Active / Pending', s.active_clients + ' / ' + s.pending_clients],
        ['Tracked Client Balances', fmt(s.total_tracked_balance)],
        ['Unpaid Invoices', s.unpaid_invoice_count + ' (' + fmt(s.unpaid_invoice_total) + ')'],
      ].map(([k, v]) => '<div class="stat"><div class="stat-k">' + k + '</div><div class="stat-v">' + v + '</div></div>').join('');

      $('clientsBody').innerHTML = state.clients.length ? state.clients.map((c) => {
        const next = c.status === 'active' ? 'pending' : 'active';
        const btnTxt = c.status === 'active' ? 'Set Pending' : 'Approve → Active';
        return '<tr>'
          + '<td class="mono">' + esc(c.id) + '</td>'
          + '<td><strong>' + esc(c.mc_username || c.display_name) + '</strong></td>'
          + '<td><span class="pill pill-' + esc(c.status) + '">' + esc(c.status) + '</span></td>'
          + '<td class="mono">' + (c.oauth_read_access ? 'Connected (.get)' : 'Not linked') + '</td>'
          + '<td class="mono">' + esc(c.created || '—') + '</td>'
          + '<td><button class="sm sec" data-cid="' + esc(c.id) + '" data-next="' + next + '">' + btnTxt + '</button></td>'
          + '</tr>';
      }).join('') : '<tr><td colspan="6" style="color:var(--muted);">No clients yet.</td></tr>';

      $('invClient').innerHTML = state.clients.map((c) =>
        '<option value="' + esc(c.id) + '">' + esc(c.mc_username || c.display_name || c.id) + ' (' + esc(c.id) + ')</option>'
      ).join('');
      if (!$('invPeriod').value) $('invPeriod').value = new Date().toISOString().slice(0, 7);

      $('invoicesBody').innerHTML = state.invoices.length ? state.invoices.map((i) =>
        '<tr>'
        + '<td class="mono">' + esc(i.id) + '</td>'
        + '<td class="mono">' + esc(i.client_id) + '</td>'
        + '<td class="mono">' + esc(i.period) + '</td>'
        + '<td>' + esc(i.description || '—') + '</td>'
        + '<td class="mono"><strong>' + fmt(i.amount) + '</strong></td>'
        + '<td><span class="pill pill-' + esc(i.status) + '">' + esc(i.status) + '</span></td>'
        + '<td>' + (i.status === 'paid' ? ('<span class="mono">' + esc(i.paid_on || 'Paid') + '</span>') : ('<button class="sm" data-pay="' + esc(i.id) + '">Mark Paid</button>')) + '</td>'
        + '</tr>'
      ).join('') : '<tr><td colspan="7" style="color:var(--muted);">No invoices issued yet.</td></tr>';

      $('errorsBody').innerHTML = state.sync_errors.length ? state.sync_errors.map((e) =>
        '<tr><td class="mono">' + esc(e.timestamp) + '</td><td class="mono">' + esc(e.client_id) + '</td><td class="mono">' + esc(e.endpoint) + '</td><td class="mono">' + esc(e.http_status) + '</td><td>' + esc(e.message) + '</td></tr>'
      ).join('') : '<tr><td colspan="5" style="color:var(--muted);">No sync errors recorded.</td></tr>';
    }

    async function loadDashboard() {
      state = await api('/api/admin/overview');
      $('loginBox').classList.add('hidden');
      $('dash').classList.remove('hidden');
      $('logoutLink').classList.remove('hidden');
      render();
    }

    $('loginBtn').addEventListener('click', async () => {
      adminKey = $('keyInput').value.trim();
      $('loginErr').classList.add('hidden');
      if (!adminKey) { $('loginErr').textContent = 'Enter OWNER_ADMIN_KEY.'; $('loginErr').classList.remove('hidden'); return; }
      try {
        await loadDashboard();
        sessionStorage.setItem('swm_owner_key', adminKey);
      } catch (err) {
        $('loginErr').textContent = 'Sign-in failed: ' + err.message;
        $('loginErr').classList.remove('hidden');
      }
    });

    $('logoutLink').addEventListener('click', (e) => {
      e.preventDefault();
      sessionStorage.removeItem('swm_owner_key');
      adminKey = '';
      $('dash').classList.add('hidden');
      $('logoutLink').classList.add('hidden');
      $('loginBox').classList.remove('hidden');
      $('keyInput').value = '';
    });

    $('refreshBtn').addEventListener('click', () => loadDashboard().catch((e) => alert(e.message)));

    $('exportBtn').addEventListener('click', async () => {
      try {
        const data = await api('/api/admin/export-console');
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'swm-console-export-' + new Date().toISOString().slice(0, 10) + '.json';
        a.click();
      } catch (err) { alert(err.message); }
    });

    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        ['clients', 'invoices', 'sync', 'health'].forEach((t) => {
          $('tab-' + t).classList.toggle('hidden', t !== btn.dataset.tab);
        });
      });
    });

    $('clientsBody').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-cid]');
      if (!btn) return;
      try {
        await api('/api/admin/clients/' + encodeURIComponent(btn.dataset.cid) + '/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: btn.dataset.next }),
        });
        await loadDashboard();
      } catch (err) { alert(err.message); }
    });

    $('invGains').addEventListener('input', () => {
      const gains = Math.max(0, Number($('invGains').value) || 0);
      $('invTotal').value = Math.round(1000 + gains * 0.12);
    });

    $('createInvBtn').addEventListener('click', async () => {
      const gains = Math.max(0, Number($('invGains').value) || 0);
      const amount = Number($('invTotal').value);
      const desc = gains > 0
        ? ('Monthly fee ($1,000) + 12% performance fee on ' + fmt(gains) + ' net gains')
        : 'Monthly management fee ($1,000)';
      try {
        await api('/api/admin/invoices', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ client_id: $('invClient').value, period: $('invPeriod').value.trim(), description: desc, amount }),
        });
        $('invMsg').textContent = 'Invoice issued (' + fmt(amount) + ').';
        await loadDashboard();
      } catch (err) { alert(err.message); }
    });

    $('invoicesBody').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-pay]');
      if (!btn) return;
      try {
        await api('/api/admin/invoices/' + encodeURIComponent(btn.dataset.pay) + '/paid', { method: 'POST' });
        await loadDashboard();
      } catch (err) { alert(err.message); }
    });

    $('importBtn').addEventListener('click', async () => {
      const f = $('fileInput').files[0];
      if (!f) { alert('Choose a Console Backup JSON file first.'); return; }
      try {
        const data = await api('/api/admin/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: await f.text(),
        });
        $('importOut').classList.remove('hidden');
        $('importOut').textContent = JSON.stringify(data, null, 2);
        await loadDashboard();
      } catch (err) {
        $('importOut').classList.remove('hidden');
        $('importOut').textContent = 'Error: ' + err.message;
      }
    });

    if (adminKey) {
      loadDashboard().catch(() => { sessionStorage.removeItem('swm_owner_key'); adminKey = ''; });
    }
  </script>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'",
    },
  });
}
