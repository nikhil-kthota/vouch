// Invoice operations shared by the API routes (and the sample-runner script).

import { randomUUID } from 'node:crypto';
import { db } from './db.js';
import { runChecks, historyRecord, DEFAULT_SETTINGS, get } from '../checks.js';
import { normalizeModelOutput, EditedFields } from '../extraction.js';
import { extractWithGemini, modelName } from './gemini.js';
import { REGION_CODES, getRegion } from '../regions.js';
import { parseInvoiceDate } from '../normalize.js';

const nowIso = () => new Date().toISOString();
const J = (s, fallback = null) => {
  try { return s ? JSON.parse(s) : fallback; } catch { return fallback; }
};

// ---------- settings ----------

export async function getSettings() {
  const c = await db();
  const r = await c.execute(`SELECT value FROM settings WHERE key = 'checks'`);
  const saved = J(r.rows[0]?.value, {});
  return {
    ...DEFAULT_SETTINGS,
    defaultRegion: 'UK',
    ...saved,
    approvalLimits: { ...DEFAULT_SETTINGS.approvalLimits, ...(saved.approvalLimits || {}) },
  };
}

export async function saveSettings(input) {
  const cur = await getSettings();
  const clamp = (n, lo, hi, d) => (Number.isFinite(+n) ? Math.min(hi, Math.max(lo, +n)) : d);
  const next = {
    defaultRegion: REGION_CODES.includes(input.defaultRegion) ? input.defaultRegion : cur.defaultRegion,
    confidenceThreshold: clamp(input.confidenceThreshold, 0.5, 0.99, cur.confidenceThreshold),
    duplicateWindowDays: Math.round(clamp(input.duplicateWindowDays, 1, 365, cur.duplicateWindowDays)),
    staleAfterDays: Math.round(clamp(input.staleAfterDays, 30, 3650, cur.staleAfterDays)),
    approvalLimits: Object.fromEntries(REGION_CODES.map((r) => [r, clamp(input.approvalLimits?.[r], 0, 1e12, cur.approvalLimits[r])])),
  };
  const c = await db();
  await c.execute({ sql: `INSERT INTO settings(key, value) VALUES('checks', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, args: [JSON.stringify(next)] });
  return next;
}

// ---------- history used for duplicate checks ----------

async function loadHistory(c) {
  const r = await c.execute(
    `SELECT id, created_at, decision, vendor_name, vendor_key, invoice_number, invoice_number_key, invoice_date, total, currency, bank_fingerprint, file_hash
     FROM invoices ORDER BY created_at DESC LIMIT 5000`,
  );
  return r.rows.map((x) => ({
    id: x.id, createdAt: x.created_at, decision: x.decision, vendorName: x.vendor_name, vendorKey: x.vendor_key,
    invoiceNumber: x.invoice_number, invoiceNumberKey: x.invoice_number_key, invoiceDate: x.invoice_date,
    total: x.total, currency: x.currency, bankFingerprint: x.bank_fingerprint, fileHash: x.file_hash,
  }));
}

function rowToInvoice(x) {
  return {
    id: x.id,
    createdAt: x.created_at,
    updatedAt: x.updated_at,
    fileName: x.file_name,
    fileHash: x.file_hash,
    mimeType: x.mime_type,
    region: x.region,
    verdict: x.verdict,
    decision: x.decision,
    decisionNote: x.decision_note,
    decidedBy: x.decided_by,
    decidedAt: x.decided_at,
    vendorName: x.vendor_name,
    invoiceNumber: x.invoice_number,
    invoiceDate: x.invoice_date,
    total: x.total,
    currency: x.currency,
    model: x.model,
    extractionMs: x.extraction_ms,
  };
}

async function logEvent(c, invoiceId, actor, action, detail) {
  await c.execute({
    sql: `INSERT INTO events(invoice_id, at, actor, action, detail) VALUES (?, ?, ?, ?, ?)`,
    args: [invoiceId, nowIso(), actor || 'Clerk', action, detail ? JSON.stringify(detail) : null],
  });
}

// ---------- operations ----------

export async function extractInvoice({ base64, mimeType, fileName, fileHash, region, actor }) {
  const started = Date.now();
  const { raw, model } = await extractWithGemini({ base64, mimeType, region });
  return ingestExtraction({ raw, model, ms: Date.now() - started, mimeType, fileName, fileHash, region, actor });
}

/** Normalize a model answer, run every check against history, store it. Separate from the
 *  model call so the evaluation script can replay recorded answers. */
export async function ingestExtraction({ raw, model, ms, mimeType, fileName, fileHash, region, actor }) {
  const c = await db();
  const settings = await getSettings();
  const { fields, meta } = normalizeModelOutput(raw, region);

  const history = await loadHistory(c);
  const result = runChecks(fields, meta, { region, settings, history, fileHash });
  const id = randomUUID();
  const h = historyRecord(fields);
  const ts = nowIso();

  await c.execute({
    sql: `INSERT INTO invoices (id, created_at, updated_at, file_name, file_hash, mime_type, region, verdict, decision,
            vendor_name, vendor_key, invoice_number, invoice_number_key, invoice_date, total, currency, bank_fingerprint,
            fields, meta, original, checks, model, extraction_ms)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id, ts, ts, fileName || null, fileHash || null, mimeType, region, result.verdict,
      h.vendorName, h.vendorKey, h.invoiceNumber, h.invoiceNumberKey, h.invoiceDate, h.total, h.currency, h.bankFingerprint,
      JSON.stringify(fields), JSON.stringify(meta), JSON.stringify(fields), JSON.stringify(result), model, ms,
    ],
  });
  await logEvent(c, id, 'Vouch', 'extracted', { model, ms, verdict: result.verdict, stops: result.summary.stops, warns: result.summary.warns });
  await logEvent(c, id, actor, 'uploaded', { fileName });
  return getInvoice(id);
}

export async function getInvoice(id) {
  const c = await db();
  const r = await c.execute({ sql: `SELECT * FROM invoices WHERE id = ?`, args: [id] });
  if (!r.rows.length) return null;
  const x = r.rows[0];
  const ev = await c.execute({ sql: `SELECT at, actor, action, detail FROM events WHERE invoice_id = ? ORDER BY id DESC`, args: [id] });
  const result = J(x.checks, { checks: [], summary: {} });
  const relatedIds = [...new Set(result.checks.flatMap((ch) => ch.related || []))];
  let related = [];
  if (relatedIds.length) {
    const rr = await c.execute({ sql: `SELECT * FROM invoices WHERE id IN (${relatedIds.map(() => '?').join(',')})`, args: relatedIds });
    related = rr.rows.map(rowToInvoice);
  }
  return {
    ...rowToInvoice(x),
    fields: J(x.fields, {}),
    meta: J(x.meta, {}),
    original: J(x.original, {}),
    result,
    events: ev.rows.map((e) => ({ at: e.at, actor: e.actor, action: e.action, detail: J(e.detail) })),
    related,
  };
}

export async function listInvoices({ verdict, decision, q, limit = 500 } = {}) {
  const c = await db();
  const where = [];
  const args = [];
  if (verdict) { where.push('verdict = ?'); args.push(verdict); }
  if (decision) { where.push('decision = ?'); args.push(decision); }
  if (q) {
    where.push('(LOWER(vendor_name) LIKE ? OR LOWER(invoice_number) LIKE ? OR LOWER(file_name) LIKE ?)');
    const like = `%${String(q).toLowerCase()}%`;
    args.push(like, like, like);
  }
  const r = await c.execute({
    sql: `SELECT * FROM invoices ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT ?`,
    args: [...args, Math.min(+limit || 500, 2000)],
  });
  return r.rows.map((x) => {
    const res = J(x.checks, { summary: {}, checks: [] });
    return { ...rowToInvoice(x), stops: res.summary.stops || 0, warns: res.summary.warns || 0, topIssue: res.checks.find((ch) => ch.severity !== 'pass')?.title || null };
  });
}

const flatten = (obj, prefix = '') =>
  Object.entries(obj || {}).flatMap(([k, v]) => {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) return flatten(v, p);
    return [[p, v]];
  });

/** Clerk edits fields → validate, mark edited fields, re-run every check, log a diff. */
export async function updateFields(id, rawFields, actor) {
  const c = await db();
  const cur = await getInvoice(id);
  if (!cur) return null;
  if (cur.decision !== 'pending') throw Object.assign(new Error('Decided invoices are locked. Reopen it first.'), { status: 409 });
  const parsed = EditedFields.safeParse(rawFields);
  if (!parsed.success) throw Object.assign(new Error('Some edited values are not valid: ' + parsed.error.issues.map((i) => i.path.join('.')).join(', ')), { status: 400 });
  const fields = { ...cur.fields, ...parsed.data };

  // Which fields changed? Mark them edited so low-confidence/ambiguity flags clear.
  const before = Object.fromEntries(flatten({ ...cur.fields, lineItems: undefined, taxLines: undefined, flags: undefined }));
  const after = Object.fromEntries(flatten({ ...fields, lineItems: undefined, taxLines: undefined, flags: undefined }));
  const changes = Object.keys({ ...before, ...after })
    .filter((k) => (before[k] ?? null) !== (after[k] ?? null))
    .map((k) => ({ field: k, from: before[k] ?? null, to: after[k] ?? null }));
  const strip = (l) => JSON.stringify({ ...l, confidence: undefined, source: undefined });
  const lineChanges = [];
  const maxLines = Math.max(cur.fields.lineItems?.length || 0, fields.lineItems?.length || 0);
  for (let i = 0; i < maxLines; i++) {
    const a = cur.fields.lineItems?.[i];
    const b = fields.lineItems?.[i];
    if (!a || !b || strip(a) !== strip(b)) lineChanges.push(i);
  }
  if (JSON.stringify(cur.fields.taxLines) !== JSON.stringify(fields.taxLines)) changes.push({ field: 'taxLines', from: null, to: null });
  if (JSON.stringify(cur.fields.flags) !== JSON.stringify(fields.flags)) changes.push({ field: 'flags', from: (cur.fields.flags || []).map((f) => f.type).join(', '), to: (fields.flags || []).map((f) => f.type).join(', ') });
  lineChanges.forEach((i) => changes.push({ field: `lineItems.${i}`, from: null, to: null }));
  if (!changes.length) return cur;

  const meta = { ...cur.meta };
  for (const ch of changes) meta[ch.field] = { ...(meta[ch.field] || {}), edited: true };
  // Edited line items are now clerk-confirmed.
  fields.lineItems = (fields.lineItems || []).map((l, i) => (lineChanges.includes(i) ? { ...l, confidence: 1 } : l));

  const settings = await getSettings();
  const history = await loadHistory(c);
  const result = runChecks(fields, meta, { region: cur.region, settings, history, fileHash: cur.fileHash, selfId: id });
  const h = historyRecord(fields);
  await c.execute({
    sql: `UPDATE invoices SET updated_at = ?, verdict = ?, vendor_name = ?, vendor_key = ?, invoice_number = ?, invoice_number_key = ?,
            invoice_date = ?, total = ?, currency = ?, bank_fingerprint = ?, fields = ?, meta = ?, checks = ? WHERE id = ?`,
    args: [nowIso(), result.verdict, h.vendorName, h.vendorKey, h.invoiceNumber, h.invoiceNumberKey, h.invoiceDate, h.total, h.currency, h.bankFingerprint,
      JSON.stringify(fields), JSON.stringify(meta), JSON.stringify(result), id],
  });
  await logEvent(c, id, actor, 'edited', {
    changes: changes.map((ch) => ({ ...ch, label: ch.field })),
    verdictBefore: cur.verdict,
    verdictAfter: result.verdict,
  });
  return getInvoice(id);
}

export async function changeRegion(id, region, actor) {
  if (!REGION_CODES.includes(region)) throw Object.assign(new Error('Unknown region'), { status: 400 });
  const c = await db();
  const cur = await getInvoice(id);
  if (!cur) return null;
  // Dates were interpreted with the old region's day/month order. Re-read any the clerk hasn't fixed.
  const fields = { ...cur.fields };
  const meta = { ...cur.meta };
  const order = getRegion(region).dateOrder;
  for (const path of ['invoiceDate', 'dueDate']) {
    const m = meta[path];
    if (m?.raw && !m.edited) {
      const p = parseInvoiceDate(m.raw, order);
      if (p) {
        fields[path] = p.iso;
        meta[path] = { ...m, interpreted: p.iso, ambiguous: p.ambiguous, alternative: p.alternative };
      }
    }
  }
  const settings = await getSettings();
  const history = await loadHistory(c);
  const result = runChecks(fields, meta, { region, settings, history, fileHash: cur.fileHash, selfId: id });
  const h = historyRecord(fields);
  await c.execute({
    sql: `UPDATE invoices SET region = ?, verdict = ?, checks = ?, fields = ?, meta = ?, invoice_date = ?, updated_at = ? WHERE id = ?`,
    args: [region, result.verdict, JSON.stringify(result), JSON.stringify(fields), JSON.stringify(meta), h.invoiceDate, nowIso(), id],
  });
  await logEvent(c, id, actor, 'region', { from: cur.region, to: region });
  return getInvoice(id);
}

/** Approve / hold / reject. Overriding a "Do not pay" verdict requires a written reason. */
export async function decide(id, { decision, note, actor }) {
  if (!['approved', 'rejected', 'escalated', 'pending'].includes(decision)) throw Object.assign(new Error('Unknown decision'), { status: 400 });
  const c = await db();
  const cur = await getInvoice(id);
  if (!cur) return null;
  const trimmed = String(note || '').trim().slice(0, 1000);
  if (decision === 'approved' && cur.verdict === 'blocked' && trimmed.length < 10) {
    throw Object.assign(new Error('This invoice failed a blocking check. Write a reason (at least 10 characters) to override.'), { status: 422 });
  }
  if ((decision === 'rejected' || decision === 'escalated') && !trimmed) {
    throw Object.assign(new Error('Add a short note so the next person knows why.'), { status: 422 });
  }
  await c.execute({
    sql: `UPDATE invoices SET decision = ?, decision_note = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?`,
    args: [decision, decision === 'pending' ? null : trimmed || null, decision === 'pending' ? null : actor || 'Clerk', decision === 'pending' ? null : nowIso(), nowIso(), id],
  });
  await logEvent(c, id, actor, decision === 'pending' ? 'reopened' : decision, { note: trimmed || null, verdict: cur.verdict, override: decision === 'approved' && cur.verdict !== 'ready' });
  return getInvoice(id);
}

export async function deleteInvoice(id) {
  const c = await db();
  await c.batch([{ sql: `DELETE FROM events WHERE invoice_id = ?`, args: [id] }, { sql: `DELETE FROM invoices WHERE id = ?`, args: [id] }], 'write');
}

export async function deleteAll() {
  const c = await db();
  await c.batch([`DELETE FROM events`, `DELETE FROM invoices`], 'write');
}

export async function listVendors() {
  const c = await db();
  const r = await c.execute(`SELECT id, created_at, vendor_name, vendor_key, total, currency, verdict, decision, bank_fingerprint, fields FROM invoices WHERE vendor_key IS NOT NULL AND vendor_key != '' ORDER BY created_at ASC`);
  const map = new Map();
  for (const x of r.rows) {
    const f = J(x.fields, {});
    const v = map.get(x.vendor_key) || { key: x.vendor_key, names: new Set(), invoices: 0, totals: {}, approved: 0, blocked: 0, taxId: null, banks: [], lastSeen: null, firstSeen: x.created_at, address: null };
    v.names.add(x.vendor_name);
    v.invoices++;
    if (x.total != null) v.totals[x.currency || '—'] = (v.totals[x.currency || '—'] || 0) + x.total;
    if (x.decision === 'approved') v.approved++;
    if (x.verdict === 'blocked') v.blocked++;
    v.taxId = f.vendor?.taxId || v.taxId;
    v.address = f.vendor?.address || v.address;
    v.email = f.vendor?.email || v.email;
    if (x.bank_fingerprint && !v.banks.some((b) => b.fingerprint === x.bank_fingerprint)) {
      v.banks.push({ fingerprint: x.bank_fingerprint, accountNumber: get(f, 'bank.accountNumber'), routingCode: get(f, 'bank.routingCode'), iban: get(f, 'bank.iban'), firstSeen: x.created_at, invoiceId: x.id });
    }
    v.lastSeen = x.created_at;
    map.set(x.vendor_key, v);
  }
  return [...map.values()]
    .map((v) => ({ ...v, names: [...v.names].filter(Boolean), name: [...v.names].filter(Boolean).at(-1) }))
    .sort((a, b) => (b.lastSeen || '').localeCompare(a.lastSeen || ''));
}

export async function stats() {
  const c = await db();
  const r = await c.execute(`SELECT verdict, decision, total, currency, checks, created_at FROM invoices`);
  const out = { total: r.rows.length, byVerdict: { ready: 0, review: 0, blocked: 0 }, byDecision: { pending: 0, approved: 0, rejected: 0, escalated: 0 }, duplicatesCaught: 0, duplicateValue: {}, approvedValue: {}, last7: [] };
  const days = {};
  for (const x of r.rows) {
    out.byVerdict[x.verdict] = (out.byVerdict[x.verdict] || 0) + 1;
    out.byDecision[x.decision] = (out.byDecision[x.decision] || 0) + 1;
    const res = J(x.checks, { checks: [] });
    if (res.checks.some((ch) => ch.severity === 'stop' && /^(dup|fraud)\./.test(ch.id))) {
      out.duplicatesCaught++;
      if (x.total != null) out.duplicateValue[x.currency || '—'] = (out.duplicateValue[x.currency || '—'] || 0) + x.total;
    }
    if (x.decision === 'approved' && x.total != null) out.approvedValue[x.currency || '—'] = (out.approvedValue[x.currency || '—'] || 0) + x.total;
    const d = String(x.created_at).slice(0, 10);
    days[d] = days[d] || { ready: 0, review: 0, blocked: 0 };
    days[d][x.verdict]++;
  }
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    out.last7.push({ day: d, ...(days[d] || { ready: 0, review: 0, blocked: 0 }) });
  }
  return out;
}

export { modelName };
