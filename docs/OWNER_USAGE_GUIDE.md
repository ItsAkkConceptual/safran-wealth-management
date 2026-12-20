# Safran Wealth Management — Owner Operations & Usage Guide

A practical, step-by-step handbook for running **Safran Wealth Management Ltd** (`Robidemon2`) across the public website, Client Portal, SWM Console, Cloudflare Worker, and CityRP API.

---

## 1. How the System Fits Together

| Component | Where It Lives | Who Uses It | Purpose |
| --- | --- | --- | --- |
| **Public Website** | `site/` → GitHub Pages | Everyone (prospective clients, regulators) | Explains services, non-custodial model, published Fee Schedule (`$1,000/mo + 12% of gains`), complaints, and privacy. Static HTML — stores **zero** client data. |
| **Client Portal** | `portal/public/` served at `https://swm-cityrp-backend.swm-cityrp-worker.workers.dev/portal/` | Signed-in clients | Read-only client view of their own accounts, holdings, plots/tenants, ledger, tax estimates, invoices, and PDF documents. |
| **Owner Upload Page** | `https://swm-cityrp-backend.swm-cityrp-worker.workers.dev/admin/` | **You only** (Bearer `OWNER_ADMIN_KEY`) | Upload your SWM Console Backup JSON to sync client profiles, invoices, tenants, and documents into the Client Portal. |
| **SWM Console** | `console/` (private Claude-hosted app) | **You only** | Your private back-office: manage clients, generate contracts/agreements, issue invoices, log complaints/incidents, and export backups. |
| **Cloudflare Worker + D1** | `worker/` (`swm-cityrp-backend` + `swm-db`) | Automated (every 6 hours) + API | Handles CityRP read-only OAuth (`app_id=44`, `.get` scopes only), encrypts client tokens with AES-256-GCM, refreshes balances/transactions/plots every 6h, and powers `/portal/` & `/admin/`. |
| **Marketing Kit** | `marketing/` | **You** | 16:9 Discord banner, 1:1 square brand card, and compliant Discord + in-game `/ad` copy. |

---

## 2. One-Time Launch Checklist (Before Taking Your First Client)

### A. Set the 4 Worker Secrets (Private PowerShell — Never Paste in Chat)
```powershell
cd C:\Users\Alessandro\Documents\safran-wealth-management\worker

# Generate random 32-byte base64 keys locally (save OWNER_ADMIN_KEY in a password manager!)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

& "$env:LOCALAPPDATA\Programs\nodejs\npx.cmd" wrangler secret put CITYRP_APP_TOKEN
& "$env:LOCALAPPDATA\Programs\nodejs\npx.cmd" wrangler secret put TOKEN_ENCRYPTION_KEY
& "$env:LOCALAPPDATA\Programs\nodejs\npx.cmd" wrangler secret put OWNER_ADMIN_KEY
& "$env:LOCALAPPDATA\Programs\nodejs\npx.cmd" wrangler secret put CITYRP_OWNER_UUID
```
Verify all 4 names appear (values are never shown):
```powershell
& "$env:LOCALAPPDATA\Programs\nodejs\npx.cmd" wrangler secret list
```

### B. CityRP Developer Dashboard (App `44`)
1. Confirm **Redirect URI** is set to:
   `https://swm-cityrp-backend.swm-cityrp-worker.workers.dev/api/oauth/callback`
2. Uncheck all write/transfer/withdraw/delete scopes on App `44`. Keep only our 6 read-only `.get` scopes:
   - `corp.player.info.get`
   - `corp.info.get`
   - `corp.accounts.get`
   - `corp.account_transactions.get`
   - `corp.transactions.get`
   - `corp.stocks.get`

### C. Enable GitHub Pages (Public Website)
1. Go to `https://github.com/ItsAkkConceptual/safran-wealth-management` → **Settings → Pages**.
2. Set **Source** to **GitHub Actions** (repo must be public on a free GitHub plan).
3. Every merge to `main` automatically publishes `site/` to `https://itsakkconceptual.github.io/safran-wealth-management/`.

### D. File MEA Registration Packet
1. Pay the `$1,000` MEA filing fee, add date & time to the application in `docs/mea/`, and submit the 6-PDF packet.
2. **Only after MEA approves:** remove the "Registration with the Ministry of Economic Affairs pending" banner from `site/*.html` and switch from the pre-launch to post-launch copy in `marketing/MARKETING_KIT.md`.

---

## 3. Day-to-Day Client Workflow

### Onboarding a New Client
1. **Enquiry:** Client contacts you on Discord (`itsallconceptual`) or in game via `/mail Robidemon2`.
2. **Disclosures First (FSA s.20):** Send them the **Client Disclosure**, **Fee Schedule** (`$1,000/month + 12% of net gains above high-water mark`), **Complaints Procedure**, and **Privacy Policy**, plus the **Client Profile & Risk Questionnaire**.
3. **Written Agreement (MCA):** Generate and sign the Investment Advisory Agreement (and Property Management Agreement if managing plots) from your SWM Console.
4. **Client Custody Setup:** Client creates a sub-account inside a corporation **they own** (e.g., `SWM-Managed`). Never ask a client to send investment funds to SafranWM.
5. **Read-Only CityRP Link:** Client visits `https://swm-cityrp-backend.swm-cityrp-worker.workers.dev/api/oauth/start` (or clicks **Log in with CityRP** on `/portal/`) and approves the 6 read-only `.get` scopes.
6. **Sync to Portal:** Add the client in your SWM Console, export the **Backup JSON**, open `https://swm-cityrp-backend.swm-cityrp-worker.workers.dev/admin/`, paste your `OWNER_ADMIN_KEY`, and upload the Backup JSON.
   - *Privacy safeguard:* `/api/admin/import` automatically strips `complaints`, `incidents`, and `settings` so internal notes never reach the portal database.
7. **Client Logs In:** Client opens `https://swm-cityrp-backend.swm-cityrp-worker.workers.dev/portal/`, clicks **Log in with CityRP**, and sees only their own accounts, plots, tax estimates, invoices, and documents.

### Monthly Billing (`$1,000/mo + 12% of Net Gains`)
1. At month-end, check the client's net gain above their prior **high-water mark** (HWM) in the SWM Console.
   - If net gain > `$0`: **Invoice = `$1,000` + `12% × net gain`**. Update HWM to the new peak value.
   - If net gain ≤ `$0`: **Invoice = `$1,000`** (`$0` performance fee; HWM stays unchanged).
2. Create the invoice in the SWM Console (status `unpaid`), export Backup JSON, and upload it via `/admin/` so the client sees the invoice in `/portal/`.
3. Client pays the invoice directly to `SafranWM` in game — **never auto-debit**.
4. Mark the invoice `paid` in the Console and re-upload Backup JSON via `/admin/`.

### Syncing Live CityRP Data Back into Your Console
- The Worker automatically refreshes every client's owned corps, sub-accounts, transactions, and plots every **6 hours**.
- To pull fresh live data into your SWM Console, call:
  ```powershell
  Invoke-RestMethod -Uri "https://swm-cityrp-backend.swm-cityrp-worker.workers.dev/api/admin/export-console" `
    -Headers @{ Authorization = "Bearer YOUR_OWNER_ADMIN_KEY" } `
    -OutFile "C:\Users\Alessandro\Documents\safran-wealth-management\data\exports\console-import.json"
  ```
  Then import `console-import.json` into your SWM Console. *(Files in `data/exports/` are git-ignored so client data is never committed.)*

---

## 4. Editing & Previewing the Public Website Locally

To preview `site/` on your PC at any time:
```powershell
python -m http.server 8788 --bind 127.0.0.1 --directory "C:\Users\Alessandro\Documents\safran-wealth-management\site"
```
Then open `http://127.0.0.1:8788/` in your browser.

To redeploy the Cloudflare Worker after any `worker/` or `portal/public/` edit:
```powershell
cd C:\Users\Alessandro\Documents\safran-wealth-management\worker
node --test test/security.test.js test/portal.test.js
& "$env:LOCALAPPDATA\Programs\nodejs\npx.cmd" wrangler deploy
```

---

## 5. Hard Compliance Rules (Never Break These)

1. **Never hold client funds** — funds stay in a client-owned account; we only use `.get` read-only scopes (FSA s.2–3).
2. **Never call SWM a bank** or use "deposit" / "savings account" / "your account with us" (FSA s.3(o)).
3. **Never promise or imply guaranteed returns** — always include *"Investments can lose value, including the money you put in."* (FSA s.20(g)).
4. **Full fee transparency** — `$1,000/month + 12% of net gains` must be disclosed before signing; never raise fees mid-contract without written consent (FSA s.20(d)).
5. **Complaints SLAs** — log same day, written update within **7 days**, final written response within **30 days**, and never block access to the District Court (FSA s.20(k); MCA s.3(e)).
6. **Data breach reporting** — report any client data exposure to the Bank of Azalea and MEA within **24 hours** and notify affected clients (FSA s.21).
7. **Secrets hygiene** — never commit `.env`, `data/exports/`, `crp_...`, `crpoa_...`, or `OWNER_ADMIN_KEY` to Git or paste them in chat.


---

## 6. Visual Process Flowcharts

### A. Client Onboarding Process
```mermaid
flowchart LR
  A["1. Enquiry<br/>Discord: itsallconceptual<br/>/mail Robidemon2"] --> B["2. Disclosures & Fees<br/>$1,000/mo + 12% gains"]
  B --> C["3. Written Agreement<br/>& Risk Questionnaire"]
  C --> D["4. Read-Only CityRP<br/>OAuth (.get scopes)"]
  D --> E["5. Owner Approves in /admin/<br/>Client Logs into /portal/"]
```

### B. Non-Custodial Custody & Data Flow
```mermaid
flowchart LR
  A["Client-Owned Corp<br/>(e.g. SWM-Managed)<br/>100% Client Custody"] -->|"Read-Only .get OAuth<br/>(Revocable Anytime)"| B["SWM Worker + D1<br/>6h Refresh & Reporting"]
  B -->|"Statements & Advice"| C["Client Portal (/portal/)<br/>& Owner Console"]
  C -->|"Client Decides"| D["Client Executes Trades<br/>& Pays Direct Invoice"]
```

### C. Monthly Billing & High-Water Mark Flow
```mermaid
flowchart LR
  A["Month-End Valuation<br/>vs Prior High-Water Mark"] --> B{"Net Gain > $0?"}
  B -->|"Yes"| C["Invoice = $1,000<br/>+ 12% of New Gain<br/>Update HWM"]
  B -->|"No (Flat / Down)"| D["Invoice = $1,000<br/>($0 Performance Fee)<br/>Keep Prior HWM"]
  C --> E["Issued in /admin/ -> Visible in /portal/<br/>Client Pays SafranWM Directly"]
  D --> E
```
