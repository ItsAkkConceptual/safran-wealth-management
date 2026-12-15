'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  assertReadOnlyRequest,
  createReadOnlyClient,
  ReadOnlyViolationError,
} = require('./client');
const { buildSnapshotExport } = require('./transform');

test('refuses POST, PATCH, PUT, and DELETE even on allowlisted paths', async () => {
  let networkCalled = false;
  const fakeFetch = async () => {
    networkCalled = true;
    throw new Error('Network should never be reached for write methods');
  };

  const client = createReadOnlyClient({
    uuid: '00000000-0000-0000-0000-000000000000',
    token: 'crp_test_only',
    fetchImpl: fakeFetch,
  });

  for (const method of ['POST', 'PATCH', 'PUT', 'DELETE', 'post', 'patch', 'delete']) {
    await assert.rejects(
      () => client.request({ service: 'citycorp', method, endpointPath: '/corp' }),
      (err) => err instanceof ReadOnlyViolationError && err.code === 'READ_ONLY_VIOLATION'
    );
  }
  assert.equal(networkCalled, false, 'fetch must never be invoked on refused write methods');
});

test('refuses all CityCorp money-moving and write endpoints even with GET', async () => {
  let networkCalled = false;
  const fakeFetch = async () => {
    networkCalled = true;
    throw new Error('Network should never be reached for non-allowlisted paths');
  };

  const client = createReadOnlyClient({
    uuid: '00000000-0000-0000-0000-000000000000',
    token: 'crp_test_only',
    fetchImpl: fakeFetch,
  });

  const forbiddenPaths = [
    '/corp/pay',
    '/corp/send',
    '/corp/b2b',
    '/corp/ad',
    '/corp/hq',
    '/corp/description',
    '/corp/discord',
    '/corp/transfer-ownership',
    '/corp/accounts/withdraw',
    '/corp/accounts/deposit',
    '/corp/accounts/transfer',
    '/corp/staff/fire',
    '/corp/staff/promote',
    '/corp/ipo',
    '/corp/delist',
    '/token',
  ];

  for (const endpointPath of forbiddenPaths) {
    await assert.rejects(
      () => client.get('citycorp', endpointPath),
      (err) => err instanceof ReadOnlyViolationError
    );
  }
  assert.equal(networkCalled, false);
});

test('refuses path traversal and query smuggling attempts', () => {
  for (const badPath of ['/corp/../corp/pay', '/corp?amount=500', '/corp#pay', '/corp\\pay']) {
    assert.throws(
      () => assertReadOnlyRequest({ service: 'citycorp', method: 'GET', endpointPath: badPath }),
      ReadOnlyViolationError
    );
  }
});

test('allows explicitly allowlisted GET paths and sends hardcoded GET + Basic Auth', async () => {
  let captured = null;
  const fakeFetch = async (url, init) => {
    captured = { url, init };
    return {
      ok: true,
      status: 200,
      json: async () => ({ id: 236, name: 'TestCorp', balance: 1000 }),
    };
  };

  const client = createReadOnlyClient({
    uuid: 'test-uuid',
    token: 'test-token',
    fetchImpl: fakeFetch,
  });

  const data = await client.get('citycorp', '/corp', { corp_name: 'TestCorp' });
  assert.equal(data.name, 'TestCorp');
  assert.equal(captured.init.method, 'GET');
  assert.equal(captured.url, 'https://api.cityrp.org/citycorp/corp?corp_name=TestCorp');
  assert.ok(captured.init.headers.Authorization.startsWith('Basic '));
});

test('transforms CityRP responses into SPEC §9 schema with owner="client"', () => {
  const snap = buildSnapshotExport({
    clientId: 'cl-001',
    mcUsername: 'Alice',
    asOf: '2026-12-15',
    corp: { name: 'AliceHoldings', balance: 50000 },
    subAccounts: [{ name: 'SWM-Managed', balance: 25000 }],
    transactions: [{ id: 10, type: 'deposit', amount: 5000, timestamp: '2026-12-14T12:00:00Z' }],
    plots: [{ id: 42, name: 'b020', area: 1245, price: 15000, regionLabelList: [{ label: 'Cypress Bay' }] }],
  });

  assert.equal(snap.meta.schema, 'swm-spec-v9');
  assert.equal(snap.meta.read_only_verified, true);
  assert.equal(snap.accounts.length, 2);
  assert.ok(snap.accounts.every((a) => a.owner === 'client'));
  assert.equal(snap.accounts[1].kind, 'corp-sub');
  assert.equal(snap.accounts[1].balance, 25000);
  assert.equal(snap.holdings.length, 0, 'cash and plot items must not be duplicated into holdings');
  assert.equal(snap.plots[0].class, 'B');
  assert.equal(snap.plots[0].borough, 'Cypress Bay');
  assert.equal(snap.ledger_entries[0].date, '2026-12-14');
  assert.equal(snap.ledger_entries[0].amount, 5000);
});
