# Safran Wealth Management — Client Portal Design & Stack Proposal (`T-009`)

**Status:** Design & stack proposal only (Phase 2). No portal code will be deployed until the owner chooses a host (see `docs/SPEC.md` §8 & §10).

---

## 1. Hard Compliance & Security Requirements

| Requirement | Legal / Spec Basis | Implementation Rule |
| --- | --- | --- |
| **Strictly read-only** | FSA s.2(b)–(d), s.3(a); SPEC §3 & §8; `SITE_COPY_RULES` #10 | Zero buttons, forms, or endpoints that move, withdraw, send, or transfer money. No CityRP API write tokens anywhere in the portal. |
| **Row-Level Security (RLS)** | FSA s.21; SPEC §2 & §8 | Every database table is protected by database-enforced RLS so an authenticated client can query **only** rows where `client_id` belongs to their own user ID. |
| **"As of" timestamps** | `SITE_COPY_RULES` #10 | Every account balance, holding valuation, and net-worth figure displays its exact `as_of` ISO date (`YYYY-MM-DD`). |
| **Private document storage** | FSA s.21 | Signed agreements and monthly statement PDFs live in a **private** storage bucket served via short-lived signed URLs (never public URLs). |
| **24-hour breach readiness** | FSA s.21; NCCA s.9(m) | Audit logs record logins, PDF downloads, and admin imports so any unauthorized access can be detected and reported to the Bank of Azalea and MEA within 24 hours. |

---

## 2. Host & Stack Options (Free Tiers)

### Option A (Recommended): Supabase + Cloudflare Pages
- **Database & Auth:** **Supabase** (Free tier: 500 MB Postgres, built-in Auth, native Postgres Row-Level Security, private Storage bucket for PDFs).
- **Frontend Host:** **Cloudflare Pages** (Free tier, automatic deploy from `portal/` in GitHub, custom domain + HTTPS).
- **Why Recommended:** Postgres RLS enforces client isolation at the database engine level — even a frontend bug cannot leak another client's rows. Zero server maintenance.
- **Owner Setup Needed:** Create free Supabase and Cloudflare accounts and provide project URL + anon key (service-role key stays only in the owner's local `.env` for imports).

### Option B: Netlify (Netlify DB + Netlify Identity)
- **All-in-one Host:** Netlify hosts the frontend, serverless functions, Postgres (Netlify DB), and user auth (Netlify Identity) in one dashboard.
- **Trade-off:** Row-level isolation is enforced in serverless function middleware rather than native Postgres RLS policies, requiring extra test coverage.

---

## 3. Data Model (Aligned 1:1 with `docs/SPEC.md` §9)

All tables mirror `docs/SPEC.md` §9 verbatim, adding only `auth_user_id uuid` on `clients` to bind login identity to RLS:

- `clients` (`id`, `auth_user_id`, `mc_username`, `discord`, `display_name`, `risk_profile`, `goals`, `status`, `fee_plan_id`, `oauth_read_access`, `created`, `notes`) — *note: internal `notes` column is excluded from the client-visible SQL view.*
- `accounts` (`id`, `client_id`, `corp_name`, `account_name`, `kind`, `owner` CHECK `owner = 'client'`, `balance`, `as_of`)
- `holdings` (`id`, `client_id`, `type`, `ref`, `qty`, `value`, `as_of`)
- `plots` (`id`, `client_id`, `plot_id`, `name`, `borough`, `class`, `area`, `value`, `lien`, `lien_max`, `tenant_id`, `managed`)
- `tenants` (`id`, `plot_id`, `client_id`, `mc_username`, `rent`, `period_days`, `start`, `end`, `deposit`, `rules_posted`, `status`)
- `ledger_entries` (`id`, `client_id`, `date`, `category`, `description`, `amount`, `source`)
- `documents` (`id`, `client_id`, `template`, `version`, `created`, `fields`, `pdf_asset`)
- `invoices` (`id`, `client_id`, `period`, `amount`, `status`, `issued`, `paid_on`)
- `complaints` (`id`, `client_id`, `received`, `summary`, `update_due`, `final_due`, `status`)

Example RLS policy applied to every client table:
```sql
CREATE POLICY client_isolation ON accounts
  FOR SELECT
  USING (
    client_id IN (SELECT id FROM clients WHERE auth_user_id = auth.uid())
  );
```
No `INSERT`, `UPDATE`, or `DELETE` policies are granted to client users on financial tables.

---

## 4. Data Flow (Console / Sync → Portal)

1. Owner runs `sync/` locally (`GET`-only) → writes `data/exports/<YYYY-MM-DD>/<client_id>.json` (git-ignored).
2. Owner imports JSON into the **SWM Console** (Claude), reviews statements, generates monthly PDFs, and exports a sanitized client bundle.
3. Owner runs a local publish script (using the Supabase service-role key from `.env`) to upsert the client's updated rows and upload new PDF statements to the private bucket.
4. Client logs into the portal and views only their own data and PDFs.

---

## 5. Planned Portal Screens (Read-Only)

1. **Overview:** Total net worth (`as of YYYY-MM-DD`), cash in client-owned accounts, real estate value, recent ledger activity, and custody reminder (*"We never hold your money"*).
2. **Accounts & Holdings:** Client-owned corp sub-accounts, shares, and other holdings with `as of` dates.
3. **Income & Expense Ledger:** Filterable monthly/quarterly table matching the Console ledger.
4. **Plots & Tenants:** Client's plots, borough/class/area, lien status, active tenants, lease end dates, and posted-rules status.
5. **Statements & Documents:** Downloadable PDFs (Client Agreement, Fee Schedule, Investment Policy Statement, monthly statements).
6. **Invoices:** View-only list of issued/paid invoices (instructions to pay manually in game; zero payment buttons).
7. **Complaints & Privacy:** View status of any filed complaint (7-day update due, 30-day final due) and one-click "Request copy of my data" contact instructions (FSA s.21).

---

## 6. Decision Needed from Owner (`T-010`)
- Confirm **Option A (Supabase + Cloudflare Pages)** or **Option B (Netlify)**.
- Confirm whether clients log in via email/magic-link or Discord OAuth (Supabase supports both natively).
