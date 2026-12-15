#!/usr/bin/env node
'use strict';

/**
 * Safran Wealth Management — Read-Only CityRP Sync CLI (T-008)
 *
 * Usage:
 *   node sync/index.js --client-id cl-001 --owner <mc_username> [--corp <corp_name>] [--dry-run]
 *
 * Writes SPEC §9 JSON snapshots to data/exports/<YYYY-MM-DD>/<client_id>.json (git-ignored).
 * Strictly GET-only; never calls any POST, PATCH, PUT, or DELETE endpoint.
 */

const fs = require('fs');
const path = require('path');
const { loadEnvFile, createReadOnlyClient } = require('./client');
const { buildSnapshotExport } = require('./transform');

function parseArgs(argv) {
  const args = { dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--client-id') args.clientId = argv[++i];
    else if (a === '--owner') args.owner = argv[++i];
    else if (a === '--corp') args.corp = argv[++i];
    else if (a === '--out-dir') args.outDir = argv[++i];
  }
  return args;
}

async function main() {
  loadEnvFile();
  const args = parseArgs(process.argv.slice(2));
  const clientId = args.clientId || 'self';
  const asOf = new Date().toISOString().slice(0, 10);

  const client = createReadOnlyClient({
    uuid: process.env.CITYRP_MINECRAFT_UUID,
    token: process.env.CITYRP_APP_TOKEN,
  });

  let corp = null;
  let subAccounts = [];
  let transactions = [];
  let plots = [];

  if (args.corp) {
    corp = await client.get('citycorp', '/corp', { corp_name: args.corp });
    try {
      subAccounts = await client.getAllPages({
        service: 'citycorp',
        endpointPath: '/corp/accounts/list',
        query: { corp_name: args.corp },
        listKey: 'accounts',
      });
    } catch (err) {
      if (err.status !== 403 && err.status !== 404) throw err;
    }

    for (const acc of subAccounts) {
      if (!acc?.name) continue;
      try {
        const txs = await client.getAllPages({
          service: 'citycorp',
          endpointPath: '/corp/accounts/transactions/list',
          query: { corp_name: args.corp, account_name: acc.name },
          listKey: 'transactions',
          maxPages: 10,
        });
        for (const tx of txs) {
          transactions.push({ ...tx, accountName: acc.name });
        }
      } catch (err) {
        if (err.status !== 403 && err.status !== 404) throw err;
      }
    }
  }

  const plotQuery = args.owner ? { owner_name: args.owner } : { owner_uuid: 'me' };
  plots = await client.getAllPages({
    service: 'cityrealty',
    endpointPath: '/plot/list',
    query: plotQuery,
    listKey: 'plots',
  });

  const snapshot = buildSnapshotExport({
    clientId,
    mcUsername: args.owner || null,
    asOf,
    corp,
    subAccounts,
    transactions,
    plots,
  });

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          as_of: asOf,
          accounts: snapshot.accounts.length,
          holdings: snapshot.holdings.length,
          plots: snapshot.plots.length,
          ledger_entries: snapshot.ledger_entries.length,
        },
        null,
        2
      )
    );
    return;
  }

  const outBase = args.outDir || path.resolve(__dirname, '..', 'data', 'exports', asOf);
  fs.mkdirSync(outBase, { recursive: true });
  const safeName = String(clientId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const outPath = path.join(outBase, `${safeName}.json`);
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(
    JSON.stringify({
      exported: outPath,
      accounts: snapshot.accounts.length,
      holdings: snapshot.holdings.length,
      plots: snapshot.plots.length,
      ledger_entries: snapshot.ledger_entries.length,
    })
  );
}

main().catch((err) => {
  console.error(`[swm-sync] ERROR: ${err.message}`);
  process.exit(1);
});
