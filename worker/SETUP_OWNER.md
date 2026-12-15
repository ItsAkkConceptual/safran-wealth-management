# Owner Setup Guide — Cloudflare Worker & CityRP OAuth (`T-013`)

Everything in `worker/` is tested locally and enforces strict read-only `.get` scopes and AES-256-GCM token encryption. To go live (free tier):

## 1. Create Free Cloudflare Account & D1 Database
1. Sign up at https://dash.cloudflare.com/sign-up (free tier).
2. Install Wrangler (`npm i -g wrangler`) and run `wrangler login`.
3. Create the D1 database and apply `schema.sql`:
   ```bash
   cd worker
   wrangler d1 create swm-db
   # Paste the returned database_id into worker/wrangler.toml
   wrangler d1 execute swm-db --remote --file=./schema.sql
   ```

## 2. Set Host Secrets (Never Put in Git)
```bash
wrangler secret put CITYRP_APP_TOKEN      # Your crp_... token
wrangler secret put CITYRP_OWNER_UUID     # d572050b-f8a3-42a7-a980-380b167e267a
wrangler secret put TOKEN_ENCRYPTION_KEY  # Generate: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
wrangler secret put OWNER_ADMIN_KEY       # Generate: node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

## 3. Deploy & Set CityRP Redirect URI
1. Run `wrangler deploy` — note the live Worker URL (`https://swm-cityrp-backend.<subdomain>.workers.dev`).
2. Update `CITYRP_REDIRECT_URI` in `worker/wrangler.toml` to `<worker-url>/api/oauth/callback` and re-deploy.
3. Open **CityRP Developer Dashboard → Applications → App `1572093847784128562`** and add `<worker-url>/api/oauth/callback` as the Redirect URI.
4. Confirm the exact read-only `.get` scope names shown in the CityRP Application URL builder match `REQUESTED_SCOPES` in `wrangler.toml`.

## 4. InvoiceWatcherDO Status (Not Active Yet)
- `InvoiceWatcherDO` (`worker/src/invoiceWatcher.js`) is currently a **scaffolded stub (not active yet)** — no live WebSocket is connected yet, so invoices are still marked paid manually in the SWM Console until Phase 2B wires the read-only WebSocket listener.
