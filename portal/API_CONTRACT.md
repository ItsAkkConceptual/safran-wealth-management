# Client portal: API contract (Claude front end ⇄ Antigravity Worker)

The portal front end (`portal/public/`, written by Claude) only calls the endpoints
below. The Worker (Antigravity) implements them. **Every `/api/me/*` endpoint returns
only the logged-in client's rows.** The client id always comes from the session, never
from the request. All endpoints are read-only. Nothing here can move money.

## Sessions
- `GET /api/oauth/start?mode=login`: same CityRP OAuth (read scopes) as sign-up. On
  callback, if the Minecraft UUID matches a client, set the session cookie and redirect
  to `/portal/`. If it matches none, run the normal sign-up path (pending application).
- Session cookie: `swm_session`, random 32 bytes, **HttpOnly; Secure; SameSite=Lax;
  Path=/**, 7-day expiry. Store only its **SHA-256 hash** in `sessions`.
- `POST /api/logout`: deletes the session and clears the cookie, then returns `{ok:true}`.
- No session (or an expired one): every `/api/me*` returns **401** `{error:"login_required"}`.

## Endpoints (all GET, JSON)
| Path | Returns |
| --- | --- |
| `/api/me` | `{client:{display_name, mc_username, status, risk_profile, goals, oauth_read_access, created}, firm:{name, owner, contact}, as_of}` |
| `/api/me/accounts` | `{accounts:[{id, corp_name, account_name, kind, balance, as_of}]}` |
| `/api/me/holdings` | `{holdings:[{id, type, ref, qty, value, as_of}]}` (shares/other only) |
| `/api/me/plots` | `{plots:[{id, plot_id, name, borough, class, area, distance, value, lien, managed}], tenants:[{id, plot_id, mc_username, rent, period_days, start, end, paid_through, status}]}` |
| `/api/me/ledger?months=6` | `{entries:[{id, date, category, description, amount, type}]}`: `type` is `income` or `expense`, `amount` always positive |
| `/api/me/invoices` | `{invoices:[{id, period, description, amount, status, issued, paid_on}]}` |
| `/api/me/documents` | `{documents:[{id, template, title, created, fields}]}`: `fields` is the JSON the console saved, so the portal can rebuild the same PDF |

Dates are `YYYY-MM-DD`. Money values are plain numbers.

## Getting the owner's data in (console → D1)
The console can't call the Worker, so:
- `POST /api/admin/import` with `Authorization: Bearer <OWNER_ADMIN_KEY>` and the
  console's **Backup JSON** as the body (`clients, accounts, holdings, plots, tenants,
  ledger, docs, invoices`). Upsert by `id`. Console client ids are kept. Match clients
  to D1 clients by `mc_username` (case-insensitive), and set `mc_uuid` from D1 where it
  exists. Never import `complaints`, `incidents` or `settings` into client-visible tables.
- `GET /admin/`: a tiny owner page (asks for the admin key, kept only in
  sessionStorage) with a file picker that posts the backup to `/api/admin/import`.

## Schema additions (D1)
```sql
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE, created TEXT NOT NULL, expires TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tenants (id TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE, plot_id TEXT, mc_username TEXT, rent REAL DEFAULT 0, period_days REAL DEFAULT 7, start TEXT, "end" TEXT, paid_through TEXT, status TEXT);
CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE, template TEXT NOT NULL, title TEXT NOT NULL, created TEXT NOT NULL, fields_json TEXT NOT NULL DEFAULT '{}');
ALTER TABLE plots ADD COLUMN distance REAL DEFAULT 0;
ALTER TABLE ledger_entries ADD COLUMN type TEXT;
ALTER TABLE invoices ADD COLUMN description TEXT;
```
(Claude applies these to the live `swm-db` once Antigravity confirms them.)

## Serving
Serve `portal/public/` at `/portal/` from the same Worker (Workers static assets), so
cookies are same-origin. Headers on `/portal/*`: `Content-Security-Policy: default-src
'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline'
https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:;
connect-src 'self'; frame-ancestors 'none'`.
