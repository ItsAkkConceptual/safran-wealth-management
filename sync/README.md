# Safran Wealth Management — Read-Only CityRP Sync (`sync/`)

Node 20+ zero-dependency script that reads client balances, sub-accounts, transactions, and plots from the CityRP API and exports JSON matching `docs/SPEC.md` §9 for import into the SWM Console.

## Hard Read-Only Guarantee (FSA s.2(b)–(d), s.3(a); SPEC §3 & §8)
- **Method guard:** Any non-`GET` HTTP method (`POST`, `PATCH`, `PUT`, `DELETE`) throws `ReadOnlyViolationError` before any network call.
- **Path allowlist:** Only explicitly allowlisted `GET` paths in `sync/client.js` (`ALLOWED_GET_PATHS`) can be requested. All money-moving and write paths (`/corp/pay`, `/corp/send`, `/corp/b2b`, `/corp/accounts/withdraw`, etc.) and path-traversal attempts are unconditionally rejected.
- **Privacy & Credentials:** The live sync run reads the owner's `.env` token for **GET calls only** (never committed), and all client exports stay inside git-ignored `data/exports/<YYYY-MM-DD>/<client_id>.json` (FSA s.21).
- **No Double Counting:** Cash balances live in `accounts` and real estate lives in `plots`; `holdings` is reserved exclusively for shares and other non-cash/non-plot assets.

## Commands
```bash
# Run unit tests proving writes are refused and SPEC §9 transform is valid
node --test sync/readonly.test.js

# Dry-run against your own linked account (.env)
node sync/index.js --client-id self --dry-run

# Export a client's read-only snapshot to data/exports/<date>/<client_id>.json
node sync/index.js --client-id cl-001 --owner <mc_username> --corp <corp_name>
```
