import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertReadOnlyScopes,
  assertAllowedCityRpCall,
  encryptToken,
  decryptToken,
  ReadOnlyViolationError,
} from '../src/security.js';
import { buildAuthorizeUrl } from '../src/oauth.js';
import { matchDepositToInvoice } from '../src/invoiceWatcher.js';
import { filterOwnedCorps, classifySyncError } from '../src/index.js';

test('refuses any non-.get OAuth scope before redirect or storage', () => {
  for (const bad of [
    'corp.staff.write',
    'corp.account.create',
    'corp.delete',
    'corp.info.get,corp.staff.write',
    '',
  ]) {
    assert.throws(() => assertReadOnlyScopes(bad), ReadOnlyViolationError);
  }

  const ok = assertReadOnlyScopes('corp.player.info.get,corp.info.get,realty.player.info.get,realty.plot.info.get');
  assert.equal(ok.length, 4);
});

test('buildAuthorizeUrl builds CityRP S256 PKCE consent URL for read-only scopes and rejects writes', () => {
  const url = buildAuthorizeUrl({
    appId: '44',
    redirectUri: 'https://example.workers.dev/api/oauth/callback',
    scopes: 'corp.player.info.get,corp.info.get',
    state: 'csrf-123',
    codeChallenge: 'pkce-challenge-abc',
  });
  assert.ok(url.startsWith('https://cityrp.org/authorize?'));
  assert.ok(url.includes('state=csrf-123'));
  assert.ok(url.includes('code_challenge=pkce-challenge-abc'));
  assert.ok(url.includes('code_challenge_method=S256'));

  assert.throws(
    () =>
      buildAuthorizeUrl({
        appId: '44',
        redirectUri: 'https://example.workers.dev/api/oauth/callback',
        scopes: 'corp.account.create',
        state: 'csrf-123',
        codeChallenge: 'pkce-challenge-abc',
      }),
    ReadOnlyViolationError
  );
});

test('allows only POST auth:/token and allowlisted GET paths; blocks all writes', () => {
  assert.equal(
    assertAllowedCityRpCall({ service: 'auth', method: 'POST', endpointPath: '/token' }).method,
    'POST'
  );
  assert.equal(
    assertAllowedCityRpCall({ service: 'citycorp', method: 'GET', endpointPath: '/corp' }).method,
    'GET'
  );

  for (const [service, method, endpointPath] of [
    ['citycorp', 'POST', '/corp/ad'],
    ['citycorp', 'PATCH', '/corp/pay'],
    ['citycorp', 'PATCH', '/corp/send'],
    ['citycorp', 'PATCH', '/corp/b2b'],
    ['citycorp', 'DELETE', '/corp'],
    ['citycorp', 'GET', '/corp/pay'],
    ['citycorp', 'GET', '/corp/accounts/withdraw'],
    ['citycorp', 'GET', '/corp/../corp/pay'],
  ]) {
    assert.throws(
      () => assertAllowedCityRpCall({ service, method, endpointPath }),
      ReadOnlyViolationError
    );
  }
});

test('encrypts and decrypts OAuth tokens with AES-256-GCM without exposing plaintext', async () => {
  const rawKey = new Uint8Array(32).fill(7);
  const keyB64 = Buffer.from(rawKey).toString('base64');
  const secretToken = 'crpoa_example_read_only_token_12345';

  const enc = await encryptToken(secretToken, keyB64);
  assert.ok(enc.ciphertext_b64 && enc.iv_b64);
  assert.equal(enc.ciphertext_b64.includes('crpoa_'), false);

  const dec = await decryptToken(enc, keyB64);
  assert.equal(dec, secretToken);
});

test('matches CorpDepositEvent on SafranWM to unpaid client invoice and ignores other corps', () => {
  const openInvoices = [
    { id: 'inv-001', client_mc_uuid: 'aaaa-1111', amount: 500, status: 'unpaid' },
  ];

  const validEvent = {
    type: 'EVENT_TRIGGERED',
    name: 'CorpDepositEvent',
    event: {
      corporation: { name: 'SafranWM' },
      depositer: { uuid: 'aaaa-1111', name: 'Alice' },
      amount: 500,
      cancelled: false,
    },
  };
  const matched = matchDepositToInvoice(validEvent, 'SafranWM', openInvoices);
  assert.equal(matched?.invoiceId, 'inv-001');

  const otherCorpEvent = {
    ...validEvent,
    event: { ...validEvent.event, corporation: { name: 'OtherCorp' } },
  };
  assert.equal(matchDepositToInvoice(otherCorpEvent, 'SafranWM', openInvoices), null);
});

test('filterOwnedCorps keeps only corporations owned by client UUID (excludes employers)', () => {
  const corps = [
    { name: 'ClientCorp', owner: 'aaaa-1111', balance: 50000 },
    { name: 'EmployerCorp', owner: 'bbbb-2222', balance: 999999 },
  ];
  const owned = filterOwnedCorps(corps, 'AAAA-1111');
  assert.equal(owned.length, 1);
  assert.equal(owned[0].name, 'ClientCorp');
});

test('classifySyncError treats only 401 as revoked and 403 as scope_denied', () => {
  assert.equal(classifySyncError(401), 'revoked');
  assert.equal(classifySyncError(403), 'scope_denied');
  assert.equal(classifySyncError(500), 'transient');
});
