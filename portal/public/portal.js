/* Safran Wealth Management: client portal (read-only).
   Talks only to the same-origin Worker API in portal/API_CONTRACT.md.
   No feature here can move money. */
(() => {
const $ = s => document.querySelector(s);
const h = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const $$ = n => "$" + Math.round(num(n)).toLocaleString("en-US");
const $$2 = n => "$" + num(n).toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const pd = s => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
const fmtD = s => { const d = pd(s); return d ? d.toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric"}) : "-"; };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => ymd(new Date());
const toast = m => { const t = $("#toast"); t.textContent = m; t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = "none", 3000); };
const D = {};

/* tax law (Taxation Act; FSA); same as the owner console */
const TAX = {
  balance(b){ b = num(b); if (b < 6000) return 0; if (b <= 50000) return .01; if (b <= 150000) return .015; if (b < 300000) return .02; if (b < 500000) return .025; if (b <= 1e6) return .03; return .04; },
  relief(b){ b = num(b); if (b <= 60000) return 0; if (b <= 150000) return .005; if (b < 300000) return .01; if (b < 500000) return .015; if (b <= 1e6) return .02; return .025; },
  propDaily(n){ const t = [0,0,15,20,40,50,60,80,90,110,150,160,180,200,230,260,290,310,340,370,400]; n = Math.max(0, Math.floor(num(n))); return n > 20 ? 600 : t[n]; },
  LVT: {B:[.30,3.60], R:[.40,1.50], I:[.30,1.10], F:[.15,.60]},
  lvt(a, d, c){ const r = TAX.LVT[c]; return r ? Math.min(6000, num(a) * (r[0] + r[1] / (1 + (num(d)/170)**2))) : 0; },
};

async function api(path){
  const r = await fetch(path, {credentials: "same-origin", headers: {Accept: "application/json"}});
  if (r.status === 401) { const e = new Error("login"); e.login = true; throw e; }
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

function loginView(){
  $("#nav").hidden = true; $("#who").innerHTML = "";
  $("#view").innerHTML = `<section class="login panel"><h2>Welcome</h2>
  <p>Log in with your CityRP account to see your accounts, income, property and documents.</p>
  <p class="small mute">We only ever ask CityRP for read-only access. We can see your balances; we can never move your money.</p>
  <p><a href="/api/oauth/start?mode=login"><button class="pri">Log in with CityRP</button></a></p>
  <p class="small mute">New client? <a href="/api/oauth/start">Apply with CityRP</a>.</p></section>`;
}

async function load(){
  try {
    const [me, acc, hol, pl, led, inv, docs] = await Promise.all([api("/api/me"), api("/api/me/accounts"), api("/api/me/holdings"), api("/api/me/plots"), api("/api/me/ledger?months=6"), api("/api/me/invoices"), api("/api/me/documents")]);
    Object.assign(D, {me, accounts: acc.accounts || [], holdings: hol.holdings || [], plots: pl.plots || [], tenants: pl.tenants || [], ledger: led.entries || [], invoices: inv.invoices || [], documents: docs.documents || []});
    const c = D.me.client || {};
    $("#who").innerHTML = `<span class="mute small">${h(c.display_name || c.mc_username)}</span><button id="logout">Log out</button>`;
    $("#nav").hidden = false; render();
  } catch (e) {
    if (e.login) loginView();
    else $("#view").innerHTML = `<div class="empty">We couldn't load your portal right now. Please try again in a minute.</div>`;
  }
}

/* figures */
const total = () => D.accounts.reduce((s, a) => s + num(a.balance), 0) + D.holdings.reduce((s, x) => s + num(x.value), 0) + D.plots.reduce((s, p) => s + num(p.value), 0);
const monthly = t => num(t.rent) * 30 / Math.max(1, num(t.period_days) || 7);
const months = n => { const out = [], d = new Date(); for (let i = n - 1; i >= 0; i--) out.push(ymd(new Date(d.getFullYear(), d.getMonth() - i, 1)).slice(0, 7)); return out; };
const monthSum = ym => { const L = D.ledger.filter(l => (l.date || "").startsWith(ym)); const inc = L.filter(l => l.type === "income").reduce((s, l) => s + num(l.amount), 0), exp = L.filter(l => l.type !== "income").reduce((s, l) => s + num(l.amount), 0); return {inc, exp, net: inc - exp}; };
function taxes(){
  const personal = D.accounts.filter(a => a.kind === "personal").reduce((s, a) => s + num(a.balance), 0);
  const corps = {}; D.accounts.filter(a => a.kind !== "personal").forEach(a => { corps[a.corp_name || "Company"] = (corps[a.corp_name || "Company"] || 0) + num(a.balance); });
  return {personal, corps, pw: personal * TAX.balance(personal), pr: personal * TAX.relief(personal),
    cw: Object.values(corps).reduce((s, b) => s + b * TAX.balance(b), 0), cr: Object.values(corps).reduce((s, b) => s + b * TAX.relief(b), 0),
    prop: TAX.propDaily(D.plots.length) * 30, lvt: D.plots.reduce((s, p) => s + TAX.lvt(p.area, p.distance, p.class), 0), n: D.plots.length};
}
const asOf = () => { const ds = D.accounts.map(a => a.as_of).filter(Boolean).sort(); return ds.length ? fmtD(ds[ds.length - 1]) : fmtD(D.me.as_of); };
const tbl = (cols, rows, empty) => rows.length ? `<div class="scroll"><table class="stack"><thead><tr>${cols.map(c => `<th class="${c.n ? "n" : ""}">${h(c.l)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td data-l="${h(c.l)}" class="${c.n ? "n" : ""}">${c.f(r)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<div class="empty">${empty}</div>`;

const V = {};
V.overview = () => {
  const c = D.me.client || {}, m = monthSum(today().slice(0, 7)), t = taxes();
  const pending = c.status === "pending" ? `<div class="panel" style="border-color:var(--acc)"><b>Your application is being reviewed.</b> <span class="mute">We'll contact you in game or on Discord to go through your profile and our agreement. Nothing is managed until you sign.</span></div>` : "";
  const ms = months(6).map(ym => ({ym, ...monthSum(ym)})); const mx = Math.max(1, ...ms.map(x => Math.max(x.inc, x.exp)));
  return `${pending}<div class="kpis">
  <div class="kpi"><span>Your recorded wealth</span><b>${$$(total())}</b><span>as of ${asOf()}</span></div>
  <div class="kpi"><span>Income this month</span><b>${$$(m.inc)}</b><span>net ${$$(m.net)}</span></div>
  <div class="kpi"><span>Rent from tenants (monthly)</span><b>${$$(D.tenants.filter(x => x.status !== "Ended").reduce((s, x) => s + monthly(x), 0))}</b><span>paid to you directly</span></div>
  <div class="kpi"><span>Estimated tax this month</span><b>${$$((t.pw + t.cw) * 30 / 7 + t.prop)}</b><span>under current law</span></div></div>
  <section class="panel"><div class="row" style="justify-content:space-between"><h2>Last six months</h2><button id="stmt">Download statement (PDF)</button></div>
  ${ms.map(x => `<div class="bar"><span>${h(x.ym)}</span><span><i style="width:${(x.inc / mx * 100).toFixed(1)}%"></i><i class="x" style="width:${(x.exp / mx * 100).toFixed(1)}%"></i></span><span class="small">${$$(x.inc)} in · ${$$(x.exp)} out</span></div>`).join("")}
  <p class="small mute">Blue: income · coral: expenses</p></section>
  <section class="panel"><h3>Your profile</h3><p>Risk profile: <b>${h(c.risk_profile || "not set yet")}</b>${c.goals ? `<br>Goals: ${h(c.goals)}` : ""}<br>Read-only access: ${c.oauth_read_access ? '<span class="tag good">granted</span>' : '<span class="tag warn">not granted</span>'}</p>
  <p class="small mute">You can remove our read-only access at any time from your CityRP account settings.</p></section>`;
};
V.accounts = () => `<section class="panel"><h2>Your accounts</h2><p class="small mute">These accounts are owned by you. Balances as last read from CityRP or recorded by us.</p>
  ${tbl([{l:"Company", f: a => h(a.corp_name)}, {l:"Account", f: a => h(a.account_name)}, {l:"Kind", f: a => h(a.kind)}, {l:"Balance", n:1, f: a => $$2(a.balance)}, {l:"As of", f: a => fmtD(a.as_of)}], D.accounts, "No accounts recorded yet.")}
  ${D.holdings.length ? "<h3 style='margin-top:18px'>Other holdings</h3>" + tbl([{l:"What", f: x => h(x.ref || x.type)}, {l:"Qty", n:1, f: x => h(x.qty)}, {l:"Value", n:1, f: x => $$2(x.value)}, {l:"As of", f: x => fmtD(x.as_of)}], D.holdings, "") : ""}</section>`;
V.income = () => { const L = D.ledger.slice().sort((a, b) => (b.date || "").localeCompare(a.date || "")); return `<section class="panel"><h2>Income and expenses</h2>
  ${tbl([{l:"Date", f: l => fmtD(l.date)}, {l:"Category", f: l => h(l.category)}, {l:"Description", f: l => h(l.description)}, {l:"In", n:1, f: l => l.type === "income" ? $$2(l.amount) : ""}, {l:"Out", n:1, f: l => l.type !== "income" ? $$2(l.amount) : ""}], L, "No entries for the last six months.")}</section>`; };
V.property = () => `<section class="panel"><h2>Your plots</h2><p class="small mute">Your plots stay in your name.</p>
  ${tbl([{l:"Plot", f: p => `${h(p.name || p.plot_id)}<div class="small mute">${h(p.borough || "")}</div>`}, {l:"Class", f: p => h(p.class)}, {l:"Area", n:1, f: p => h(p.area)}, {l:"Value", n:1, f: p => $$(p.value)}, {l:"", f: p => `${p.managed ? '<span class="tag good">managed by us</span> ' : ""}${p.lien ? '<span class="tag warn">registered lien</span>' : ""}`}], D.plots, "No plots recorded.")}</section>
  <section class="panel"><h2>Your tenants</h2>${tbl([{l:"Tenant", f: t => h(t.mc_username)}, {l:"Plot", f: t => h((D.plots.find(p => p.id === t.plot_id) || {}).name || "")}, {l:"Rent", n:1, f: t => `${$$(t.rent)} / ${h(t.period_days || 7)}d`}, {l:"Paid through", f: t => fmtD(t.paid_through)}, {l:"Status", f: t => `<span class="tag ${t.status === "Late" ? "bad" : t.status === "Current" ? "good" : ""}">${h(t.status || "Current")}</span>`}], D.tenants, "No tenants.")}</section>`;
V.taxes = () => { const t = taxes(); return `<section class="panel"><h2>Tax estimate</h2><div class="scroll"><table><thead><tr><th>Tax</th><th>Basis</th><th class="n">Current law</th><th class="n">If pending bills pass</th></tr></thead><tbody>
  <tr><td>Personal balance tax (weekly)</td><td>${$$(t.personal)} at ${(TAX.balance(t.personal) * 100).toFixed(1)}%</td><td class="n">${$$2(t.pw)}</td><td class="n">${$$2(t.pr)}</td></tr>
  ${Object.entries(t.corps).map(([k, b]) => `<tr><td>Business balance tax (weekly)</td><td>${h(k)}: ${$$(b)}</td><td class="n">${$$2(b * TAX.balance(b))}</td><td class="n">${$$2(b * TAX.relief(b))}</td></tr>`).join("")}
  <tr><td>Property tax (30 days)</td><td>${t.n} plots</td><td class="n">${$$2(t.prop)}</td><td class="n">LVT ${$$2(t.lvt)} / month</td></tr></tbody></table></div>
  <p class="small mute">Estimates for planning under the Taxation Act. "Pending bills" are the Balance Tax Relief and Land Value Tax Amendment Acts, still in debate. Also: 2% on chest-shop sales and 0.75% on each sub-account transaction.</p></section>`; };
V.invoices = () => `<section class="panel"><h2>Invoices</h2><p class="small mute">You pay our fees yourself; we never take payment from your accounts.</p>
  ${tbl([{l:"Period", f: i => h(i.period)}, {l:"Description", f: i => h(i.description || "Wealth-management services")}, {l:"Amount", n:1, f: i => $$2(i.amount)}, {l:"Issued", f: i => fmtD(i.issued)}, {l:"Status", f: i => `<span class="tag ${i.status === "paid" ? "good" : "warn"}">${h(i.status || "unpaid")}</span>`}], D.invoices, "No invoices.")}</section>`;
V.documents = () => `<section class="panel"><h2>Your documents</h2><p class="small mute">Agreements, notices and reports we've prepared for you. Download any of them as a PDF.</p>
  ${tbl([{l:"Document", f: d => h(d.title)}, {l:"Date", f: d => fmtD(d.created)}, {l:"", f: d => SWM_TEMPLATES.T[d.template] ? `<button data-doc="${h(d.id)}">PDF</button>` : ""}], D.documents.slice().sort((a, b) => (b.created || "").localeCompare(a.created || "")), "No documents yet.")}</section>`;

function render(){
  const v = (location.hash || "#overview").slice(1); const fn = V[v] || V.overview;
  document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + (V[v] ? v : "overview")));
  $("#view").innerHTML = fn();
}
window.addEventListener("hashchange", () => { if (D.me) { window.scrollTo(0, 0); render(); } });

/* PDFs (made in the browser from your data) */
const pt = s => String(s ?? "").replace(/[—–]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x09\x0A\x0D\x20-\xFF]/g, "");
const firmName = () => (D.me.firm && D.me.firm.name) || "Safran Wealth Management Ltd";
function newPdf(title, sub){
  const {jsPDF} = window.jspdf; const doc = new jsPDF({unit: "pt", format: "letter"}); const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(13, 16, 20); doc.rect(0, 0, W, 64, "F"); doc.setDrawColor(143, 176, 212); doc.setLineWidth(1.5); doc.line(0, 64, W, 64);
  doc.setTextColor(236, 231, 222); doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.text(pt(firmName()), 54, 30);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(152, 161, 172); doc.text("Client copy", 54, 46);
  doc.setTextColor(17, 26, 46); doc.setFont("times", "bold"); doc.setFontSize(21); doc.text(pt(title), 54, 102);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(90, 100, 120); if (sub) doc.text(pt(sub), 54, 118);
  doc.__y = 142; return doc;
}
function para(doc, head, text){
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(); const lines = doc.splitTextToSize(pt(text), W - 108);
  if (doc.__y + 60 > H - 60) { doc.addPage(); doc.__y = 60; }
  if (head) { doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(13, 16, 20); doc.text(pt(head), 54, doc.__y); doc.__y += 15; }
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(17, 26, 46);
  for (const ln of lines) { if (doc.__y > H - 60) { doc.addPage(); doc.__y = 60; } doc.text(ln, 54, doc.__y); doc.__y += 13.5; }
  doc.__y += 8;
}
function at(doc, head, body){ doc.autoTable({startY: doc.__y, head: [head.map(pt)], body: body.map(r => r.map(pt)), margin: {left: 54, right: 54}, styles: {fontSize: 9}, headStyles: {fillColor: [27,33,42], textColor: [236,231,222]}}); doc.__y = doc.lastAutoTable.finalY + 18; }
function save(doc, name){
  const n = doc.getNumberOfPages(), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120); doc.text(pt(firmName()), 54, H - 30); doc.text(`Page ${i} of ${n}`, W - 54, H - 30, {align: "right"}); }
  doc.save(name); toast("Downloaded " + name);
}
function statement(){
  const c = D.me.client || {}; const doc = newPdf("Client Statement", `${c.display_name || c.mc_username} · ${fmtD(today())}`);
  para(doc, null, "This statement shows what we have on record for you. Your money stays in accounts you own; we never hold or move it.");
  if (D.accounts.length) { para(doc, "Accounts (owned by you)", ""); at(doc, ["Company", "Account", "Balance", "As of"], D.accounts.map(a => [a.corp_name || "", a.account_name || "", $$2(a.balance), fmtD(a.as_of)])); }
  if (D.plots.length) { para(doc, "Plots", ""); at(doc, ["Plot", "Class", "Value"], D.plots.map(p => [p.name || p.plot_id || "", p.class || "", $$2(p.value)])); }
  para(doc, "Income and expenses", ""); at(doc, ["Month", "Income", "Expenses", "Net"], months(3).map(ym => { const x = monthSum(ym); return [ym, $$2(x.inc), $$2(x.exp), $$2(x.net)]; }));
  para(doc, "Total recorded", $$2(total()));
  para(doc, null, "Investments can lose value. Questions or complaints: we reply within 7 days and give a final answer within 30.");
  save(doc, `Statement ${today()}.pdf`);
}
function documentPdf(id){
  const d = D.documents.find(x => x.id === id); if (!d) return; const t = SWM_TEMPLATES.T[d.template]; if (!t) return;
  const c = D.me.client || {}, f = D.me.firm || {}; const fields = typeof d.fields === "string" ? (() => { try { return JSON.parse(d.fields); } catch (e) { return {}; } })() : (d.fields || {});
  const v = {...fields, firm: firmName(), owner: f.owner || "the Managing Director", discord: f.contact || "", client: c.display_name ? `${c.display_name} (${c.mc_username})` : (c.mc_username || "the Client"), client_discord: "________"};
  for (const k of Object.keys(v)) if (/^(start|date|signed|effective|notice_date|vacate_by|received)$/.test(k) && v[k]) v[k] = fmtD(v[k]);
  const fill = s => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? "") === "" ? "________" : String(v[k]));
  const doc = newPdf(t.name, `Document ${String(d.id).toUpperCase()} · ${fmtD(d.created)}`);
  t.body.forEach(([hd, tx]) => para(doc, fill(hd), fill(tx)));
  const common = t.common ? SWM_TEMPLATES.COMMON : SWM_TEMPLATES.COMMON.filter(([hd]) => (t.extra || []).includes(hd));
  if (common.length) { para(doc, "General terms", ""); common.forEach(([hd, tx]) => para(doc, hd, fill(tx))); }
  if (t.sign) (t.sign_as || [`For ${firmName()}: {owner}`, "Client: {client}"]).forEach(s => para(doc, null, `${fill(s)}\nSignature: ______________________________    Date: ______________`));
  save(doc, `${t.name.replace(/[^A-Za-z0-9 ]/g, "")} ${d.created || ""}.pdf`);
}
document.addEventListener("click", async e => {
  if (e.target.id === "stmt") statement();
  const b = e.target.closest("[data-doc]"); if (b) documentPdf(b.dataset.doc);
  if (e.target.id === "logout") { try { await fetch("/api/logout", {method: "POST", credentials: "same-origin"}); } catch (err) {} Object.keys(D).forEach(k => delete D[k]); loginView(); }
});
load();
})();
