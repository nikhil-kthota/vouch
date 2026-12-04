// Run every test invoice through the real pipeline (Gemini + checks + duplicate history) and
// compare against the ground truth in samples/expected.json.
//
//   npm run eval            call Gemini for each sample, cache raw answers
//   npm run eval -- --replay  re-run checks on cached answers (no API calls)
//
// Uses its own database (data/eval.db), fresh each run, so samples are checked in order
// and duplicates are detected exactly as they would be for a clerk uploading them one by one.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const replay = process.argv.includes('--replay');

// Minimal .env loader (no dependency).
for (const f of ['.env.local', '.env']) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const dbFile = path.join(ROOT, 'data', 'eval.db');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
for (const f of [dbFile, dbFile + '-wal', dbFile + '-shm']) if (fs.existsSync(f)) fs.rmSync(f);
process.env.VOUCH_DB_URL = 'file:' + dbFile.replace(/\\/g, '/');
delete process.env.TURSO_DATABASE_URL;

const { extractWithGemini } = await import('../lib/server/gemini.js');
const { ingestExtraction } = await import('../lib/server/service.js');
const { vendorKey, invoiceNumberKey, round2 } = await import('../lib/normalize.js');

const samplesDir = path.join(ROOT, 'public', 'samples');
const manifest = JSON.parse(fs.readFileSync(path.join(samplesDir, 'manifest.json'), 'utf8'));
const expected = JSON.parse(fs.readFileSync(path.join(ROOT, 'samples', 'expected.json'), 'utf8'));
const outDir = path.join(ROOT, 'samples', '_results');
const rawDir = path.join(outDir, 'raw');
fs.mkdirSync(rawDir, { recursive: true });

const MIME = { '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
const near = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && Math.abs(a - b) <= 0.011;

const rows = [];
for (const s of manifest.sort((a, b) => a.order - b.order)) {
  const truth = expected[s.file];
  const buf = fs.readFileSync(path.join(samplesDir, s.file));
  const mimeType = MIME[path.extname(s.file).toLowerCase()];
  const fileHash = crypto.createHash('sha256').update(buf).digest('hex');
  const rawPath = path.join(rawDir, s.file + '.json');

  let raw;
  let model = 'replay';
  let ms = 0;
  try {
    if (replay) {
      raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
    } else {
      const t = Date.now();
      const res = await extractWithGemini({ base64: buf.toString('base64'), mimeType, region: s.region });
      ms = Date.now() - t;
      raw = res.raw;
      model = res.model;
      fs.writeFileSync(rawPath, JSON.stringify(raw, null, 2));
    }
  } catch (e) {
    rows.push({ file: s.file, error: e.message + (e.hint ? ` (${e.hint})` : '') });
    console.log(`✗ ${s.file}: ${e.message}`);
    continue;
  }

  const inv = await ingestExtraction({ raw, model, ms, mimeType, fileName: s.file, fileHash, region: s.region, actor: 'eval' });
  const f = inv.fields;
  const tax = f.taxTotal ?? (f.taxLines?.length ? round2(f.taxLines.reduce((a, t) => a + (t.amount || 0), 0)) : null);
  const fieldResults = {
    vendor: vendorKey(f.vendor?.name) === vendorKey(truth.vendor),
    number: (invoiceNumberKey(f.invoiceNumber) || null) === (invoiceNumberKey(truth.invoiceNumber) || null),
    date: f.invoiceDate === truth.invoiceDate,
    due: truth.dueDate === undefined ? null : f.dueDate === truth.dueDate,
    subtotal: near(f.subtotal, truth.subtotal),
    tax: near(tax, truth.tax),
    total: near(f.total, truth.total) || (truth.handwrittenTotal !== undefined && near(f.total, truth.handwrittenTotal)),
    lines: (f.lineItems || []).length === truth.lines,
  };
  const failingIds = inv.result.checks.filter((c) => c.severity === 'stop' || c.severity === 'warn').map((c) => c.id);
  const verdictOk = inv.verdict === truth.expectedVerdict;
  const misses = Object.entries(fieldResults).filter(([, v]) => v === false).map(([k]) => k);
  rows.push({
    file: s.file, title: s.title, region: s.region, ms, model,
    expectedVerdict: truth.expectedVerdict, verdict: inv.verdict, verdictOk,
    fields: fieldResults, misses,
    extracted: { vendor: f.vendor?.name, number: f.invoiceNumber, date: f.invoiceDate, due: f.dueDate, subtotal: f.subtotal, tax, total: f.total, lines: (f.lineItems || []).length, docType: f.documentType, flags: (f.flags || []).map((x) => x.type) },
    truth: { vendor: truth.vendor, number: truth.invoiceNumber, date: truth.invoiceDate, due: truth.dueDate, subtotal: truth.subtotal, tax: truth.tax, total: truth.total, lines: truth.lines },
    issues: inv.result.checks.filter((c) => c.severity !== 'pass').map((c) => `[${c.severity}] ${c.title}`),
    failingIds,
  });
  console.log(`${verdictOk ? '✓' : '✗'} ${s.file.padEnd(36)} verdict ${inv.verdict.padEnd(8)} (expected ${truth.expectedVerdict})  field misses: ${misses.join(', ') || 'none'}`);
}

// ---------- report ----------
const ok = rows.filter((r) => r.verdictOk).length;
const fieldTotals = {};
for (const r of rows.filter((x) => x.fields)) for (const [k, v] of Object.entries(r.fields)) if (v !== null) {
  fieldTotals[k] = fieldTotals[k] || { ok: 0, n: 0 };
  fieldTotals[k].n++;
  if (v) fieldTotals[k].ok++;
}
const cell = (v) => (v === null ? '–' : v ? '✓' : '✗');
let md = `# Sample run, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC\n\n`;
md += `Mode: ${replay ? 'replay of cached model answers' : 'live Gemini calls'} · Verdicts correct: **${ok}/${rows.length}**\n\n`;
md += `| # | Sample | Region | Expected | Got | Vendor | No. | Date | Due | Subtotal | Tax | Total | Lines |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
rows.forEach((r, i) => {
  if (r.error) { md += `| ${i + 1} | ${r.file} | | | **error** | ${r.error} |||||||| \n`; return; }
  md += `| ${i + 1} | ${r.title} | ${r.region} | ${r.expectedVerdict} | ${r.verdictOk ? '' : '**'}${r.verdict}${r.verdictOk ? '' : '**'} | ${Object.values(r.fields).map(cell).join(' | ')} |\n`;
});
md += `\nField accuracy: ${Object.entries(fieldTotals).map(([k, v]) => `${k} ${v.ok}/${v.n}`).join(' · ')}\n\n## Details\n`;
for (const r of rows.filter((x) => !x.error)) {
  md += `\n### ${r.file}\n- Extracted: \`${JSON.stringify(r.extracted)}\`\n- Truth: \`${JSON.stringify(r.truth)}\`\n- Issues raised:\n${r.issues.map((x) => `  - ${x}`).join('\n') || '  - none'}\n`;
}
fs.writeFileSync(path.join(outDir, 'report.md'), md);
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(rows, null, 2));
console.log(`\nVerdicts correct: ${ok}/${rows.length}. Report: samples/_results/report.md`);
