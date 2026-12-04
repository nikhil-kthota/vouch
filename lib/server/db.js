// Storage. libSQL (SQLite) everywhere:
//  - Turso (hosted, free tier) when TURSO_DATABASE_URL is set: persistent, used in production.
//  - A local SQLite file in ./data during development.
//  - /tmp on Vercel when no Turso is configured: works, but resets on cold start (flagged in the UI).
// Only extracted data, a file hash and an audit log are stored. The uploaded file itself never is.

import { createClient } from '@libsql/client';

let client;
let ready;

export function storageInfo() {
  if (process.env.VOUCH_DB_URL) return { kind: 'custom', persistent: true }; // used by scripts/run-samples.js
  if (process.env.TURSO_DATABASE_URL) return { kind: 'turso', persistent: true };
  if (process.env.VERCEL) return { kind: 'ephemeral', persistent: false };
  return { kind: 'local', persistent: true };
}

function getClient() {
  if (client) return client;
  const info = storageInfo();
  if (info.kind === 'custom') {
    client = createClient({ url: process.env.VOUCH_DB_URL });
  } else if (info.kind === 'turso') {
    client = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
  } else if (info.kind === 'ephemeral') {
    client = createClient({ url: 'file:/tmp/vouch.db' });
  } else {
    client = createClient({ url: 'file:data/vouch.db' });
  }
  return client;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    file_name TEXT,
    file_hash TEXT,
    mime_type TEXT,
    region TEXT NOT NULL,
    verdict TEXT NOT NULL,
    decision TEXT NOT NULL DEFAULT 'pending',
    decision_note TEXT,
    decided_by TEXT,
    decided_at TEXT,
    vendor_name TEXT,
    vendor_key TEXT,
    invoice_number TEXT,
    invoice_number_key TEXT,
    invoice_date TEXT,
    total REAL,
    currency TEXT,
    bank_fingerprint TEXT,
    fields TEXT NOT NULL,
    meta TEXT NOT NULL,
    original TEXT NOT NULL,
    checks TEXT NOT NULL,
    model TEXT,
    extraction_ms INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_inv_vendor ON invoices(vendor_key)`,
  `CREATE INDEX IF NOT EXISTS idx_inv_hash ON invoices(file_hash)`,
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id TEXT NOT NULL,
    at TEXT NOT NULL,
    actor TEXT,
    action TEXT NOT NULL,
    detail TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ev_inv ON events(invoice_id)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
];

export async function db() {
  const c = getClient();
  if (!ready) {
    ready = (async () => {
      if (storageInfo().kind === 'local') {
        const fs = await import('node:fs');
        fs.mkdirSync('data', { recursive: true });
      }
      await c.batch(SCHEMA, 'write');
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  await ready;
  return c;
}
