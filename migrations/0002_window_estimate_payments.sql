-- Isolated quote-payment records. Legacy mirror/order tables remain unchanged.
CREATE TABLE IF NOT EXISTS wm_payment_estimates (
  id TEXT PRIMARY KEY,
  quote_number TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  total_paise INTEGER NOT NULL CHECK (total_paise >= 100),
  advance_paise INTEGER NOT NULL CHECK (advance_paise >= 0 AND advance_paise <= total_paise),
  customer_email TEXT NOT NULL,
  merchant_email TEXT NOT NULL,
  pdf_key TEXT NOT NULL,
  pdf_sha256 TEXT NOT NULL,
  UNIQUE (quote_number, version)
);
CREATE TABLE IF NOT EXISTS wm_estimate_payment_links (
  id TEXT PRIMARY KEY,
  estimate_id TEXT NOT NULL REFERENCES wm_payment_estimates(id),
  reference_id TEXT NOT NULL UNIQUE,
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 100),
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','captured','cancelled'))
);
CREATE UNIQUE INDEX IF NOT EXISTS wm_estimate_one_open_link ON wm_estimate_payment_links(estimate_id) WHERE state='open';
CREATE TABLE IF NOT EXISTS wm_estimate_captures (
  payment_id TEXT PRIMARY KEY,
  link_id TEXT NOT NULL UNIQUE REFERENCES wm_estimate_payment_links(id),
  estimate_id TEXT NOT NULL REFERENCES wm_payment_estimates(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 100),
  captured_at INTEGER NOT NULL,
  cumulative_paise INTEGER NOT NULL,
  remaining_paise INTEGER NOT NULL CHECK (remaining_paise >= 0),
  advance_due_paise INTEGER NOT NULL CHECK (advance_due_paise >= 0)
);
CREATE INDEX IF NOT EXISTS wm_estimate_captures_by_estimate ON wm_estimate_captures(estimate_id);
CREATE TABLE IF NOT EXISTS wm_estimate_document_jobs (
  id TEXT PRIMARY KEY,
  estimate_id TEXT NOT NULL REFERENCES wm_payment_estimates(id),
  payment_id TEXT REFERENCES wm_estimate_captures(payment_id),
  audience TEXT NOT NULL CHECK (audience IN ('customer','merchant')),
  recipient TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sent'))
);
CREATE TRIGGER IF NOT EXISTS wm_estimate_capture_jobs AFTER INSERT ON wm_estimate_captures
BEGIN
  UPDATE wm_estimate_payment_links SET state='captured' WHERE id=NEW.link_id AND state='open';
  INSERT INTO wm_estimate_document_jobs (id,estimate_id,payment_id,audience,recipient)
  SELECT NEW.payment_id||':customer',id,NEW.payment_id,'customer',customer_email
    FROM wm_payment_estimates WHERE id=NEW.estimate_id;
  INSERT INTO wm_estimate_document_jobs (id,estimate_id,payment_id,audience,recipient)
  SELECT NEW.payment_id||':merchant',id,NEW.payment_id,'merchant',merchant_email
    FROM wm_payment_estimates WHERE id=NEW.estimate_id;
END;
