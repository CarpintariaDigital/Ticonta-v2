-- Migração 0001: Esquema de Licenciamento, Clientes, Pagamentos e Auditoria (TiConta v2)
-- Regras: Dinheiro sempre em inteiros de centavos (MZN * 100); datas em texto ISO-8601 UTC.

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  nuit TEXT,
  phone TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS installations (
  id TEXT PRIMARY KEY,
  installation_id TEXT UNIQUE NOT NULL,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  platform TEXT,
  app_version TEXT,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked'))
);

CREATE TABLE IF NOT EXISTS modules_catalog (
  module_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_month_cents INTEGER NOT NULL CHECK (price_month_cents >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS licenses (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  issued_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('paid', 'trial', 'revoked', 'superseded')),
  token TEXT NOT NULL,
  modules_json TEXT NOT NULL,
  installation_id TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  license_id TEXT REFERENCES licenses(id) ON DELETE SET NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'MZN',
  method TEXT NOT NULL CHECK (method IN ('mpesa', 'emola', 'dinheiro', 'banco', 'outro')),
  reference TEXT,
  paid_at TEXT NOT NULL,
  months INTEGER NOT NULL DEFAULT 1 CHECK (months >= 0),
  note TEXT
);

CREATE TABLE IF NOT EXISTS module_requests (
  id TEXT PRIMARY KEY,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  installation_id TEXT NOT NULL,
  modules_json TEXT NOT NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  details_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_customers_code ON customers(code);
CREATE INDEX IF NOT EXISTS idx_installations_inst_id ON installations(installation_id);
CREATE INDEX IF NOT EXISTS idx_installations_customer ON installations(customer_id);
CREATE INDEX IF NOT EXISTS idx_licenses_customer_status ON licenses(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_customer_paid ON payments(customer_id, paid_at);
CREATE INDEX IF NOT EXISTS idx_module_requests_status ON module_requests(status, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_log_at ON audit_log(at);
