// Small pure helpers for turning what's printed on an invoice into comparable values.

/** "£1,234.50" / "1.234,50" / "(12.00)" / 12 → number, or null when not a number. */
export function toNumber(input) {
  if (input === null || input === undefined || input === '') return null;
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  let s = String(input).trim();
  const negative = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s) || /\bCR\b/i.test(s);
  s = s.replace(/[^\d.,]/g, '');
  if (!s) return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastComma > lastDot) {
    // Comma is the decimal separator when it's followed by exactly 1–2 digits (e.g. 1.234,50).
    const decimals = s.length - lastComma - 1;
    s = decimals > 0 && decimals <= 2 ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else {
    s = s.replace(/,/g, '');
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function nearlyEqual(a, b, tol = 0.01) {
  if (a === null || b === null || a === undefined || b === undefined) return false;
  return Math.abs(a - b) <= tol + 1e-9;
}

const COMPANY_SUFFIXES = [
  'limited', 'ltd', 'plc', 'llp', 'llc', 'inc', 'incorporated', 'corp', 'corporation', 'co', 'company',
  'pvt', 'private', 'pte', 'gmbh', 'lp', 'the', 'and', 'group', 'services', 'uk', 'india', 'usa',
];

/** "The ACME Supplies Ltd." and "Acme Supplies Limited" → "acme supplies". Used for duplicate matching. */
export function vendorKey(name) {
  if (!name) return '';
  const words = String(name)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const core = words.filter((w) => !COMPANY_SUFFIXES.includes(w));
  return (core.length ? core : words).join(' ');
}

/**
 * "INV-000123", "Invoice No. 123", "#inv 123" → "123"; "SI/2026/0042" → "SI20260042".
 * Generic prefixes (INVOICE, INV, NO, #) and leading zeros are dropped so that a re-sent
 * invoice with cosmetic formatting differences still matches the original.
 */
export function invoiceNumberKey(num) {
  if (!num) return '';
  let s = String(num).toUpperCase().trim();
  let prev;
  do {
    prev = s;
    s = s.replace(/^(INVOICE|INV|NUMBER|NUM|NO)(?![A-Z])[\s.:#\-/]*/, '').replace(/^#\s*/, '');
  } while (s !== prev);
  s = s.replace(/^INV(?=\d)/, '');
  return s.replace(/[^A-Z0-9]/g, '').replace(/(^|[A-Z])0+(?=\d)/g, '$1');
}

/** Classic edit distance, used to catch re-typed invoice numbers (INV1023 vs INV1028). */
export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

export function bankFingerprint(bank) {
  if (!bank) return '';
  const parts = [bank.iban, bank.routingCode, bank.accountNumber]
    .map((p) => String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .filter(Boolean);
  return parts.join('|');
}

export function maskAccount(value) {
  const s = String(value || '').replace(/\s/g, '');
  if (s.length <= 4) return s;
  return '•••• ' + s.slice(-4);
}

// ---------- Dates ----------

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

const monthOf = (word) => MONTHS[word.slice(0, 4)] || MONTHS[word.slice(0, 3)] || null;

const pad = (n) => String(n).padStart(2, '0');

function validYmd(y, m, d) {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // e.g. 31 Feb
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * Parse a date exactly as printed. The model is asked for the raw text; this function decides
 * what it means, so the interpretation is deterministic and region-aware.
 * Returns { iso, ambiguous, alternative } or null.
 *  - "03/04/2026" in UK → 2026-04-03, ambiguous, alternative 2026-03-04
 *  - "13/04/2026" → unambiguous (13 can't be a month)
 *  - "4 March 2026", "Mar 4, 2026", "2026-03-04" → unambiguous
 */
export function parseInvoiceDate(raw, dateOrder = 'DMY') {
  if (!raw) return null;
  const s = String(raw).trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1');

  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) {
    const iso = validYmd(+m[1], +m[2], +m[3]);
    return iso ? { iso, ambiguous: false, alternative: null } : null;
  }

  m = s.match(/(\d{1,2})[\s-]+([a-z]{3,9})\.?[\s,-]+(\d{2,4})/);
  if (m && monthOf(m[2])) {
    const iso = validYmd(+m[3], monthOf(m[2]), +m[1]);
    return iso ? { iso, ambiguous: false, alternative: null } : null;
  }
  m = s.match(/([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{2,4})/);
  if (m && monthOf(m[1])) {
    const iso = validYmd(+m[3], monthOf(m[1]), +m[2]);
    return iso ? { iso, ambiguous: false, alternative: null } : null;
  }

  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    const y = +m[3];
    const dmy = validYmd(y, b, a);
    const mdy = validYmd(y, a, b);
    if (dmy && mdy && a !== b) {
      const preferred = dateOrder === 'MDY' ? mdy : dmy;
      return { iso: preferred, ambiguous: true, alternative: preferred === dmy ? mdy : dmy };
    }
    const iso = dmy || mdy;
    return iso ? { iso, ambiguous: false, alternative: null } : null;
  }
  return null;
}

export function daysBetween(isoA, isoB) {
  return Math.round((Date.parse(isoB) - Date.parse(isoA)) / 86400000);
}

export function todayIso(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
