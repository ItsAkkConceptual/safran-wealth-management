-- Safran Wealth Management — Cloudflare D1 Schema (Aligned 1:1 with docs/SPEC.md §9 & §11)
-- Security: OAuth tokens are stored ONLY as AES-256-GCM ciphertext (never plaintext).
-- Custody: Account.owner is constrained to 'client' (FSA s.2(b)-(d), s.3(a)).

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  mc_uuid TEXT UNIQUE NOT NULL,
  mc_username TEXT NOT NULL,
  discord TEXT,
  display_name TEXT,
  risk_profile TEXT,
  goals TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'inactive', 'closed')),
  fee_plan_id TEXT,
  oauth_read_access INTEGER NOT NULL DEFAULT 0,
  created TEXT NOT NULL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS oauth_tokens (
  client_id TEXT PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE,
  mc_uuid TEXT NOT NULL,
  scopes TEXT NOT NULL,
  ciphertext_b64 TEXT NOT NULL,
  iv_b64 TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  corp_name TEXT NOT NULL,
  account_name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('corp-sub', 'personal', 'corp-main')),
  owner TEXT NOT NULL DEFAULT 'client' CHECK (owner = 'client'),
  balance REAL NOT NULL DEFAULT 0,
  as_of TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS holdings (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('shares', 'other')),
  ref TEXT NOT NULL,
  qty REAL NOT NULL DEFAULT 0,
  value REAL NOT NULL DEFAULT 0,
  as_of TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plots (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  plot_id TEXT NOT NULL,
  name TEXT NOT NULL,
  borough TEXT,
  class TEXT,
  area REAL DEFAULT 0,
  value REAL DEFAULT 0,
  lien INTEGER NOT NULL DEFAULT 0,
  lien_max REAL DEFAULT 0,
  tenant_id TEXT,
  managed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  amount REAL NOT NULL,
  source TEXT NOT NULL DEFAULT 'cityrp-sync'
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid')),
  issued TEXT NOT NULL,
  paid_on TEXT
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT
);

CREATE TABLE IF NOT EXISTS sync_errors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT NOT NULL,
  client_id TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  http_status INTEGER NOT NULL,
  message TEXT
);
