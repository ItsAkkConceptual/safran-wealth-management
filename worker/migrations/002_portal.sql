-- Migration 002: Client Portal tables & columns (portal/API_CONTRACT.md, T-020)

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  created TEXT NOT NULL,
  expires TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  plot_id TEXT,
  mc_username TEXT,
  rent REAL DEFAULT 0,
  period_days REAL DEFAULT 7,
  start TEXT,
  "end" TEXT,
  paid_through TEXT,
  status TEXT
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  template TEXT NOT NULL,
  title TEXT NOT NULL,
  created TEXT NOT NULL,
  fields_json TEXT NOT NULL DEFAULT '{}'
);

ALTER TABLE plots ADD COLUMN distance REAL DEFAULT 0;
ALTER TABLE ledger_entries ADD COLUMN type TEXT;
ALTER TABLE invoices ADD COLUMN description TEXT;
