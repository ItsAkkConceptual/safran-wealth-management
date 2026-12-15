'use strict';

/**
 * Transforms raw CityRP read-only API responses into the shared SPEC §9 schema
 * for one-click import into the SWM Console.
 *
 * Schema reference: docs/SPEC.md §9
 *   Account     { id, client_id, corp_name, account_name, kind: "corp-sub"|"personal"|"corp-main",
 *                 owner: "client" (always), balance, as_of }
 *   Holding     { id, client_id, type: "cash"|"shares"|"plot"|"other", ref, qty, value, as_of }
 *   Plot        { id, client_id, plot_id, name, borough, class, area, value, lien: bool,
 *                 lien_max, tenant_id, managed: bool }
 *   LedgerEntry { id, client_id, date, category, description, amount, source }
 */

function toIsoDate(ts) {
  if (!ts) return new Date().toISOString().slice(0, 10);
  const d = typeof ts === 'number' ? new Date(ts) : new Date(String(ts));
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function inferPlotClass(name, labels = []) {
  const n = String(name || '').toLowerCase();
  if (/^r\d+/.test(n) || /^y\d+/.test(n)) return 'R';
  if (/^i\d+/.test(n)) return 'I';
  if (/^f\d+/.test(n)) return 'F';
  if (/^b\d+/.test(n)) return 'B';
  const labelText = labels.map((l) => String(l?.label || l || '').toLowerCase()).join(' ');
  if (labelText.includes('residential')) return 'R';
  if (labelText.includes('industrial')) return 'I';
  if (labelText.includes('farm')) return 'F';
  return 'B';
}

function buildSnapshotExport({
  clientId,
  mcUsername,
  asOf = new Date().toISOString().slice(0, 10),
  corp = null,
  subAccounts = [],
  transactions = [],
  plots = [],
}) {
  const accounts = [];
  const holdings = [];
  const normalizedPlots = [];
  const ledgerEntries = [];

  if (corp && corp.name) {
    const corpBal = Number(corp.balance) || 0;
    const mainAccId = `acc-${clientId}-${corp.name.toLowerCase()}-main`;
    accounts.push({
      id: mainAccId,
      client_id: clientId,
      corp_name: corp.name,
      account_name: 'Main',
      kind: 'corp-main',
      owner: 'client', // Always client-owned (FSA s.2(b)-(d), SPEC §3)
      balance: corpBal,
      as_of: asOf,
    });
    holdings.push({
      id: `hold-${clientId}-${corp.name.toLowerCase()}-main`,
      client_id: clientId,
      type: 'cash',
      ref: `${corp.name} / Main`,
      qty: 1,
      value: corpBal,
      as_of: asOf,
    });
  }

  for (const sub of subAccounts || []) {
    if (!sub || !sub.name) continue;
    const bal = Number(sub.balance) || 0;
    const corpName = corp?.name || sub.corp_name || 'UnknownCorp';
    const slug = `${corpName}-${sub.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    accounts.push({
      id: `acc-${clientId}-${slug}`,
      client_id: clientId,
      corp_name: corpName,
      account_name: sub.name,
      kind: 'corp-sub',
      owner: 'client', // Always client-owned (FSA s.2(b)-(d), SPEC §3)
      balance: bal,
      as_of: asOf,
    });
    holdings.push({
      id: `hold-${clientId}-${slug}`,
      client_id: clientId,
      type: 'cash',
      ref: `${corpName} / ${sub.name}`,
      qty: 1,
      value: bal,
      as_of: asOf,
    });
  }

  for (const p of plots || []) {
    if (!p || !p.name) continue;
    const pClass = inferPlotClass(p.name, p.regionLabelList);
    const area = Number(p.area) || 0;
    const value = Number(p.price || p.value) || 0;
    const plotIdStr = String(p.id ?? p.name);
    normalizedPlots.push({
      id: `plot-${clientId}-${String(p.name).toLowerCase()}`,
      client_id: clientId,
      plot_id: plotIdStr,
      name: p.name,
      borough: p.borough || (Array.isArray(p.regionLabelList) && p.regionLabelList[0]?.label) || 'Unknown',
      class: pClass,
      area,
      value,
      lien: Boolean(p.lien),
      lien_max: Number(p.lien_max) || 0,
      tenant_id: p.tenant?.uuid || p.renter || null,
      managed: false,
    });
    holdings.push({
      id: `hold-${clientId}-plot-${String(p.name).toLowerCase()}`,
      client_id: clientId,
      type: 'plot',
      ref: p.name,
      qty: 1,
      value,
      as_of: asOf,
    });
  }

  for (let i = 0; i < (transactions || []).length; i++) {
    const tx = transactions[i];
    if (!tx) continue;
    const rawAmount = Number(tx.amount) || 0;
    const txType = String(tx.type || tx.action || 'transaction').toLowerCase();
    const signedAmount = /withdraw|fee|tax|out/.test(txType) ? -Math.abs(rawAmount) : rawAmount;
    ledgerEntries.push({
      id: `led-${clientId}-${tx.id ?? `${asOf}-${i + 1}`}`,
      client_id: clientId,
      date: toIsoDate(tx.timestamp || tx.date || asOf),
      category: txType,
      description: tx.description || `${tx.accountName || 'Account'} ${txType}`.trim(),
      amount: signedAmount,
      source: 'cityrp-sync',
    });
  }

  return {
    meta: {
      schema: 'swm-spec-v9',
      source: 'cityrp-sync-readonly',
      as_of: asOf,
      generated_at: new Date().toISOString(),
      client_id: clientId,
      mc_username: mcUsername || null,
      read_only_verified: true,
    },
    accounts,
    holdings,
    plots: normalizedPlots,
    ledger_entries: ledgerEntries,
  };
}

module.exports = {
  toIsoDate,
  inferPlotClass,
  buildSnapshotExport,
};
