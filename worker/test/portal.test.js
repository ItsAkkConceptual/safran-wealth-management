import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { createSession } from '../src/sessions.js';

/**
 * Minimal in-memory mock D1 database supporting the exact queries in sessions.js & portalApi.js,
 * seeded with TWO clients (cl-alice & cl-bob) to prove strict per-client isolation (T-020, FSA s.21).
 */
function createMockD1() {
  const store = {
    sessions: new Map(),
    clients: [
      { id: 'cl-alice', mc_uuid: 'uuid-alice', mc_username: 'Alice', display_name: 'Alice', status: 'active', risk_profile: 'Moderate', goals: 'Income', oauth_read_access: 1, created: '2026-12-01', notes: 'PRIVATE_NOTE_ALICE' },
      { id: 'cl-bob', mc_uuid: 'uuid-bob', mc_username: 'Bob', display_name: 'Bob', status: 'active', risk_profile: 'Aggressive', goals: 'Growth', oauth_read_access: 1, created: '2026-12-02', notes: 'PRIVATE_NOTE_BOB' },
    ],
    accounts: [
      { id: 'acc-a1', client_id: 'cl-alice', corp_name: 'AliceCorp', account_name: 'SWM-Managed', kind: 'corp-sub', owner: 'client', balance: 40000, as_of: '2026-12-15' },
      { id: 'acc-b1', client_id: 'cl-bob', corp_name: 'BobCorp', account_name: 'SWM-Managed', kind: 'corp-sub', owner: 'client', balance: 999999, as_of: '2026-12-15' },
    ],
    holdings: [
      { id: 'h-a1', client_id: 'cl-alice', type: 'shares', ref: 'ACME', qty: 10, value: 1200, as_of: '2026-12-15' },
      { id: 'h-b1', client_id: 'cl-bob', type: 'shares', ref: 'MEGA', qty: 500, value: 88000, as_of: '2026-12-15' },
    ],
    plots: [
      { id: 'p-a1', client_id: 'cl-alice', plot_id: '10', name: 'b020', borough: 'Cypress Bay', class: 'B', area: 1245, distance: 348, value: 15000, lien: 0, managed: 1 },
      { id: 'p-b1', client_id: 'cl-bob', plot_id: '99', name: 'r100', borough: 'Salmonberry', class: 'R', area: 113757, distance: 1015, value: 250000, lien: 0, managed: 1 },
    ],
    tenants: [
      { id: 't-a1', client_id: 'cl-alice', plot_id: 'p-a1', mc_username: 'TenantA', rent: 500, period_days: 7, start: '2026-12-01', end: '2027-01-01', paid_through: '2026-12-20', status: 'active' },
      { id: 't-b1', client_id: 'cl-bob', plot_id: 'p-b1', mc_username: 'TenantB', rent: 9000, period_days: 30, start: '2026-12-01', end: '2027-01-01', paid_through: '2026-12-20', status: 'active' },
    ],
    ledger_entries: [
      { id: 'l-a1', client_id: 'cl-alice', date: '2026-12-14', category: 'rent', description: 'Rent from TenantA', amount: 500, type: 'income', source: 'console' },
      { id: 'l-a2', client_id: 'cl-alice', date: '2026-12-14', category: 'tax', description: 'Weekly balance tax', amount: -50, type: null, source: 'console' },
      { id: 'l-b1', client_id: 'cl-bob', date: '2026-12-14', category: 'rent', description: 'Secret Bob rent', amount: 9000, type: 'income', source: 'console' },
    ],
    invoices: [
      { id: 'inv-a1', client_id: 'cl-alice', period: '2026-12', description: 'Monthly advisory fee', amount: 250, status: 'unpaid', issued: '2026-12-01', paid_on: null },
      { id: 'inv-b1', client_id: 'cl-bob', period: '2026-12', description: 'Bob advisory fee', amount: 4000, status: 'paid', issued: '2026-12-01', paid_on: '2026-12-03' },
    ],
    documents: [
      { id: 'doc-a1', client_id: 'cl-alice', template: 'client_agreement', title: 'Alice Agreement', created: '2026-12-01', fields_json: '{"client":"Alice"}' },
      { id: 'doc-b1', client_id: 'cl-bob', template: 'client_agreement', title: 'Bob Secret Agreement', created: '2026-12-02', fields_json: '{"client":"Bob"}' },
    ],
    complaints_imported: 0,
    incidents_imported: 0,
  };

  function prepare(sql) {
    const s = sql.replace(/\s+/g, ' ').trim();
    return {
      bind(...args) {
        return {
          async run() {
            if (s.startsWith('INSERT INTO sessions')) {
              store.sessions.set(args[0], { token_hash: args[0], client_id: args[1], created: args[2], expires: args[3] });
            } else if (s.startsWith('DELETE FROM sessions')) {
              store.sessions.delete(args[0]);
            } else if (s.startsWith('INSERT INTO clients')) {
              const idx = store.clients.findIndex((c) => c.id === args[0]);
              const rec = { id: args[0], mc_uuid: args[1], mc_username: args[2], discord: args[3], display_name: args[4], risk_profile: args[5], goals: args[6], status: args[7], fee_plan_id: args[8], oauth_read_access: args[9], created: args[10], notes: args[11] };
              if (idx >= 0) store.clients[idx] = rec; else store.clients.push(rec);
            } else if (s.startsWith('INSERT INTO accounts')) {
              const idx = store.accounts.findIndex((x) => x.id === args[0]);
              const rec = { id: args[0], client_id: args[1], corp_name: args[2], account_name: args[3], kind: args[4], owner: 'client', balance: args[5], as_of: args[6] };
              if (idx >= 0) store.accounts[idx] = rec; else store.accounts.push(rec);
            } else if (s.startsWith('INSERT INTO holdings')) {
              const idx = store.holdings.findIndex((x) => x.id === args[0]);
              const rec = { id: args[0], client_id: args[1], type: args[2], ref: args[3], qty: args[4], value: args[5], as_of: args[6] };
              if (idx >= 0) store.holdings[idx] = rec; else store.holdings.push(rec);
            } else if (s.startsWith('INSERT INTO plots')) {
              const idx = store.plots.findIndex((x) => x.id === args[0]);
              const rec = { id: args[0], client_id: args[1], plot_id: args[2], name: args[3], borough: args[4], class: args[5], area: args[6], distance: args[7], value: args[8], lien: args[9], lien_max: args[10], tenant_id: args[11], managed: args[12] };
              if (idx >= 0) store.plots[idx] = rec; else store.plots.push(rec);
            } else if (s.startsWith('INSERT INTO tenants')) {
              const idx = store.tenants.findIndex((x) => x.id === args[0]);
              const rec = { id: args[0], client_id: args[1], plot_id: args[2], mc_username: args[3], rent: args[4], period_days: args[5], start: args[6], end: args[7], paid_through: args[8], status: args[9] };
              if (idx >= 0) store.tenants[idx] = rec; else store.tenants.push(rec);
            } else if (s.startsWith('INSERT INTO ledger_entries')) {
              const idx = store.ledger_entries.findIndex((x) => x.id === args[0]);
              const rec = { id: args[0], client_id: args[1], date: args[2], category: args[3], description: args[4], amount: args[5], type: args[6], source: args[7] };
              if (idx >= 0) store.ledger_entries[idx] = rec; else store.ledger_entries.push(rec);
            } else if (s.startsWith('INSERT INTO documents')) {
              const idx = store.documents.findIndex((x) => x.id === args[0]);
              const rec = { id: args[0], client_id: args[1], template: args[2], title: args[3], created: args[4], fields_json: args[5] };
              if (idx >= 0) store.documents[idx] = rec; else store.documents.push(rec);
            } else if (s.startsWith('INSERT INTO invoices')) {
              const idx = store.invoices.findIndex((x) => x.id === args[0]);
              const rec = { id: args[0], client_id: args[1], period: args[2], description: args[3], amount: args[4], status: args[5], issued: args[6], paid_on: args[7] };
              if (idx >= 0) store.invoices[idx] = rec; else store.invoices.push(rec);
            }
            return { success: true };
          },
          async first() {
            if (s.includes('FROM sessions')) return store.sessions.get(args[0]) || null;
            if (s.includes('FROM clients WHERE id = ?1')) return store.clients.find((c) => c.id === args[0]) || null;
            if (s.includes('MAX(as_of)')) {
              const accs = store.accounts.filter((a) => a.client_id === args[0]);
              return { max_as_of: accs[0]?.as_of || null };
            }
            return null;
          },
          async all() {
            if (s.includes('FROM accounts WHERE client_id = ?1')) return { results: store.accounts.filter((x) => x.client_id === args[0]) };
            if (s.includes('FROM holdings WHERE client_id = ?1')) return { results: store.holdings.filter((x) => x.client_id === args[0] && (x.type === 'shares' || x.type === 'other')) };
            if (s.includes('FROM plots WHERE client_id = ?1')) return { results: store.plots.filter((x) => x.client_id === args[0]) };
            if (s.includes('FROM tenants WHERE client_id = ?1')) return { results: store.tenants.filter((x) => x.client_id === args[0]) };
            if (s.includes('FROM ledger_entries WHERE client_id = ?1')) return { results: store.ledger_entries.filter((x) => x.client_id === args[0] && x.date >= args[1]) };
            if (s.includes('FROM invoices WHERE client_id = ?1')) return { results: store.invoices.filter((x) => x.client_id === args[0]) };
            if (s.includes('FROM documents WHERE client_id = ?1')) return { results: store.documents.filter((x) => x.client_id === args[0]) };
            return { results: [] };
          },
        };
      },
      async all() {
        if (s.includes('SELECT id, mc_uuid, mc_username FROM clients')) return { results: store.clients };
        return { results: [] };
      },
    };
  }

  return { prepare, _store: store };
}

test('unauthenticated requests to all /api/me* endpoints return 401 login_required', async () => {
  const env = { DB: createMockD1(), OWNER_ADMIN_KEY: 'secret-owner-key' };
  const paths = [
    '/api/me',
    '/api/me/accounts',
    '/api/me/holdings',
    '/api/me/plots',
    '/api/me/ledger?months=6',
    '/api/me/invoices',
    '/api/me/documents',
  ];
  for (const p of paths) {
    const res = await worker.fetch(new Request(`https://example.workers.dev${p}`), env);
    assert.equal(res.status, 401, `expected 401 on ${p}`);
    const body = await res.json();
    assert.deepEqual(body, { error: 'login_required' });
  }
});

test('two-client isolation: logged-in Alice never receives Bob rows (even with spoofed query param)', async () => {
  const db = createMockD1();
  const env = { DB: db, OWNER_ADMIN_KEY: 'secret-owner-key' };
  const { rawToken, tokenHash } = await createSession(db, 'cl-alice');
  assert.notEqual(rawToken, tokenHash, 'only SHA-256 hash is stored in sessions');

  const headers = { Cookie: `swm_session=${rawToken}` };

  // Even if caller tries to pass ?client_id=cl-bob, session wins exclusively
  const meRes = await worker.fetch(new Request('https://example.workers.dev/api/me?client_id=cl-bob', { headers }), env);
  assert.equal(meRes.status, 200);
  const me = await meRes.json();
  assert.equal(me.client.mc_username, 'Alice');
  assert.equal(me.client.notes, undefined, 'internal notes must not leak to client');

  const acc = await (await worker.fetch(new Request('https://example.workers.dev/api/me/accounts?client_id=cl-bob', { headers }), env)).json();
  assert.equal(acc.accounts.length, 1);
  assert.equal(acc.accounts[0].corp_name, 'AliceCorp');

  const hold = await (await worker.fetch(new Request('https://example.workers.dev/api/me/holdings', { headers }), env)).json();
  assert.equal(hold.holdings.length, 1);
  assert.equal(hold.holdings[0].ref, 'ACME');

  const plots = await (await worker.fetch(new Request('https://example.workers.dev/api/me/plots', { headers }), env)).json();
  assert.equal(plots.plots.length, 1);
  assert.equal(plots.plots[0].name, 'b020');
  assert.equal(plots.tenants.length, 1);
  assert.equal(plots.tenants[0].mc_username, 'TenantA');

  const ledger = await (await worker.fetch(new Request('https://example.workers.dev/api/me/ledger?months=6', { headers }), env)).json();
  assert.equal(ledger.entries.length, 2);
  assert.ok(ledger.entries.every((e) => e.amount >= 0 && (e.type === 'income' || e.type === 'expense')));
  assert.ok(!JSON.stringify(ledger).includes('Secret Bob'));

  const inv = await (await worker.fetch(new Request('https://example.workers.dev/api/me/invoices', { headers }), env)).json();
  assert.equal(inv.invoices.length, 1);
  assert.equal(inv.invoices[0].id, 'inv-a1');

  const docs = await (await worker.fetch(new Request('https://example.workers.dev/api/me/documents', { headers }), env)).json();
  assert.equal(docs.documents.length, 1);
  assert.equal(docs.documents[0].fields.client, 'Alice');

  // Logout destroys session -> subsequent /api/me returns 401
  const outRes = await worker.fetch(new Request('https://example.workers.dev/api/logout', { method: 'POST', headers }), env);
  assert.equal(outRes.status, 200);
  const afterOut = await worker.fetch(new Request('https://example.workers.dev/api/me', { headers }), env);
  assert.equal(afterOut.status, 401);
});

test('POST /api/admin/import enforces owner auth, upserts data, and ignores complaints/incidents/settings', async () => {
  const db = createMockD1();
  const env = { DB: db, OWNER_ADMIN_KEY: 'owner-secret-xyz' };

  const badAuth = await worker.fetch(
    new Request('https://example.workers.dev/api/admin/import', { method: 'POST', body: '{}' }),
    env
  );
  assert.equal(badAuth.status, 401);

  const backup = {
    clients: [{ id: 'cl-charlie', mc_username: 'Charlie', display_name: 'Charlie', status: 'active' }],
    accounts: [{ id: 'acc-c1', client_id: 'cl-charlie', corp_name: 'CharlieCo', account_name: 'SWM-Managed', kind: 'corp-sub', balance: 12000, as_of: '2026-12-15' }],
    holdings: [
      { id: 'h-c1', client_id: 'cl-charlie', type: 'shares', ref: 'SWM', qty: 5, value: 500, as_of: '2026-12-15' },
      { id: 'h-skip', client_id: 'cl-charlie', type: 'cash', ref: 'dup', qty: 1, value: 12000, as_of: '2026-12-15' },
    ],
    plots: [{ id: 'p-c1', client_id: 'cl-charlie', name: 'b001', borough: 'Cypress Bay', class: 'B', area: 1056, distance: 87, value: 50000 }],
    tenants: [{ id: 't-c1', client_id: 'cl-charlie', plot_id: 'p-c1', mc_username: 'RenterC', rent: 800, period_days: 7, status: 'active' }],
    ledger: [{ id: 'l-c1', client_id: 'cl-charlie', date: '2026-12-15', category: 'rent', description: 'Rent', amount: 800, type: 'income' }],
    docs: [{ id: 'd-c1', client_id: 'cl-charlie', template: 'statement', title: 'Dec Statement', created: '2026-12-15', fields: { total: 12000 } }],
    invoices: [{ id: 'inv-c1', client_id: 'cl-charlie', period: '2026-12', description: 'Fee', amount: 100, status: 'unpaid', issued: '2026-12-15' }],
    complaints: [{ id: 'cmp-1', summary: 'MUST NOT BE IMPORTED' }],
    incidents: [{ id: 'inc-1', description: 'MUST NOT BE IMPORTED' }],
    settings: { admin_secret: 'MUST NOT BE IMPORTED' },
  };

  const okRes = await worker.fetch(
    new Request('https://example.workers.dev/api/admin/import', {
      method: 'POST',
      headers: { Authorization: 'Bearer owner-secret-xyz', 'Content-Type': 'application/json' },
      body: JSON.stringify(backup),
    }),
    env
  );
  assert.equal(okRes.status, 200);
  const resJson = await okRes.json();
  assert.equal(resJson.ok, true);
  assert.equal(resJson.imported.clients, 1);
  assert.equal(resJson.imported.holdings, 1, 'cash holding must be skipped');
  assert.equal(resJson.imported.documents, 1);
  assert.equal(resJson.imported.invoices, 1);
});


test('Owner Admin Area (/api/admin/*) strictly requires Bearer OWNER_ADMIN_KEY and serves /admin/', async () => {
  const db = createMockD1();
  const env = { DB: db, OWNER_ADMIN_KEY: 'owner-secret-xyz', PUBLIC_SITE_URL: 'https://safranwealth.pages.dev' };

  // Unauthenticated admin API calls must return 401
  for (const [method, path] of [
    ['GET', '/api/admin/overview'],
    ['POST', '/api/admin/clients/cl-alice/status'],
    ['POST', '/api/admin/invoices'],
    ['POST', '/api/admin/invoices/inv-a1/paid'],
  ]) {
    const res = await worker.fetch(new Request(`https://example.workers.dev${path}`, { method }), env);
    assert.equal(res.status, 401, `${method} ${path} must return 401 without Bearer key`);
  }

  // /admin/ renders the sign-in gated HTML shell
  const page = await worker.fetch(new Request('https://example.workers.dev/admin/'), env);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('Admin Account Sign-In'));
  assert.ok(!html.includes('Alice'), 'unauthenticated /admin/ shell must not embed client data');
});
