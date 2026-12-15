/**
 * Safran Wealth Management — Read-Only Invoice Payment Matcher & Durable Object (SPEC §11.2)
 *
 * Listens ONLY to `CorpDepositEvent` and `CorpAccountDepositEvent` on SafranWM's own corp
 * over `wss://api.cityrp.org/citycorp` (using owner's `crp_...` Basic Auth header).
 * Listening only — never sends, withdraws, or moves money.
 */

export function matchDepositToInvoice(eventEnvelope, safranCorpName, openInvoices) {
  if (!eventEnvelope || eventEnvelope.type !== 'EVENT_TRIGGERED') return null;
  if (
    eventEnvelope.name !== 'CorpDepositEvent' &&
    eventEnvelope.name !== 'CorpAccountDepositEvent'
  ) {
    return null;
  }

  const ev = eventEnvelope.event || {};
  if (ev.cancelled) return null;

  const corpName = String(ev.corporation?.name || '').toLowerCase();
  if (!safranCorpName || corpName !== String(safranCorpName).toLowerCase()) {
    return null;
  }

  const depositerUuid = String(ev.depositer?.uuid || '').toLowerCase();
  const amount = Number(ev.amount);
  if (!depositerUuid || !Number.isFinite(amount) || amount <= 0) return null;

  const match = (openInvoices || []).find(
    (inv) =>
      inv.status === 'unpaid' &&
      String(inv.client_mc_uuid || '').toLowerCase() === depositerUuid &&
      Math.abs(Number(inv.amount) - amount) < 0.01
  );

  return match ? { invoiceId: match.id, amount, depositerUuid } : null;
}

export class InvoiceWatcherDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.connected = false;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/status') {
      return Response.json({
        connected: this.connected,
        corp: this.env.SAFRAN_CORP_NAME || 'SafranWM',
        mode: 'read-only-listener',
      });
    }
    return Response.json({ ok: true, mode: 'read-only-listener' });
  }
}
