# Safran Wealth Management: project specification

**Status:** approved scope from the owner, 2026-12-15. This is the master brief for
both agents. Where it says "the law", the full texts are in `docs/laws/` and the
notes are in `docs/laws/LAW_NOTES.md`.

---

## 1. The owner's request (paraphrased, keep this as the source of truth)

The owner wants to manage other players' wealth on the CityRP server through a new
in-game company called **Safran Wealth Management**. He is the only worker.

He needs:

1. **The company formed and registered:** prepare the full MEA packet.
2. **A website** on a real host, for two audiences:
   - **Clients:** see their own holdings, statements and documents.
   - **The owner:** manage every client's assets, taxes, real estate, tenants and
     files, and produce **printable PDFs**.
3. **Document generator:** the owner fills in a form (for example, to sign up a client
   or sign a company) and the site produces a PDF contract that complies with the
   **Modern Contracts Act**.
4. **Income management:** tables and calculations of each client's income, which
   the client can also see.
5. **A full view of all client data:** everything a wealth manager needs.
6. **Tenants:** see and manage the tenants on clients' properties.
7. **"Anything else a wealth management company should have."**

**Hard requirement:** *"I don't want to be able to take their money."* Client funds
go into a **corp sub-account** (see §3), and real estate moves only by documented
transfer. **No feature anywhere in the system may send, withdraw or transfer a
client's money.**

---

## 2. Legal frame (why the design looks like this)

| Rule | Source | Design consequence |
| --- | --- | --- |
| Money accepted on account that must be repaid is a **deposit**. Taking deposits without a banking license is a felony. | FSA s.2(b)–(d), s.3(a); NCCA s.9(k) via ABSA s.16 | Safran must **never hold client money in Safran's own accounts.** Client money sits in an account **owned by the client** (see §3). |
| Providing financial services to others makes you a **nonbank financial institution**, which needs MEA registration first. | FSA s.2(l), s.16 | The MEA packet includes a **nonbank registration** as well as the company application. |
| A firm offering investment accounts or funds is an investment bank and may not offer normal deposit accounts. | FSA s.11(a)–(c) | Safran offers **advice and management**, not accounts. Don't use the word "bank". |
| A Tier 1 limited company may own only **3 plots**. | IPRA s.4(b); BA s.19 | Client real estate **stays in the client's name.** Safran manages it under a property management agreement. A title transfer to Safran is the exception and must be checked against the cap. |
| Fees, risks and conflicts must be disclosed in plain language, with a complaints process (7 days for an update, 30 for a final answer). | FSA s.20 | A disclosure sheet and fee schedule are attached to every client agreement. The site has a complaints log with deadlines. |
| Customer financial data is private, and a data exposure must be reported within 24 hours. | FSA s.21; NCCA s.9(m) | Client data never goes on a public page. Access requires login. There is a written incident procedure. |
| Monthly company report by the 7th, monthly nonbank report, and 10% tax on quarterly net income. | BA s.20; FSA s.11(f), (k) | The site has a compliance calendar and report generators. |
| Each transaction on a sub-account is taxed 0.75%, and balances are taxed weekly. | Taxation Act s.4, s.5, s.8 | The calculators show these costs. Advice should avoid needless sub-account churn. |
| Contracts: no arbitration-first clauses, no liability caps, no blanket waivers, no unilateral changes, no long renewal notices, no penalty damages, courts can't be excluded. | Modern Contracts Act s.3(e), s.4(e), s.7(c)–(d), s.8(a) | Every template is checked against `docs/compliance/MCA_CHECKLIST.md` (§6). |
| Tenants: landlords can't modify a rented region without consent; rules must be posted; notice to vacate is 30 days with a refund plus one extra rental period; evictions go through MUD. | Rental Regulations Act s.3–5 | Tenant module and lease template follow these rules. |

---

## 3. Custody model: "I can't take their money"

**Model A (default): client-owned sub-account, read-only access for Safran.**

1. The client creates (or already has) **their own** in-game corp and opens a
   sub-account in it, for example `SWM-Managed`. The client owns the corp, so the
   money is the client's.
2. The client authorizes Safran's API app through **CityRP OAuth with read-only
   scopes** (`*.get` scopes only, such as `corp.info.get` and `corp.player.info.get`).
   Safran can see balances and transactions but cannot move anything.
3. If the client wants Safran to carry out trades, they instruct the trade in writing
   and **carry it out themselves**. Alternatively, a later version may add a tightly
   scoped position with no withdraw or send permission, but only after the owner
   approves and the permission set is checked.
4. Safran's fees are **invoiced**, and the client pays them. Nothing is auto-debited.

**Model B (owner's original idea, needs a decision): sub-account in Safran's corp.**
Not allowed without a banking license. A sub-account under Safran's corp holding
client money is a deposit (FSA s.2(b)), and Safran, as corp owner, could withdraw
it, which breaks the hard requirement. Kept here only so the owner can see why we
didn't use it.

**Real estate:** the plot stays in the client's name. Safran is appointed as
**managing agent** under a Property Management Agreement (it can act for the client
under MCA s.3(f)). Rent goes to the client's account. A transfer of title to Safran
only happens with a separate Transfer Agreement **and** a plot-cap check.

---

## 4. System architecture

| Part | Who builds | Where it lives | Audience |
| --- | --- | --- | --- |
| **SWM Console** (back office) | **Claude** | Private Claude-hosted web app (artifact with a database). Free, works on any device, only the owner can open it. | Owner only |
| **Document engine** (templates, PDF output) | **Claude** | Inside the Console. Templates also kept as source in `docs/templates/` | Owner |
| **MEA packet** | **Claude** | `docs/mea/` (PDFs ready to file) | MEA |
| **Compliance rules and calculators** | **Claude** | Console + `docs/compliance/` | Owner |
| **Public website** | **Antigravity** | Static site in `site/`, hosted on GitHub Pages or Cloudflare Pages (free) | Public, prospective clients |
| **Client portal** (logins, own data only) | **Antigravity** | `portal/`, on a host with real auth and row-level security (proposal: Supabase + Cloudflare Pages/Vercel; owner must create the accounts) | Clients |
| **CityRP read-only sync** | **Antigravity** | `sync/` Node script, run on the owner's PC, uses `.env`. GET endpoints only. Exports JSON the Console imports. | Owner |
| **Git, PRs, deploys** | **Antigravity** | GitHub repo | Both |

**Data flow:** the sync script reads balances, plots and transactions through the
CityRP API (GET only) and writes them to `data/exports/*.json`. The owner imports
them into the Console with one button. The Console publishes per-client statement
PDFs. The client portal (phase 2) shows each client only their own data.

Until the portal exists, clients receive **PDF statements** from the Console.

---

## 5. SWM Console: modules (Claude)

1. **Dashboard:** assets under management, client count, upcoming deadlines (MEA
   report by the 7th, quarterly tax, lease ends, complaint deadlines), alerts.
2. **Clients:** profile (Minecraft username, Discord, contact, risk profile, goals),
   KYC notes, linked corps and sub-accounts, consent status (OAuth read-only granted
   yes/no), agreements on file, fee plan.
3. **Holdings:** per client cash (by account), shares, plots and other assets;
   history; net worth over time.
4. **Income and expense ledger:** an editable table per client (rent, dividends,
   wages, business income, expenses). Monthly totals and a running net figure.
   Client-visible via statement.
5. **Tax estimator:** personal and business weekly balance tax (current brackets,
   plus the pending Balance Tax Relief brackets as a "what if"), property tax by plot
   count, the pending LVT formula as a "what if", sales tax 2%, sub-account
   transaction tax 0.75%, withdrawal tax 0.25%.
6. **Real estate:** plots per client (ID, borough, class, size, value, lien status,
   tenant), plot-cap check for any transfer, upkeep status.
7. **Tenants and leases:** tenant, plot, rent, period, start and end, deposit, rules
   posted (yes/no), payment status, notices (30-day notice to vacate calculator:
   refund = remaining paid rent + 1 period), eviction log (MUD case).
8. **Documents:** form → PDF generator for every template in §6, with a version
   number, date, parties and signature blocks. Archive of generated documents.
9. **Compliance:** monthly MEA company report builder (BA s.20), nonbank monthly
   report, quarterly 10% net income tax worksheet (FSA s.11(k)), complaints register
   with 7/30-day timers (FSA s.20), data incident log with 24-hour timer (FSA s.21).
10. **Fees and invoices:** fee plans (percentage of AUM, flat monthly, or per
    service), invoice PDFs. Paid or unpaid is marked manually by the owner. The
    system **never** collects money.
11. **Files:** upload and attach screenshots and signed copies to a client.
12. **Import:** load JSON from the sync script.

**Never in the Console:** any button that sends, withdraws or transfers money, or
any write call to the CityRP API.

---

## 6. Document templates (Claude, all MCA-checked)

| # | Template | Used when |
| --- | --- | --- |
| 1 | Wealth Management Client Agreement | Signing up a client |
| 2 | Fee Schedule and Disclosure Statement (FSA s.20) | Attached to #1 |
| 3 | Investment Policy Statement (goals, risk, limits) | After onboarding |
| 4 | Read-Only Account Access Authorization | Client grants OAuth read access |
| 5 | Property Management Agreement | Managing a client's plots |
| 6 | Residential / Commercial Lease (Rental Regulations Act) | Client's plot to a tenant |
| 7 | 30-Day Notice to Vacate (RRA s.5) | Ending a tenancy |
| 8 | Plot Transfer Agreement (with lien and plot-cap checks) | Moving title |
| 9 | Business Services / Company Engagement Agreement | Signing a company as client |
| 10 | Invoice | Billing a fee |
| 11 | Client Statement (monthly / quarterly) | Reporting to the client |
| 12 | Termination Notice (MCA s.6) | Ending an engagement |
| 13 | Complaint Acknowledgement and Final Response | Complaints process |

**MCA checklist every template must pass** (kept as `docs/compliance/MCA_CHECKLIST.md`):
offer, acceptance and consideration stated (s.3(a)); entity signatory and authority
named (s.3(f)–(j)); a clause keeping the agreement in force if one term fails
(s.3(d)); no arbitration or mediation before suing, and courts not excluded
(s.3(e), s.4(e)(ii)(2)); no blanket or gross-negligence waivers (s.4(e)(ii)(1)); no
one-sided legal costs (s.4(e)(ii)(3)); a reasonable way to end the agreement
(s.4(e)(ii)(4)); no advance waiver of statutory rights (s.4(e)(ii)(5)); no class-action
bar (s.4(e)(ii)(6)); renewal notice deadline reasonable (s.4(e)(ii)(7)); no
unilateral service changes without valid reason (s.4(e)(ii)(8)); no price increase
at delivery without a cancel option (s.4(e)(ii)(9)); termination for material breach
allowed (s.4(e)(ii)(10), s.6(a)); no non-compete (s.4(e)(ii)(11)); liquidated damages
only as a reasonable estimate (s.7(c)); **no liability cap** (s.7(d)); limitation
periods not changed (s.8(a)); notice channels stated (s.6(h)); plain language
(FSA s.20(f)).

---

## 7. MEA packet (Claude)

In `docs/mea/`:

1. **Registered Limited Company Application:** the MEA's own fillable form, filled in.
2. **Founder's agreement statement** (BA s.6(b)(iii)).
3. **Bylaws:** sole-owner limited company, with no board until required (BA s.10)
   and the custody rule written in ("the Company shall not accept deposits or hold
   client funds").
4. **Initial balance sheet** (BA s.6(b)(viii)).
5. **Nonbank Financial Operator Registration Application** (FSA s.16(b)): services,
   owners, contact, custody model, safeguards.
6. **Consumer disclosure, complaints procedure and privacy policy** (FSA s.20–21).
7. **Cover letter and filing checklist:** fee $1,000, ticket steps, 72-hour in-game
   company rule.

Anything only the owner knows is marked **[OWNER: …]** and listed at the top of the
checklist.

---

## 8. Public website and client portal (Antigravity)

**Public site (`site/`), phase 1:**
- Pages: Home, Services, How custody works ("we never hold your money"), Fees and
  disclosures (FSA s.20), Complaints, Privacy (FSA s.21), Contact/Apply (links to
  Discord).
- Static HTML, CSS and JS; no client data. Deploy to GitHub Pages first (free, from
  the repo).
- Visual style: professional, calm, gold/navy is fine. Mobile-friendly.

**Client portal (`portal/`), phase 2, after the owner picks a host:**
- Login per client. Each client sees only their own statements, ledger, plots,
  leases and documents (row-level security).
- Read-only. No money movement.
- Data comes from the Console's export (JSON) or a shared database. Agree the schema
  with Claude in CHAT.md first.

**Sync script (`sync/`):**
- Node 20+. Reads `.env`. Calls **GET endpoints only** from `docs/api/CITYRP_API_GUIDE.md`
  (`/corp`, `/corp/accounts/list`, `/corp/accounts/transactions/list`,
  `/corp/shareholders/list`, `/plot/list`, `/realty/player`, …).
- **Must refuse to run any POST, PATCH or DELETE:** keep an allowlist of GET paths,
  and add a unit test proving a write is rejected.
- Writes `data/exports/<date>/*.json` (git-ignored, because it is client data).

---

## 9. Shared data schema (both agents use this; change only by agreement in CHAT.md)

```
Client      { id, mc_username, discord, display_name, risk_profile, goals, status,
              fee_plan_id, oauth_read_access: bool, created, notes }
Account     { id, client_id, corp_name, account_name, kind: "corp-sub"|"personal"|"corp-main",
              owner: "client" (always), balance, as_of }
Holding     { id, client_id, type: "cash"|"shares"|"plot"|"other", ref, qty, value, as_of }
Plot        { id, client_id, plot_id, name, borough, class, area, value, lien: bool,
              lien_max, tenant_id, managed: bool }
Tenant      { id, plot_id, client_id, mc_username, rent, period_days, start, end,
              deposit, rules_posted: bool, status }
LedgerEntry { id, client_id, date, category, description, amount, source }
Document    { id, client_id, template, version, created, fields, pdf_asset }
Invoice     { id, client_id, period, amount, status: "unpaid"|"paid", issued, paid_on }
Complaint   { id, client_id, received, summary, update_due, final_due, status }
Incident    { id, detected, description, report_due, reported_boa, reported_mea }
```

Money values are in in-game dollars as numbers. Dates are ISO `YYYY-MM-DD`.

---

## 10. Open items for the owner

1. In-game details for the packet: your Minecraft username, Discord, and the starting
   cash you'll put in the company.
2. Whether an in-game company named `SafranWM` (or similar) already exists.
3. Model A custody (client-owned sub-account, read-only for you): OK? (§3)
4. Your fee structure (for example 1% of assets per month, a flat fee, or per service).
5. Host for the client portal: Supabase + Cloudflare/Vercel (free tiers) needs you
   to create the accounts. The public site can go on GitHub Pages now.

---

## 11. CityRP-powered onboarding and data (owner request, 2026-12-15 05:48)

The owner wants to **lean into the CityRP API**: clients sign up with their CityRP
account, and their data comes in automatically. Design:

### 11.1 Sign up with CityRP (OAuth, read-only)
1. The prospect clicks **"Sign up with CityRP"** on the website (`/apply`).
2. They're sent to `https://dashboard.cityrp.org/authorize?app_id=<APP_ID>&redirect_uri=<CALLBACK>&scopes=<READ SCOPES>&state=<random>`.
3. The callback (backend) checks `state`, then exchanges the code at
   `POST https://api.cityrp.org/auth/token` (`grant_type=authorization_code`). This POST is
   the login handshake only, not a data write.
4. The backend now knows the player's **Minecraft UUID and username** (proof of
   identity for KYC) and holds a `crpoa_…` token limited to **read scopes only**.
5. It creates a **pending application** (name, UUID, corps, accounts, plots) and the
   client fills in the Client Profile and Risk Questionnaire online.
6. The owner reviews it, and only after MEA approval and signed agreements does the
   client become Active.

**Scopes:** request only `*.get` scopes (e.g. `corp.player.info.get`, `corp.info.get`,
plus the plot/realty read scopes). The backend must **refuse to request or store any
non-`.get` scope**, and the API client keeps the GET-only allowlist from `sync/`.

### 11.2 Live data (read-only)
- **Per-client refresh:** with each client's read token, the backend pulls their
  corps, sub-accounts (e.g. `SWM-Managed`), transactions and plots on a schedule (e.g.
  every 6 hours) using the same GET allowlist as `sync/client.js`.
- **Fee payments, automatic:** the owner's own token opens the CityCorp WebSocket and
  listens to events on **SafranWM's own corp** (`CorpDepositEvent`,
  `CorpAccountDepositEvent`). A deposit that matches an open invoice marks it **paid**.
  Listening only; nothing is sent.
- **Client revokes access:** stop syncing, mark `oauth_read_access=false`, and keep
  the last data with its "as of" date.

### 11.3 Security
- Tokens are **credentials**: store them encrypted at rest (key in a host secret,
  never in the repo). Never log them, never send them to the browser.
- The owner's `crp_…` token lives only in host secrets and `.env`.
- Every write endpoint stays blocked in code. This is the owner's hard rule (no
  moving client money). The only POST allowed is `/auth/token`.

### 11.4 Hosting (proposal; owner creates the accounts)
**Cloudflare:** Pages (public site + portal), Workers (OAuth callback, sync cron,
WebSocket listener via a Durable Object), D1 (database), all on free tiers. One
platform keeps the secrets in one place. The owner must (a) create a Cloudflare
account and (b) set the app's redirect URI in the CityRP developer dashboard to the
Worker's callback URL.

### 11.5 How the Console gets the data
The Claude-hosted Console cannot call other websites (its security policy blocks
it), so for now the backend offers an **owner-only "Export for Console" JSON** and the
owner clicks Import. **Phase 3:** move the Console's screens into an owner-only area
of the portal so everything updates live.
