{
/* ===================== Safran Wealth Management Console =====================
   HARD RULE: this app never moves money. No CityRP write calls, no transfers.
   Data lives in the artifact database (owner-only rules). Schema: docs/SPEC.md §9. */
const COLS = ["clients","accounts","holdings","plots","tenants","ledger","docs","invoices","complaints","incidents"];
const S = Object.fromEntries(COLS.map(c => [c, []]));
S.settings = {};
let db = null, dl = null, live = false;
const FIRM_ID = "_firm";

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const h = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const $$ = n => "$" + Math.round(num(n)).toLocaleString("en-US");
const $$2 = n => "$" + num(n).toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return ymd(d); };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const pd = s => { if (!s) return null; const [y,m,d] = s.split("-").map(Number); return new Date(y, m-1, d); };
const addDays = (s, n) => { const d = pd(s) || new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const daysBetween = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const fmtD = s => { const d = pd(s); return d ? d.toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric"}) : "—"; };
const toast = m => { const t = $("#toast"); t.textContent = m; t.style.display = "block"; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = "none", 3200); };
const cname = id => { if (id === FIRM_ID) return "Firm (own books)"; const c = S.clients.find(x => x.id === id); return c ? (c.display_name || c.mc_username) : "—"; };
const by = (c, f) => S[c].filter(f);
const firm = () => S.settings.firm || "Safran Wealth Management Ltd";

/* ---------- storage ---------- */
function localLoad(){ try { const j = JSON.parse(localStorage.getItem("swm_local") || "null"); if (j) { COLS.forEach(c => S[c] = j[c] || []); S.settings = j.settings || {}; } } catch(e){} }
function localSave(){ try { localStorage.setItem("swm_local", JSON.stringify(Object.fromEntries([...COLS.map(c => [c, S[c]]), ["settings", S.settings]]))); } catch(e){} }
async function save(col, obj){
  obj = {...obj}; if (!obj.id) obj.id = uid(); obj.updated = new Date().toISOString();
  if (db) { try { await db.collection("swm_" + col).doc(obj.id).set(obj); } catch(e){ toast(e.code === "quota_exceeded" ? "Storage is full; delete old documents." : "Couldn't save: " + (e.message || e.code)); throw e; } }
  else { const i = S[col].findIndex(x => x.id === obj.id); i >= 0 ? S[col][i] = obj : S[col].push(obj); localSave(); render(); }
  return obj;
}
async function del(col, id){
  if (db) await db.collection("swm_" + col).doc(id).delete();
  else { S[col] = S[col].filter(x => x.id !== id); localSave(); render(); }
}
async function saveSettings(o){
  S.settings = {...S.settings, ...o};
  if (db) await db.doc("swm_settings/firm").set(S.settings); else { localSave(); render(); }
}

/* ---------- tax law (Taxation Act; FSA; pending bills) ---------- */
const TAX = {
  balance(b){ b = num(b); if (b < 6000) return 0; if (b <= 50000) return .01; if (b <= 150000) return .015; if (b < 300000) return .02; if (b < 500000) return .025; if (b <= 1e6) return .03; return .04; },
  relief(b){ b = num(b); if (b <= 60000) return 0; if (b <= 150000) return .005; if (b < 300000) return .01; if (b < 500000) return .015; if (b <= 1e6) return .02; return .025; },
  propDaily(n){ const t = [0,0,15,20,40,50,60,80,90,110,150,160,180,200,230,260,290,310,340,370,400]; n = Math.max(0, Math.floor(num(n))); return n > 20 ? 600 : t[n]; },
  LVT: {B:[.30,3.60], R:[.40,1.50], I:[.30,1.10], F:[.15,.60]},
  lvt(area, dist, cls){ const r = TAX.LVT[cls]; if (!r) return 0; const v = num(area) * (r[0] + r[1] / (1 + (num(dist)/170)**2)); return Math.min(6000, v); },
  sales: .02, subTxn: .0075, withdraw: .0025, fiNet: .10,
};

/* ---------- derived figures ---------- */
function clientAUM(id){
  return by("accounts", a => a.client_id === id).reduce((s, a) => s + num(a.balance), 0)
       + by("holdings", x => x.client_id === id && x.type !== "cash" && x.type !== "plot").reduce((s, x) => s + num(x.value), 0)
       + by("plots", p => p.client_id === id && p.held_by !== "safran").reduce((s, p) => s + num(p.value), 0);
}
const monthly = t => num(t.rent) * 30 / Math.max(1, num(t.period_days) || 7);
const activeTen = t => t.status !== "Ended";
function ledgerMonth(id, ym){ const L = by("ledger", l => l.client_id === id && (l.date || "").startsWith(ym)); const inc = L.filter(l => l.type === "income").reduce((s, l) => s + num(l.amount), 0); const exp = L.filter(l => l.type !== "income").reduce((s, l) => s + num(l.amount), 0); return {inc, exp, net: inc - exp}; }
const ymNow = () => today().slice(0, 7);
function lastMonths(n){ const out = []; const d = new Date(); d.setDate(1); for (let i = n-1; i >= 0; i--){ const x = new Date(d.getFullYear(), d.getMonth()-i, 1); out.push(ymd(x).slice(0,7)); } return out; }
function clientTax(id){
  const acc = by("accounts", a => a.client_id === id);
  const personal = acc.filter(a => a.kind === "personal").reduce((s, a) => s + num(a.balance), 0);
  const corps = {}; acc.filter(a => a.kind !== "personal").forEach(a => { const k = a.corp_name || "Corp"; corps[k] = (corps[k] || 0) + num(a.balance); });
  const plots = by("plots", p => p.client_id === id && p.held_by !== "safran");
  const pw = personal * TAX.balance(personal), pr = personal * TAX.relief(personal);
  const cw = Object.values(corps).reduce((s, b) => s + b * TAX.balance(b), 0), cr = Object.values(corps).reduce((s, b) => s + b * TAX.relief(b), 0);
  const prop = TAX.propDaily(plots.length) * 30;
  const lvt = plots.reduce((s, p) => s + TAX.lvt(p.area, p.distance, p.class), 0);
  return {personal, corps, pw, pr, cw, cr, prop, lvt, plotsN: plots.length};
}

/* ---------- deadlines ---------- */
function deadlines(){
  const out = []; const t = today(); const d = new Date();
  const next7 = ymd(new Date(d.getFullYear(), d.getMonth() + (d.getDate() > 7 ? 1 : 0), 7));
  const repMonth = new Date(pd(next7).getFullYear(), pd(next7).getMonth()-1, 1).toLocaleDateString("en-US", {month: "long"});
  out.push({date: next7, what: `MEA monthly company report for ${repMonth} (Business Act s.20)`, kind: "law"});
  out.push({date: next7, what: `Nonbank monthly report for ${repMonth} (FSA s.11(f))`, kind: "law"});
  const qEnd = new Date(d.getFullYear(), Math.floor(d.getMonth()/3)*3 + 3, 0);
  out.push({date: ymd(qEnd), what: "Quarter ends: work out 10% tax on net income (FSA s.11(k))", kind: "law"});
  if (S.settings.exec_elected) out.push({date: addDays(S.settings.exec_elected, 91), what: "Re-elect highest executive (Business Act s.14(a))", kind: "law"});
  S.tenants.filter(activeTen).forEach(x => { if (x.end) { const n = daysBetween(t, x.end); if (n <= 30) out.push({date: x.end, what: `Lease ends: ${x.mc_username} on ${plotName(x.plot_id)} (${cname(x.client_id)})`, kind: "lease"}); } });
  S.complaints.filter(c => c.status !== "Closed").forEach(c => {
    if (!c.update_sent) out.push({date: addDays(c.received, 7), what: `Complaint update due: ${cname(c.client_id)}`, kind: "complaint"});
    out.push({date: addDays(c.received, 30), what: `Complaint final response due: ${cname(c.client_id)}`, kind: "complaint"});
  });
  S.incidents.filter(i => !(i.reported_boa && i.reported_mea)).forEach(i => out.push({date: (i.detected || t).slice(0, 10), what: `Data incident: report to BoA and MEA within 24h of ${(i.detected || "").replace("T", " ")}`, kind: "urgent"}));
  S.invoices.filter(i => i.status !== "paid" && i.issued && daysBetween(i.issued, t) > 7).forEach(i => out.push({date: addDays(i.issued, 7), what: `Unpaid invoice ${$$(i.amount)}: ${cname(i.client_id)}`, kind: "money"}));
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
const plotName = id => { const p = S.plots.find(x => x.id === id); return p ? (p.name || p.plot_id || "plot") : "plot"; };

/* ---------- forms ---------- */
const F = {
  clients: [["mc_username","Minecraft username","text"],["display_name","Name to show","text"],["discord","Discord","text"],["status","Status","select",["Prospect","Active","Former"]],["risk_profile","Risk profile","select",["Conservative","Balanced","Growth"]],["fee_plan","Fee plan","text"],["oauth_read_access","Read-only account access granted","check"],["agreement_signed","Client agreement signed","date"],["goals","Goals","textarea"],["notes","Notes","textarea"]],
  accounts: [["client_id","Client","client"],["corp_name","Corp (owned by the client)","text"],["account_name","Account / sub-account","text"],["kind","Kind","select",["corp-sub","corp-main","personal"]],["balance","Balance ($)","number"],["as_of","As of","date"]],
  holdings: [["client_id","Client","client"],["type","Type","select",["shares","other"]],["ref","What (ticker, item)","text"],["qty","Quantity","number"],["value","Value ($)","number"],["as_of","As of","date"]],
  plots: [["client_id","Client","client"],["plot_id","Plot ID","text"],["name","Name","text"],["borough","Borough","text"],["class","Class","select",["B","R","I","F","Other"]],["area","Area (blocks²)","number"],["distance","Distance to spawn (blocks)","number"],["value","Value ($)","number"],["held_by","Title held by","select",["client","safran"]],["managed","Managed by us","check"],["lien","Registered lien","check"],["lien_max","Lien maximum ($)","number"],["upkeep_late","Upkeep overdue","check"],["notes","Notes","textarea"]],
  tenants: [["client_id","Landlord (client)","client"],["plot_id","Plot","plot"],["mc_username","Tenant username","text"],["discord","Tenant Discord","text"],["rent","Rent per period ($)","number"],["period_days","Period (days)","number"],["start","Start","date"],["end","End (blank if rolling)","date"],["paid_through","Rent paid through","date"],["status","Status","select",["Current","Late","Notice given","Ended"]],["rules_posted","House rules posted on plot","check"],["notes","Notes","textarea"]],
  ledger: [["client_id","Client","client+firm"],["date","Date","date"],["type","Type","select",["income","expense"]],["category","Category","select",["Rent","Dividend","Wages","Business income","Fees received","Other income","Tax","Upkeep","Fees paid","Other expense"]],["description","Description","text"],["amount","Amount ($)","number"]],
  invoices: [["client_id","Client","client"],["period","Period","text"],["description","Description","text"],["amount","Amount ($)","number"],["issued","Issued","date"],["status","Status","select",["unpaid","paid"]],["paid_on","Paid on","date"]],
  complaints: [["client_id","Client","client"],["received","Received","date"],["summary","Complaint","textarea"],["status","Status","select",["Open","Updated","Closed"]],["update_sent","Update / decision sent","date"],["final_sent","Final response sent","date"]],
  incidents: [["detected","Detected (date and time)","datetime-local"],["description","What happened","textarea"],["clients","Clients affected","text"],["reported_boa","Reported to Bank of Azalea","check"],["reported_mea","Reported to MEA","check"],["clients_told","Clients told","check"]],
};
function fieldHTML([k, label, type, opt], v, ctx){
  const id = "f_" + k, val = v ?? "";
  if (type === "check") return `<label class="chk"><input type="checkbox" id="${id}" ${v ? "checked" : ""}> ${h(label)}</label>`;
  let inner;
  if (type === "textarea") inner = `<textarea id="${id}">${h(val)}</textarea>`;
  else if (type === "select") inner = `<select id="${id}">${opt.map(o => `<option ${o === val ? "selected" : ""}>${h(o)}</option>`).join("")}</select>`;
  else if (type === "client" || type === "client+firm") inner = `<select id="${id}">${type === "client+firm" ? `<option value="${FIRM_ID}" ${val === FIRM_ID ? "selected" : ""}>Firm (own books)</option>` : ""}${S.clients.map(c => `<option value="${h(c.id)}" ${c.id === (val || ctx?.client_id) ? "selected" : ""}>${h(c.display_name || c.mc_username)}</option>`).join("")}</select>`;
  else if (type === "plot") inner = `<select id="${id}">${S.plots.filter(p => !ctx?.client_id || p.client_id === ctx.client_id).map(p => `<option value="${h(p.id)}" ${p.id === val ? "selected" : ""}>${h((p.name || p.plot_id) + " · " + cname(p.client_id))}</option>`).join("")}</select>`;
  else inner = `<input id="${id}" type="${type}" ${type === "number" ? 'step="any" inputmode="decimal"' : ""} value="${h(val)}">`;
  return `<label class="${type === "textarea" ? "wide" : ""}">${h(label)}${inner}</label>`;
}
function readForm(spec){ const o = {}; spec.forEach(([k, , type]) => { const el = $("#f_" + k); if (!el) return; o[k] = type === "check" ? el.checked : type === "number" ? (el.value === "" ? "" : num(el.value)) : el.value; }); return o; }
const TITLES = {clients:"client",accounts:"account",holdings:"holding",plots:"plot",tenants:"tenant",ledger:"ledger entry",invoices:"invoice",complaints:"complaint",incidents:"data incident"};
function edit(col, id, ctx = {}){
  const cur = id ? S[col].find(x => x.id === id) : null;
  if (col !== "clients" && col !== "incidents" && !S.clients.length && col !== "ledger") { toast("Add a client first."); return; }
  if (col === "tenants" && !S.plots.length) { toast("Add a plot first."); return; }
  const base = cur || {...ctx, date: today(), as_of: today(), issued: today(), received: today(), start: today(), status: undefined};
  const spec = F[col];
  let note = "";
  if (col === "accounts") note = `<p class="small mute">Accounts here are always owned by the client. This console records balances only; it cannot move money.</p>`;
  if (col === "plots") note = `<p class="small mute">Plots stay in the client's name. Choose "safran" only after a signed Plot Transfer Agreement, and check the plot limit (Settings).</p>`;
  $("#dlgbox").innerHTML = `<h2>${cur ? "Edit" : "New"} ${TITLES[col]}</h2>${note}<form id="ef" class="form">${spec.map(f => fieldHTML(f, base[f[0]], ctx)).join("")}</form>
    <div class="row" style="margin-top:16px;justify-content:space-between"><div>${cur ? `<button id="ed_del">Delete</button>` : ""}</div><div class="row"><button id="ed_x">Cancel</button><button class="pri" id="ed_ok">Save</button></div></div>`;
  openDlg();
  $("#ed_x").onclick = closeDlg;
  $("#ef").onsubmit = e => { e.preventDefault(); $("#ed_ok").click(); };
  $("#ed_ok").onclick = async () => {
    const o = {...(cur || {}), ...readForm(spec)};
    if (col === "plots" && o.held_by === "safran") { const cap = [0,3,6,9][num(S.settings.tier) || 1]; const n = S.plots.filter(p => p.held_by === "safran" && p.id !== o.id).length + 1; if (n > cap) { if (!confirmBox(`That would make ${n} plots titled to the firm. A Tier ${S.settings.tier || 1} company may own ${cap} (IPRA s.4(b)). Save anyway?`)) return; } }
    try { await save(col, o); closeDlg(); toast("Saved"); } catch(e){}
  };
  if (cur) $("#ed_del").onclick = async () => { if (!$("#ed_del").dataset.sure) { $("#ed_del").dataset.sure = 1; $("#ed_del").textContent = "Click again to delete"; return; } await del(col, cur.id); closeDlg(); toast("Deleted"); };
}
function confirmBox(m){ return window.__sure === m ? (window.__sure = null, true) : (window.__sure = m, toast(m + " Click Save again to confirm."), false); }
function openDlg(){ $("#dlg").classList.add("open"); setTimeout(() => $("#dlgbox input,#dlgbox select,#dlgbox textarea")?.focus(), 30); }
function closeDlg(){ $("#dlg").classList.remove("open"); }
$("#dlg").addEventListener("click", e => { if (e.target.id === "dlg") closeDlg(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDlg(); });

/* ---------- generic table ---------- */
function table(col, rows, cols, opts = {}){
  if (!rows.length) return `<div class="empty">${opts.empty || "Nothing here yet."}</div>`;
  return `<div class="scroll"><table class="stack"><thead><tr>${cols.map(c => `<th class="${c.n ? "n" : ""}">${h(c.l)}</th>`).join("")}<th></th></tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c.n ? "n" : ""}">${c.f ? c.f(r) : h(r[c.k])}</td>`).join("")}<td><button data-edit="${col}" data-id="${h(r.id)}">Edit</button></td></tr>`).join("")}</tbody></table></div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-edit]"); if (b) { edit(b.dataset.edit, b.dataset.id); return; }
  const n = e.target.closest("[data-new]"); if (n) { edit(n.dataset.new, null, n.dataset.client ? {client_id: n.dataset.client} : {}); return; }
  const g = e.target.closest("[data-pdf]"); if (g) { PDFS[g.dataset.pdf](g.dataset.id); return; }
});

/* ---------- views ---------- */
const V = {};
V.dashboard = () => {
  const aum = S.clients.reduce((s, c) => s + clientAUM(c.id), 0);
  const act = S.clients.filter(c => c.status !== "Former").length;
  const rent = S.tenants.filter(activeTen).reduce((s, t) => s + monthly(t), 0);
  const unpaid = S.invoices.filter(i => i.status !== "paid").reduce((s, i) => s + num(i.amount), 0);
  const dls = deadlines().slice(0, 10);
  const rows = S.clients.map(c => ({c, v: clientAUM(c.id)})).sort((a, b) => b.v - a.v).slice(0, 8); const max = Math.max(1, ...rows.map(r => r.v));
  const reg = S.settings.mea_status === "Approved" ? "" : `<div class="panel" style="border-color:var(--acc)"><b>Registration pending.</b> <span class="mute">Don't take on clients until the MEA approves the company and the nonbank registration (FSA s.16). Update the status in Settings.</span></div>`;
  return `${reg}<div class="kpis">
    <div class="kpi"><span>Assets under management</span><b>${$$(aum)}</b><span>client-owned, as recorded</span></div>
    <div class="kpi"><span>Clients</span><b>${act}</b><span>${S.clients.length - act} former</span></div>
    <div class="kpi"><span>Rent roll (monthly)</span><b>${$$(rent)}</b><span>${S.tenants.filter(activeTen).length} tenants · paid to clients</span></div>
    <div class="kpi ${unpaid ? "hot" : ""}"><span>Unpaid invoices</span><b>${$$(unpaid)}</b><span>${S.invoices.filter(i => i.status !== "paid").length} open</span></div></div>
  <div class="grid2"><section class="panel"><h2>Coming up</h2><ul class="dl">${dls.map(d => `<li><b>${fmtD(d.date)}</b> · ${d.kind === "urgent" ? `<span class="tag bad">urgent</span> ` : ""}${h(d.what)}</li>`).join("") || "<li class='mute'>Nothing due.</li>"}</ul></section>
  <section class="panel"><h2>Assets by client</h2>${rows.length ? rows.map(r => `<div class="bar"><a href="#client-${h(r.c.id)}">${h(r.c.display_name || r.c.mc_username)}</a><i style="width:${(r.v / max * 100).toFixed(1)}%"></i><span>${$$(r.v)}</span></div>`).join("") : `<div class="empty">Add your first client to see this.<br><br><button class="pri" data-new="clients">Add client</button></div>`}</section></div>`;
};
V.clients = () => {
  const q = (V.clients.q || "").toLowerCase();
  const rows = S.clients.filter(c => !q || JSON.stringify(c).toLowerCase().includes(q));
  return `<section class="panel"><div class="row" style="justify-content:space-between"><h2>Clients</h2><div class="row"><input id="cq" placeholder="Search clients" value="${h(V.clients.q || "")}" style="width:220px"><button class="pri" data-new="clients">Add client</button></div></div>
  ${table("clients", rows, [{l:"Client", f: c => `<a href="#client-${h(c.id)}">${h(c.display_name || c.mc_username)}</a><div class="small mute">${h(c.mc_username)}</div>`},{l:"Status", f: c => `<span class="tag ${c.status === "Active" ? "good" : ""}">${h(c.status || "Prospect")}</span>`},{l:"Risk", k:"risk_profile"},{l:"Read access", f: c => c.oauth_read_access ? `<span class="tag good">granted</span>` : `<span class="tag warn">not yet</span>`},{l:"AUM", n:1, f: c => $$(clientAUM(c.id))}], {empty: "No clients yet. Add one to start."})}</section>`;
};
V.client = id => {
  const c = S.clients.find(x => x.id === id); if (!c) return `<div class="empty">Client not found. <a href="#clients">Back to clients</a></div>`;
  const acc = by("accounts", a => a.client_id === id), hol = by("holdings", x => x.client_id === id), pl = by("plots", p => p.client_id === id), ten = by("tenants", t => t.client_id === id), led = by("ledger", l => l.client_id === id).sort((a, b) => (b.date || "").localeCompare(a.date || "")), inv = by("invoices", i => i.client_id === id), dcs = by("docs", d => d.client_id === id);
  const m = lastMonths(6).map(ym => ({ym, ...ledgerMonth(id, ym)})); const mx = Math.max(1, ...m.map(x => Math.max(x.inc, x.exp)));
  const tx = clientTax(id); const mo = ledgerMonth(id, ymNow());
  return `<p><a href="#clients">← All clients</a></p>
  <section class="panel"><div class="row" style="justify-content:space-between;align-items:start"><div><h1 style="font-size:clamp(28px,3vw,40px)">${h(c.display_name || c.mc_username)}</h1><div class="mute">${h(c.mc_username)} · Discord ${h(c.discord || "—")} · ${h(c.risk_profile || "—")} · <span class="tag ${c.status === "Active" ? "good" : ""}">${h(c.status || "Prospect")}</span> ${c.oauth_read_access ? `<span class="tag good">read access granted</span>` : `<span class="tag warn">no read access yet</span>`}</div></div>
  <div class="row"><button data-edit="clients" data-id="${h(id)}">Edit profile</button><button data-pdf="statement" data-id="${h(id)}">Statement PDF</button><button class="pri" data-newdoc="${h(id)}">New document</button></div></div>
  <div class="kpis" style="margin-top:16px;margin-bottom:0"><div class="kpi"><span>Net worth recorded</span><b>${$$(clientAUM(id))}</b></div><div class="kpi"><span>Income this month</span><b>${$$(mo.inc)}</b><span>net ${$$(mo.net)}</span></div><div class="kpi"><span>Rent roll (monthly)</span><b>${$$(ten.filter(activeTen).reduce((s, t) => s + monthly(t), 0))}</b></div><div class="kpi"><span>Est. tax this month</span><b>${$$((tx.pw + tx.cw) * 30 / 7 + tx.prop)}</b><span>current law</span></div></div>
  ${c.goals ? `<p style="margin-top:14px"><b>Goals:</b> ${h(c.goals)}</p>` : ""}</section>
  <div class="links"><a href="#client-${h(id)}" data-jump="c_acc">Accounts</a><a href="#client-${h(id)}" data-jump="c_led">Income</a><a href="#client-${h(id)}" data-jump="c_pl">Plots and tenants</a><a href="#client-${h(id)}" data-jump="c_tax">Taxes</a><a href="#client-${h(id)}" data-jump="c_doc">Documents and invoices</a></div>
  <section class="panel" id="c_acc"><div class="row" style="justify-content:space-between"><h2>Accounts and holdings</h2><div class="row"><button data-new="accounts" data-client="${h(id)}">Add account</button><button data-new="holdings" data-client="${h(id)}">Add holding</button></div></div>
  <p class="small mute">All accounts are owned by the client. Balances are recorded here or imported from the read-only sync.</p>
  ${table("accounts", acc, [{l:"Corp", k:"corp_name"},{l:"Account", k:"account_name"},{l:"Kind", k:"kind"},{l:"Balance", n:1, f: a => $$(a.balance)},{l:"As of", f: a => fmtD(a.as_of)}], {empty: "No accounts recorded."})}
  ${hol.length ? "<h3 style='margin-top:16px'>Other holdings</h3>" + table("holdings", hol, [{l:"Type", k:"type"},{l:"What", k:"ref"},{l:"Qty", n:1, k:"qty"},{l:"Value", n:1, f: x => $$(x.value)},{l:"As of", f: x => fmtD(x.as_of)}]) : ""}</section>
  <section class="panel" id="c_led"><div class="row" style="justify-content:space-between"><h2>Income and expenses</h2><button data-new="ledger" data-client="${h(id)}">Add entry</button></div>
  <div style="margin:10px 0 16px">${m.map(x => `<div class="bar"><span>${h(x.ym)}</span><span><i style="width:${(x.inc / mx * 100).toFixed(1)}%"></i><i class="acc" style="width:${(x.exp / mx * 100).toFixed(1)}%;margin-top:3px"></i></span><span class="small">${$$(x.inc)} in · ${$$(x.exp)} out</span></div>`).join("")}<div class="small mute">Blue: income · coral: expenses</div></div>
  ${table("ledger", led.slice(0, 60), [{l:"Date", f: l => fmtD(l.date)},{l:"Category", k:"category"},{l:"Description", k:"description"},{l:"In", n:1, f: l => l.type === "income" ? $$2(l.amount) : ""},{l:"Out", n:1, f: l => l.type !== "income" ? $$2(l.amount) : ""}], {empty: "No entries yet."})}</section>
  <section class="panel" id="c_pl"><div class="row" style="justify-content:space-between"><h2>Plots and tenants</h2><div class="row"><button data-new="plots" data-client="${h(id)}">Add plot</button><button data-new="tenants" data-client="${h(id)}">Add tenant</button></div></div>
  ${table("plots", pl, [{l:"Plot", f: p => `${h(p.name || p.plot_id)}<div class="small mute">${h(p.plot_id)} · ${h(p.borough || "")}</div>`},{l:"Class", k:"class"},{l:"Area", n:1, k:"area"},{l:"Value", n:1, f: p => $$(p.value)},{l:"Flags", f: p => `${p.managed ? '<span class="tag good">managed</span> ' : ""}${p.lien ? '<span class="tag warn">lien</span> ' : ""}${p.upkeep_late ? '<span class="tag bad">upkeep overdue</span>' : ""}${p.held_by === "safran" ? '<span class="tag">firm title</span>' : ""}`}], {empty: "No plots recorded."})}
  <h3 style="margin-top:16px">Tenants</h3>${table("tenants", ten, [{l:"Tenant", k:"mc_username"},{l:"Plot", f: t => h(plotName(t.plot_id))},{l:"Rent", n:1, f: t => `${$$(t.rent)} / ${h(t.period_days || 7)}d`},{l:"Paid through", f: t => fmtD(t.paid_through)},{l:"Status", f: t => `<span class="tag ${t.status === "Late" ? "bad" : t.status === "Current" ? "good" : ""}">${h(t.status || "Current")}</span>${t.rules_posted ? "" : ' <span class="tag warn">rules not posted</span>'}`}], {empty: "No tenants."})}</section>
  <section class="panel" id="c_tax"><h2>Tax estimate</h2>${taxTable(tx)}</section>
  <section class="panel" id="c_doc"><div class="row" style="justify-content:space-between"><h2>Documents and invoices</h2><button data-new="invoices" data-client="${h(id)}">New invoice</button></div>
  ${dcs.length ? `<ul>${dcs.sort((a, b) => (b.created || "").localeCompare(a.created || "")).map(d => `<li>${h(d.title)} · ${fmtD(d.created)} <button data-pdf="regen" data-id="${h(d.id)}">PDF</button></li>`).join("")}</ul>` : `<p class="mute">No documents yet.</p>`}
  <h3>Invoices</h3>${table("invoices", inv, [{l:"Period", k:"period"},{l:"Amount", n:1, f: i => $$(i.amount)},{l:"Issued", f: i => fmtD(i.issued)},{l:"Status", f: i => `<span class="tag ${i.status === "paid" ? "good" : "warn"}">${h(i.status || "unpaid")}</span> <button data-pdf="invoice" data-id="${h(i.id)}">PDF</button>`}], {empty: "No invoices."})}</section>`;
};
function taxTable(tx){
  const corps = Object.entries(tx.corps);
  return `<div class="scroll"><table><thead><tr><th>Tax</th><th>Basis</th><th class="n">Current law</th><th class="n">If pending bills pass</th></tr></thead><tbody>
  <tr><td>Personal balance tax (weekly)</td><td>${$$(tx.personal)} at ${(TAX.balance(tx.personal) * 100).toFixed(1)}%</td><td class="n">${$$2(tx.pw)}</td><td class="n">${$$2(tx.pr)}</td></tr>
  ${corps.map(([k, b]) => `<tr><td>Business balance tax (weekly)</td><td>${h(k)}: ${$$(b)} at ${(TAX.balance(b) * 100).toFixed(1)}%</td><td class="n">${$$2(b * TAX.balance(b))}</td><td class="n">${$$2(b * TAX.relief(b))}</td></tr>`).join("")}
  <tr><td>Property tax (30 days)</td><td>${tx.plotsN} plots</td><td class="n">${$$2(tx.prop)}</td><td class="n">LVT ${$$2(tx.lvt)} / month</td></tr>
  </tbody></table></div><p class="small mute">Assumes the rate for each balance range applies to the whole balance, as the Taxation Act lists one rate per range. "Pending bills" = Balance Tax Relief and Land Value Tax Amendment Acts, still in debate. LVT needs each plot's area, distance and class. Estimates only.</p>`;
}
V.property = () => {
  const ten = S.tenants.slice().sort((a, b) => (a.end || "9").localeCompare(b.end || "9"));
  const cap = [0,3,6,9][num(S.settings.tier) || 1]; const firmPlots = S.plots.filter(p => p.held_by === "safran").length;
  return `<div class="kpis"><div class="kpi"><span>Plots recorded</span><b>${S.plots.length}</b><span>${S.plots.filter(p => p.managed).length} managed</span></div><div class="kpi"><span>Tenants</span><b>${S.tenants.filter(activeTen).length}</b><span>${S.tenants.filter(t => t.status === "Late").length} late</span></div><div class="kpi ${firmPlots > cap ? "hot" : ""}"><span>Plots titled to the firm</span><b>${firmPlots} / ${cap}</b><span>Tier ${h(S.settings.tier || 1)} limit, IPRA s.4(b)</span></div></div>
  <section class="panel"><div class="row" style="justify-content:space-between"><h2>All plots</h2><button data-new="plots">Add plot</button></div>
  ${table("plots", S.plots, [{l:"Plot", f: p => h(p.name || p.plot_id)},{l:"Owner", f: p => p.held_by === "safran" ? "Firm" : h(cname(p.client_id))},{l:"Class", k:"class"},{l:"Value", n:1, f: p => $$(p.value)},{l:"LVT / month", n:1, f: p => p.area ? $$2(TAX.lvt(p.area, p.distance, p.class)) : "—"},{l:"Flags", f: p => `${p.lien ? '<span class="tag warn">lien</span> ' : ""}${p.upkeep_late ? '<span class="tag bad">upkeep overdue</span>' : ""}`}], {empty: "No plots yet."})}</section>
  <section class="panel"><div class="row" style="justify-content:space-between"><h2>Tenants and leases</h2><button data-new="tenants">Add tenant</button></div>
  ${table("tenants", ten, [{l:"Tenant", k:"mc_username"},{l:"Plot", f: t => h(plotName(t.plot_id))},{l:"Landlord", f: t => h(cname(t.client_id))},{l:"Rent", n:1, f: t => `${$$(t.rent)} / ${h(t.period_days || 7)}d`},{l:"Ends", f: t => t.end ? fmtD(t.end) : "rolling"},{l:"Status", f: t => `<span class="tag ${t.status === "Late" ? "bad" : ""}">${h(t.status || "Current")}</span>`}], {empty: "No tenants yet."})}</section>
  <section class="panel"><h2>30-day notice to vacate calculator</h2><p class="small mute">Rental Regulations Act s.5: refund the remaining paid rent plus one extra rental period.</p>
  <div class="form"><label>Rent per period ($)<input id="nv_rent" type="number" value="1500"></label><label>Period (days)<input id="nv_per" type="number" value="7"></label><label>Rent paid through<input id="nv_paid" type="date" value="${addDays(today(), 4)}"></label><label>Notice date<input id="nv_date" type="date" value="${today()}"></label></div>
  <p id="nv_out" style="font-size:18px;margin-top:14px"></p></section>`;
};
function nvCalc(){ const r = num($("#nv_rent")?.value), p = Math.max(1, num($("#nv_per")?.value)), paid = $("#nv_paid")?.value, d = $("#nv_date")?.value; if (!$("#nv_out")) return; const rem = Math.max(0, daysBetween(d, paid)); const refund = r * rem / p + r; $("#nv_out").innerHTML = `Tenant must leave by <b>${fmtD(addDays(d, 30))}</b>. Refund due: <b>${$$2(refund)}</b> <span class="mute small">(${rem} paid days left = ${$$2(r * rem / p)}, plus one period ${$$2(r)})</span>`; }
V.taxes = () => `<section class="panel"><h2>Tax calculator</h2><p class="small mute">Taxation Act s.4–8, FSA s.11. "If pending bills pass" uses the Balance Tax Relief and Land Value Tax Amendment Acts now in debate.</p>
  <div class="form">
  <label>Personal balance ($)<input id="tx_p" type="number" value="40000"></label><label>Business balance ($)<input id="tx_b" type="number" value="120000"></label><label>Plots owned<input id="tx_n" type="number" value="3"></label><label>Chest-shop sales / month ($)<input id="tx_s" type="number" value="20000"></label><label>Sub-account transactions / month ($)<input id="tx_t" type="number" value="50000"></label><label>Withdrawals from checking or savings / month ($)<input id="tx_w" type="number" value="10000"></label>
  <label>Plot area for LVT (blocks²)<input id="tx_a" type="number" value="900"></label><label>Distance to spawn (blocks)<input id="tx_d" type="number" value="300"></label><label>Plot class<select id="tx_c"><option>B</option><option selected>R</option><option>I</option><option>F</option></select></label>
  </div><div id="tx_out" style="margin-top:16px"></div><p class="small mute">Sample values. Change any field.</p></section>
  <section class="panel"><h2>Firm's quarterly tax (FSA s.11(k))</h2><p class="mute">10% of the firm's net income for the quarter. Net income comes from the firm's own books (Compliance).</p><div id="fq"></div></section>`;
function txCalc(){
  if (!$("#tx_out")) return; const p = num($("#tx_p").value), b = num($("#tx_b").value), n = num($("#tx_n").value), s = num($("#tx_s").value), t = num($("#tx_t").value), w = num($("#tx_w").value), a = num($("#tx_a").value), d = num($("#tx_d").value), c = $("#tx_c").value;
  const rows = [["Personal balance tax", p * TAX.balance(p) * 30/7, p * TAX.relief(p) * 30/7, `${(TAX.balance(p) * 100).toFixed(1)}% weekly`],["Business balance tax", b * TAX.balance(b) * 30/7, b * TAX.relief(b) * 30/7, `${(TAX.balance(b) * 100).toFixed(1)}% weekly`],["Property tax", TAX.propDaily(n) * 30, TAX.lvt(a, d, c) * Math.max(1, n), `${$$(TAX.propDaily(n))}/day for ${n} plots · LVT per plot ${$$2(TAX.lvt(a, d, c))}`],["Sales tax (2%)", s * TAX.sales, s * TAX.sales, ""],["Sub-account transactions (0.75%)", t * TAX.subTxn, t * TAX.subTxn, ""],["Withdrawal tax (0.25%)", w * TAX.withdraw, w * TAX.withdraw, ""]];
  const tot = rows.reduce((x, r) => [x[0] + r[1], x[1] + r[2]], [0, 0]);
  $("#tx_out").innerHTML = `<div class="scroll"><table><thead><tr><th>Per 30 days</th><th class="n">Current law</th><th class="n">If pending bills pass</th><th>Notes</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td class="n">${$$2(r[1])}</td><td class="n">${$$2(r[2])}</td><td class="small mute">${h(r[3])}</td></tr>`).join("")}<tr><td><b>Total</b></td><td class="n"><b>${$$2(tot[0])}</b></td><td class="n"><b>${$$2(tot[1])}</b></td><td></td></tr></tbody></table></div><p class="small mute">The LVT column multiplies one plot's LVT by the plot count. Weekly taxes × 30/7. Rates apply to the whole balance.</p>`;
}
function fqCalc(){ if (!$("#fq")) return; const d = new Date(); const q0 = new Date(d.getFullYear(), Math.floor(d.getMonth()/3)*3, 1); const start = ymd(q0), end = ymd(new Date(q0.getFullYear(), q0.getMonth()+3, 0)); const L = by("ledger", l => l.client_id === FIRM_ID && l.date >= start && l.date <= end); const inc = L.filter(l => l.type === "income").reduce((s, l) => s + num(l.amount), 0), exp = L.filter(l => l.type !== "income").reduce((s, l) => s + num(l.amount), 0); const net = inc - exp; $("#fq").innerHTML = `<p>Quarter ${fmtD(start)} to ${fmtD(end)}: income ${$$2(inc)}, expenses ${$$2(exp)}, net ${$$2(net)}.</p><p style="font-size:22px">Tax due: <b>${$$2(Math.max(0, net) * TAX.fiNet)}</b></p>`; }
V.documents = () => {
  const T = SWM_TEMPLATES.T; let pre = ""; try { pre = sessionStorage.getItem("swm_doc_client") || ""; } catch(e){}
  return `<section class="panel"><h2>Create a document</h2><p class="small mute">Every template follows the Modern Contracts Act checklist (no arbitration, no liability cap, termination for breach, plain language). Fill in the form and a PDF is made.</p>
  <div class="form"><label>Template<select id="dt">${Object.entries(T).map(([k, t]) => `<option value="${k}">${h(t.name)}</option>`).join("")}</select></label><label>Client<select id="dc">${S.clients.map(c => `<option value="${h(c.id)}" ${c.id === pre ? "selected" : ""}>${h(c.display_name || c.mc_username)}</option>`).join("")}</select></label></div>
  <form id="dform" class="form" style="margin-top:14px"></form><div class="row" style="margin-top:14px"><button class="pri" id="dgo">Create PDF and save</button></div></section>
  <section class="panel"><h2>All documents</h2>${S.docs.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Document</th><th>Client</th><th>Created</th><th></th></tr></thead><tbody>${S.docs.slice().sort((a, b) => (b.created || "").localeCompare(a.created || "")).map(d => `<tr><td>${h(d.title)}</td><td>${h(cname(d.client_id))}</td><td>${fmtD(d.created)}</td><td><button data-pdf="regen" data-id="${h(d.id)}">PDF</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No documents yet.</div>`}</section>`;
};
function docForm(){
  const t = SWM_TEMPLATES.T[$("#dt")?.value]; if (!t || !$("#dform")) return;
  const cid = $("#dc")?.value; const c = S.clients.find(x => x.id === cid) || {};
  $("#dform").innerHTML = t.fields.map(([k, l, type, def]) => { let v = def ?? ""; if (type === "date") v = k === "vacate_by" ? addDays(today(), 30) : today(); if (k === "accounts") v = by("accounts", a => a.client_id === cid).map(a => `${a.corp_name || ""} / ${a.account_name || ""}`).join("; "); if (k === "plots") v = by("plots", p => p.client_id === cid).map(p => p.name || p.plot_id).join("; "); if (k === "risk") v = c.risk_profile || v; if (k === "from") v = c.mc_username || ""; return fieldHTML([k, l, type === "number" ? "number" : type], v); }).join("");
}
document.addEventListener("change", e => { if (e.target.id === "dt" || e.target.id === "dc") docForm(); });
document.addEventListener("input", e => { if (e.target.id?.startsWith("tx_")) txCalc(); if (e.target.id?.startsWith("nv_")) nvCalc(); if (e.target.id === "cq") { V.clients.q = e.target.value; const pos = e.target.selectionStart; render(); const el = $("#cq"); el.focus(); el.setSelectionRange(pos, pos); } });
document.addEventListener("click", async e => {
  if (e.target.id === "dgo") { const key = $("#dt").value, cid = $("#dc").value; if (!cid) { toast("Add a client first."); return; } const t = SWM_TEMPLATES.T[key]; const vals = readForm(t.fields.map(f => [f[0], f[1], f[2]])); const rec = await save("docs", {client_id: cid, template: key, title: t.name, fields: vals, created: today()}); await PDFS.regen(rec.id, rec); toast("Document saved"); }
  if (e.target.dataset?.jump) { e.preventDefault(); document.getElementById(e.target.dataset.jump)?.scrollIntoView({behavior: "smooth"}); }
});
V.compliance = () => {
  const firmL = by("ledger", l => l.client_id === FIRM_ID).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const comp = S.complaints.slice().sort((a, b) => (b.received || "").localeCompare(a.received || ""));
  return `<div class="grid2"><section class="panel"><h2>Monthly MEA report</h2><p class="mute">Business Act s.20: income, expenses, profit or loss, assets and liabilities, plus a shareholder list. File by the 7th.</p>
  <div class="form"><label>Month<input id="mr_m" type="month" value="${ymd(new Date(new Date().getFullYear(), new Date().getMonth()-1, 1)).slice(0,7)}"></label><label>Total assets at month end ($)<input id="mr_a" type="number" value="${h(S.settings.assets ?? "")}"></label><label>Total liabilities ($)<input id="mr_l" type="number" value="${h(S.settings.liabilities ?? 0)}"></label><label class="wide">Major decisions this month (tier 2 and 3)<textarea id="mr_d"></textarea></label></div>
  <div class="row" style="margin-top:12px"><button class="pri" id="mr_go">Create report PDF</button></div></section>
  <section class="panel"><div class="row" style="justify-content:space-between"><h2>Firm's own books</h2><button data-new="ledger" data-client="${FIRM_ID}">Add entry</button></div><p class="small mute">The firm's own income and expenses (fees received, costs). Used for the monthly report and the quarterly 10% tax.</p>
  ${table("ledger", firmL.slice(0, 30), [{l:"Date", f: l => fmtD(l.date)},{l:"Category", k:"category"},{l:"In", n:1, f: l => l.type === "income" ? $$2(l.amount) : ""},{l:"Out", n:1, f: l => l.type !== "income" ? $$2(l.amount) : ""}], {empty: "No entries yet."})}</section></div>
  <section class="panel"><div class="row" style="justify-content:space-between"><h2>Complaints register</h2><button data-new="complaints">Log complaint</button></div><p class="small mute">FSA s.20(k): decision or update within 7 days, final response within 30.</p>
  ${table("complaints", comp, [{l:"Client", f: c => h(cname(c.client_id))},{l:"Received", f: c => fmtD(c.received)},{l:"Update due", f: c => c.update_sent ? `sent ${fmtD(c.update_sent)}` : `<span class="tag ${daysBetween(today(), addDays(c.received, 7)) < 2 ? "bad" : "warn"}">${fmtD(addDays(c.received, 7))}</span>`},{l:"Final due", f: c => c.final_sent ? `sent ${fmtD(c.final_sent)}` : fmtD(addDays(c.received, 30))},{l:"Status", k:"status"}], {empty: "No complaints. Log them here the day they arrive."})}</section>
  <section class="panel"><div class="row" style="justify-content:space-between"><h2>Data incidents</h2><button data-new="incidents">Log incident</button></div><p class="small mute">FSA s.21 and NCCA s.9(m): report an exposure of client financial data to the Bank of Azalea and the MEA within 24 hours ($500 per day late).</p>
  ${table("incidents", S.incidents, [{l:"Detected", f: i => h((i.detected || "").replace("T", " "))},{l:"What", k:"description"},{l:"BoA", f: i => i.reported_boa ? "✓" : '<span class="tag bad">due</span>'},{l:"MEA", f: i => i.reported_mea ? "✓" : '<span class="tag bad">due</span>'}], {empty: "No incidents."})}</section>`;
};
document.addEventListener("click", e => { if (e.target.id === "mr_go") PDFS.meaReport(); });
V.settings = () => {
  const s = S.settings;
  return `<section class="panel"><h2>Firm details</h2><p class="small mute">Used on every document.</p><form id="sf" class="form">
  ${fieldHTML(["firm","Company name","text"], s.firm || "Safran Wealth Management Ltd")}${fieldHTML(["owner","Your Minecraft username","text"], s.owner)}${fieldHTML(["discord","Your Discord","text"], s.discord)}${fieldHTML(["ingame","In-game company name","text"], s.ingame || "SafranWM")}
  ${fieldHTML(["mea_status","MEA status","select",["Pending","Approved"]], s.mea_status || "Pending")}${fieldHTML(["tier","Reporting tier (BA s.19)","select",["1","2","3"]], String(s.tier || "1"))}${fieldHTML(["exec_elected","Last highest-executive election","date"], s.exec_elected)}${fieldHTML(["assets","Firm total assets ($)","number"], s.assets)}${fieldHTML(["liabilities","Firm total liabilities ($)","number"], s.liabilities)}
  </form><div class="row" style="margin-top:12px"><button class="pri" id="sgo">Save settings</button></div></section>
  <section class="panel"><h2>Import from the read-only sync</h2><p class="mute">Load a JSON file made by the sync script (sync/). Records are matched by id: new ones are added, existing ones updated. Nothing is deleted.</p><input type="file" id="imp" accept=".json,application/json"><p id="impo" class="small mute"></p></section>
  <section class="panel"><h2>Backup</h2><p class="mute">Save everything as one JSON file.</p><button id="bk">Download backup</button></section>
  <section class="panel"><h2>What this console will never do</h2><p>It has no way to send, withdraw or transfer anyone's money, and it never calls a CityRP endpoint that changes data. Client money stays in accounts the clients own (bylaws art. 2; SPEC §3).</p></section>`;
};
document.addEventListener("click", async e => {
  if (e.target.id === "sgo") { const o = readForm([["firm",,"text"],["owner",,"text"],["discord",,"text"],["ingame",,"text"],["mea_status",,"select"],["tier",,"select"],["exec_elected",,"date"],["assets",,"number"],["liabilities",,"number"]]); await saveSettings(o); toast("Settings saved"); }
  if (e.target.id === "bk") { const data = JSON.stringify(Object.fromEntries([...COLS.map(c => [c, S[c]]), ["settings", S.settings]]), null, 1); await saveFile(`swm-backup-${today()}.json`, new Blob([data], {type: "application/json"})); }
});
document.addEventListener("change", async e => {
  if (e.target.id !== "imp" || !e.target.files[0]) return;
  try {
    const j = JSON.parse(await e.target.files[0].text()); let n = 0;
    if (Array.isArray(j.ledger_entries) && !j.ledger) j.ledger = j.ledger_entries; /* sync export format */
    /* map the export's client to a console client by Minecraft username */
    let mapTo = null; const meta = j.meta || {};
    if (meta.mc_username) { const hit = S.clients.find(c => (c.mc_username || "").toLowerCase() === String(meta.mc_username).toLowerCase()); if (hit) mapTo = hit.id; else { const nc = await save("clients", {mc_username: String(meta.mc_username), display_name: String(meta.mc_username), status: "Prospect", oauth_read_access: true}); mapTo = nc.id; } }
    const KEEP = {plots: ["managed", "held_by", "notes", "upkeep_late", "distance", "lien", "lien_max"], accounts: ["notes"], clients: ["notes", "goals", "risk_profile", "status", "fee_plan"]};
    for (const c of COLS) {
      if (!Array.isArray(j[c])) continue;
      for (const r of j[c]) {
        if (!r || typeof r !== "object") continue;
        if (c === "holdings" && (r.type === "cash" || r.type === "plot")) continue; /* already counted as accounts / plots */
        const clean = {}; for (const [k, v] of Object.entries(r)) if (["string","number","boolean"].includes(typeof v) || v === null) clean[k] = v;
        if (mapTo && clean.client_id !== undefined) clean.client_id = mapTo;
        if (c === "ledger" && !clean.type) { const a = num(clean.amount); clean.type = a < 0 ? "expense" : "income"; clean.amount = Math.abs(a); }
        if (!clean.id) clean.id = uid();
        const prev = S[c].find(x => x.id === clean.id);
        if (prev) for (const k of (KEEP[c] || [])) if (prev[k] !== undefined && prev[k] !== "") clean[k] = prev[k];
        await save(c, prev ? {...prev, ...clean} : clean); n++;
      }
    }
    $("#impo").textContent = `Imported ${n} records${meta.mc_username ? " for " + meta.mc_username : ""}.`;
  } catch(err){ $("#impo").textContent = "Couldn't read that file: " + err.message; }
});

/* ---------- PDFs ---------- */
async function saveFile(filename, blob){
  if (!dl) { toast("Saving files needs the page opened in Claude while signed in."); return; }
  try { await dl.save({filename, data: blob}); toast("Saved " + filename); }
  catch(e){ if (e?.code === "invalid_argument") { try { await dl.save({filename, data: new Uint8Array(await blob.arrayBuffer())}); toast("Saved " + filename); return; } catch(e2){ e = e2; } } toast("Download not saved: " + (e?.message || e?.code || "declined")); }
}
function newPdf(title, subtitle){
  const {jsPDF} = window.jspdf; const doc = new jsPDF({unit: "pt", format: "letter"}); const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(13, 16, 20); doc.rect(0, 0, W, 64, "F"); doc.setDrawColor(143, 176, 212); doc.setLineWidth(1.5); doc.line(0, 64, W, 64); doc.setTextColor(236, 231, 222); doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.text(firm(), 54, 30);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(152, 161, 172); doc.text(`${S.settings.owner ? "Managing Director: " + S.settings.owner + "  ·  " : ""}${S.settings.discord ? "Discord " + S.settings.discord : ""}`, 54, 46);
  doc.setTextColor(17, 26, 46); doc.setFont("times", "bold"); doc.setFontSize(21); doc.text(pt(title), 54, 102);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(90, 100, 120); if (subtitle) doc.text(pt(subtitle), 54, 116);
  doc.__y = 140; return doc;
}
function para(doc, head, text){
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), mw = W - 108;
  const lines = doc.splitTextToSize(pt(text), mw); head = head ? pt(head) : head;
  const need = (head ? 16 : 0) + lines.length * 13.5 + 8;
  if (doc.__y + Math.min(need, 80) > H - 60) { doc.addPage(); doc.__y = 60; }
  if (head) { doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(13, 16, 20); doc.text(head, 54, doc.__y); doc.__y += 15; }
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(17, 26, 46);
  for (const ln of lines) { if (doc.__y > H - 60) { doc.addPage(); doc.__y = 60; } doc.text(ln, 54, doc.__y); doc.__y += 13.5; }
  doc.__y += 8;
}
function finish(doc, note){
  const n = doc.getNumberOfPages(), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(120); doc.text(note || firm(), 54, H - 30); doc.text(`Page ${i} of ${n}`, W - 54, H - 30, {align: "right"}); }
  return doc.output("blob");
}
const pt = s => String(s ?? "").replace(/[\u2014\u2013]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[^\x09\x0A\x0D\x20-\xFF]/g, "");
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? "") === "" ? "________" : String(v[k]));
const PDFS = {
  async regen(id, rec){
    const d = rec || S.docs.find(x => x.id === id); if (!d) return; const t = SWM_TEMPLATES.T[d.template]; const c = S.clients.find(x => x.id === d.client_id) || {};
    const v = {...d.fields, firm: firm(), owner: S.settings.owner || "the Managing Director", discord: S.settings.discord || "", client: c.display_name ? `${c.display_name} (${c.mc_username})` : (c.mc_username || "the Client"), client_discord: c.discord || "________"};
    for (const k of Object.keys(v)) if (/^(start|date|signed|effective|notice_date|vacate_by|received)$/.test(k) && v[k]) v[k] = fmtD(v[k]);
    const doc = newPdf(t.name, `Document ${d.id.toUpperCase()} · ${fmtD(d.created)} · ${v.client}`);
    t.body.forEach(([hd, tx]) => para(doc, fill(hd, v), fill(tx, v)));
    const common = t.common ? SWM_TEMPLATES.COMMON : SWM_TEMPLATES.COMMON.filter(([hd]) => (t.extra || []).includes(hd));
    if (common.length) { para(doc, "General terms", ""); common.forEach(([hd, tx]) => para(doc, hd, fill(tx, v))); }
    if (t.sign) { const signers = (t.sign_as || [`For ${firm()}: {owner}`, `Client: {client}`]).map(s => fill(s, v)); doc.__y += 10; signers.forEach(s => para(doc, null, `${s}\nSignature: ______________________________    Date: ______________`)); }
    await saveFile(`${t.name.replace(/[^A-Za-z0-9 ]/g, "")} - ${(c.mc_username || "client")} - ${d.created}.pdf`, finish(doc, `${firm()} · Checked against the Modern Contracts Act checklist`));
  },
  async statement(id){
    const c = S.clients.find(x => x.id === id); if (!c) return; const ym = ymNow();
    const doc = newPdf("Client Statement", `${c.display_name || c.mc_username} · prepared ${fmtD(today())}`);
    para(doc, null, `This statement shows what ${firm()} has on record for you. Your money stays in accounts you own; ${firm()} never holds or moves it. Figures are as of the dates shown.`);
    const acc = by("accounts", a => a.client_id === id), hol = by("holdings", x => x.client_id === id), pl = by("plots", p => p.client_id === id), ten = by("tenants", t => t.client_id === id && activeTen(t));
    const at = (head, body) => { doc.autoTable({startY: doc.__y, head: [head.map(pt)], body: body.map(r => r.map(pt)), margin: {left: 54, right: 54}, styles: {fontSize: 9}, headStyles: {fillColor: [27,33,42], textColor: [236,231,222]}}); doc.__y = doc.lastAutoTable.finalY + 18; };
    if (acc.length) { para(doc, "Accounts (owned by you)", ""); at(["Corp", "Account", "Balance", "As of"], acc.map(a => [a.corp_name || "", a.account_name || "", $$2(a.balance), fmtD(a.as_of)])); }
    if (hol.length) { para(doc, "Other holdings", ""); at(["What", "Qty", "Value", "As of"], hol.map(x => [x.ref || x.type, String(x.qty ?? ""), $$2(x.value), fmtD(x.as_of)])); }
    if (pl.length) { para(doc, "Plots", ""); at(["Plot", "Class", "Value", "Tenant"], pl.map(p => [p.name || p.plot_id || "", p.class || "", $$2(p.value), ten.find(t => t.plot_id === p.id)?.mc_username || "-"])); }
    const m = lastMonths(3).map(x => ({ym: x, ...ledgerMonth(id, x)})); para(doc, "Income and expenses", ""); at(["Month", "Income", "Expenses", "Net"], m.map(x => [x.ym, $$2(x.inc), $$2(x.exp), $$2(x.net)]));
    const L = by("ledger", l => l.client_id === id && (l.date || "").startsWith(ym)); if (L.length) { para(doc, `Entries for ${ym}`, ""); at(["Date", "Category", "Description", "Amount"], L.map(l => [l.date, l.category || "", l.description || "", (l.type === "income" ? "+" : "-") + $$2(l.amount)])); }
    const tx = clientTax(id); para(doc, "Estimated taxes", `Weekly balance tax: about ${$$2(tx.pw + tx.cw)}. Property tax: about ${$$2(tx.prop)} per 30 days for ${tx.plotsN} plots. These are estimates under the Taxation Act as it stands.`);
    para(doc, "Total recorded", `${$$2(clientAUM(id))}`);
    para(doc, null, "Investments can lose value. Questions or complaints: contact us on Discord or in game. We reply within 7 days and give a final answer within 30.");
    await saveFile(`Statement - ${c.mc_username || "client"} - ${today()}.pdf`, finish(doc));
  },
  async invoice(id){
    const i = S.invoices.find(x => x.id === id); if (!i) return; const c = S.clients.find(x => x.id === i.client_id) || {};
    const doc = newPdf("Invoice", `Invoice ${i.id.toUpperCase()} · issued ${fmtD(i.issued)}`);
    para(doc, "Billed to", `${c.display_name || ""} (${c.mc_username || ""})`);
    doc.autoTable({startY: doc.__y, head: [["Period", "Description", "Amount"]], body: [[pt(i.period || ""), pt(i.description || "Wealth-management services"), $$2(i.amount)]], margin: {left: 54, right: 54}, headStyles: {fillColor: [27,33,42], textColor: [236,231,222]}}); doc.__y = doc.lastAutoTable.finalY + 18;
    para(doc, "Total due", $$2(i.amount));
    para(doc, "How to pay", `Please pay ${S.settings.ingame || "the firm's in-game company"} within 7 days. You make the payment yourself; ${firm()} never takes payment from your accounts. Fees are as set out in your Fee Schedule.`);
    await saveFile(`Invoice - ${c.mc_username || "client"} - ${i.issued || today()}.pdf`, finish(doc));
  },
  async meaReport(){
    const m = $("#mr_m").value; if (!m) return; const L = by("ledger", l => l.client_id === FIRM_ID && (l.date || "").startsWith(m));
    const inc = L.filter(l => l.type === "income").reduce((s, l) => s + num(l.amount), 0), exp = L.filter(l => l.type !== "income").reduce((s, l) => s + num(l.amount), 0);
    const doc = newPdf("Monthly Financial Report", `${firm()} · ${m} · Business Act section 20`);
    const at = (head, body) => { doc.autoTable({startY: doc.__y, head: [head.map(pt)], body: body.map(r => r.map(pt)), margin: {left: 54, right: 54}, headStyles: {fillColor: [27,33,42], textColor: [236,231,222]}}); doc.__y = doc.lastAutoTable.finalY + 18; };
    para(doc, "Results for the month", ""); at(["Item", "Amount"], [["Income", $$2(inc)], ["Expenses", $$2(exp)], [inc - exp >= 0 ? "Profit" : "Loss", $$2(Math.abs(inc - exp))]]);
    para(doc, "Position at month end", ""); at(["Item", "Amount"], [["Total assets", $$2($("#mr_a").value)], ["Total liabilities", $$2($("#mr_l").value)], ["Net assets", $$2(num($("#mr_a").value) - num($("#mr_l").value))]]);
    if (L.length) { para(doc, "Entries", ""); at(["Date", "Category", "Description", "Amount"], L.map(l => [l.date, l.category || "", l.description || "", (l.type === "income" ? "+" : "-") + $$2(l.amount)])); }
    if ($("#mr_d").value.trim()) para(doc, "Major decisions", $("#mr_d").value);
    para(doc, "Shareholders (filed with the MEA, not published)", `${S.settings.owner || "________"}: 1,000 ordinary shares (100%)`);
    para(doc, "Client money", `${firm()} held no client money during the month. Client funds remain in accounts owned by the clients.`);
    para(doc, null, `Prepared by ${S.settings.owner || "________"}, Managing Director, on ${fmtD(today())}.`);
    await saveFile(`MEA Monthly Report - ${m}.pdf`, finish(doc));
  },
};

/* ---------- router ---------- */
const FORM_VIEWS = new Set(["documents", "settings", "taxes", "compliance"]); let lastView = null;
function render(force){
  const hsh = (location.hash || "#dashboard").slice(1); const [v, id] = hsh.startsWith("client-") ? ["client", hsh.slice(7)] : [hsh, null];
  if (!force && FORM_VIEWS.has(v) && v === lastView) return; /* keep what's being typed; lists refresh when you come back */
  lastView = v;
  document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + (v === "client" ? "clients" : v)));
  const fn = V[v] || V.dashboard; const ae = document.activeElement;
  if (!force && ae && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName) && $("#view").contains(ae)) return; /* don't wipe a field being edited */
  $("#view").innerHTML = fn(id); txCalc(); nvCalc(); fqCalc(); if (v === "documents") docForm();
}
window.addEventListener("hashchange", () => { window.scrollTo(0, 0); render(true); });
document.addEventListener("click", e => { const b = e.target.closest("[data-newdoc]"); if (!b) return; try { sessionStorage.setItem("swm_doc_client", b.dataset.newdoc); } catch(err){} location.hash = "#documents"; });

/* ---------- boot ---------- */
localLoad(); render();
(async () => {
  const timer = setTimeout(() => { if (!live) $("#status").textContent = "Saved data can't be reached yet. Changes are kept in this browser only."; }, 10000);
  try { dl = await window.claude?.use?.("downloads"); } catch(e){}
  try { db = await window.claude?.use?.("db"); } catch(e){ db = null; }
  if (!db) { clearTimeout(timer); $("#status").textContent = "Not connected: changes stay in this browser only. Open this page in Claude while signed in."; return; }
  let pending = COLS.length + 1;
  const ok = () => { if (--pending <= 0 && !live) { live = true; clearTimeout(timer); $("#status").textContent = "Saved to your private database · only you can see it"; } };
  const fail = e => { clearTimeout(timer); $("#status").textContent = "Saved data unavailable (" + (e?.code || "error") + ")."; };
  COLS.forEach(c => { let first = true; db.collection("swm_" + c).onSnapshot(snap => { S[c] = snap.docs.map(d => ({...d.data(), id: d.id})); if (first && !snap.metadata.fromCache) { first = false; ok(); } render(); }, fail); });
  let f1 = true; db.doc("swm_settings/firm").onSnapshot(s => { S.settings = s.exists ? {...s.data()} : {}; if (f1 && !s.metadata.fromCache) { f1 = false; ok(); } render(); }, fail);
})();
}
