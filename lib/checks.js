// The check engine. Pure functions only: given extracted fields, their per-field metadata,
// the region and a list of previously seen invoices, decide what is safe and what isn't.
//
// The AI never decides the verdict. It only reads the document; every rule below is plain,
// testable code that a clerk (or auditor) can read and argue with.

import { getRegion, validateTaxId } from './regions.js';
import {
  nearlyEqual, round2, vendorKey, invoiceNumberKey, levenshtein, bankFingerprint,
  daysBetween, todayIso,
} from './normalize.js';

export const DEFAULT_SETTINGS = {
  confidenceThreshold: 0.8,
  duplicateWindowDays: 45,
  staleAfterDays: 365,
  // Per-region single-approver limit. Above this, a second sign-off is flagged.
  approvalLimits: { UK: 10000, US: 10000, IN: 500000 },
};

// Fields a clerk cannot approve without.
const KEY_FIELDS = [
  ['vendor.name', 'Vendor name'],
  ['invoiceNumber', 'Invoice number'],
  ['invoiceDate', 'Invoice date'],
  ['total', 'Total'],
];

// Fields whose confidence matters most. Low confidence anywhere else is shown but not escalated.
const CONFIDENCE_FIELDS = [
  ['vendor.name', 'vendor name'],
  ['invoiceNumber', 'invoice number'],
  ['invoiceDate', 'invoice date'],
  ['dueDate', 'due date'],
  ['subtotal', 'subtotal'],
  ['taxTotal', 'tax'],
  ['total', 'total'],
  ['bank.accountNumber', 'bank account number'],
  ['bank.routingCode', 'bank routing code'],
];

const DOC_TYPE_LABEL = {
  credit_note: 'a credit note',
  receipt: 'a receipt for something already paid',
  statement: 'a statement of account',
  quote: 'a quote or estimate',
  purchase_order: 'a purchase order',
  remittance: 'a remittance advice',
  other: 'not an invoice',
};

const FLAG_RULES = {
  paid_stamp: { severity: 'stop', title: 'Marked as paid', detail: 'The document carries a PAID stamp or note. Paying it again is how double payments happen.' },
  multiple_invoices: { severity: 'stop', title: 'More than one invoice in this file', detail: 'Split the file and upload each invoice on its own so each one gets its own checks.' },
  copy_marking: { severity: 'warn', title: 'Marked as a copy or reminder', detail: 'Words like COPY, DUPLICATE or REMINDER usually mean the original was already sent. Check it was not paid.' },
  handwritten_changes: { severity: 'stop', title: 'Handwritten changes', detail: 'Figures or details were crossed out or written in by hand after printing. Do not pay an altered invoice until the supplier confirms the change in writing.' },
  illegible: { severity: 'warn', title: 'Parts of the document are hard to read', detail: 'Some values may be misread. Compare the highlighted fields with the document.' },
  low_quality_scan: { severity: 'warn', title: 'Poor quality scan', detail: 'Blurred, skewed or low-resolution scans are where misreads happen. Check figures against the image.' },
  non_english: { severity: 'info', title: 'Not in English', detail: 'Field labels were translated when reading. Check descriptions if they matter.' },
};

export const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const present = (v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0);

function fmt(n, currency, locale) {
  if (n === null || n === undefined) return '—';
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: currency || 'GBP' }).format(n);
  } catch {
    return Number(n).toFixed(2);
  }
}

/**
 * @param {object} fields  normalized extraction (see lib/extraction.js)
 * @param {object} meta    { [path]: { confidence, source, raw, ambiguous, alternative } }
 * @param {object} ctx     { region, settings, history: PriorInvoice[], fileHash, selfId, now }
 * @returns {{ verdict: 'ready'|'review'|'blocked', checks: Check[], summary: object }}
 */
export function runChecks(fields, meta = {}, ctx = {}) {
  const region = getRegion(ctx.region);
  const settings = { ...DEFAULT_SETTINGS, ...(ctx.settings || {}) };
  const history = (ctx.history || []).filter((h) => h.id !== ctx.selfId);
  const now = ctx.now ? new Date(ctx.now) : new Date();
  const today = todayIso(now);
  const currency = fields.currency || region.currency;
  const money = (n) => fmt(n, currency, region.locale);
  const day = (iso) => {
    if (!iso) return '?';
    const d = new Date(String(iso).length === 10 ? iso + 'T00:00:00Z' : iso);
    return Number.isNaN(d.getTime()) ? String(iso) : new Intl.DateTimeFormat(region.locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
  };
  const checks = [];
  const add = (c) => checks.push({ fields: [], ...c });

  // ---------- 1. What kind of document is this? ----------
  const docType = fields.documentType || 'invoice';
  if (docType !== 'invoice') {
    add({
      id: 'doc.type', group: 'Document', severity: 'stop',
      title: `This looks like ${DOC_TYPE_LABEL[docType] || 'not an invoice'}`,
      detail: 'Only invoices should be approved for payment from this screen.',
    });
  } else {
    add({ id: 'doc.type', group: 'Document', severity: 'pass', title: 'Document is an invoice' });
  }

  for (const flag of fields.flags || []) {
    const rule = FLAG_RULES[flag.type];
    if (!rule) continue;
    add({
      id: `doc.flag.${flag.type}`, group: 'Document', severity: rule.severity,
      title: rule.title, detail: flag.note ? `${rule.detail} Noted: "${flag.note}"` : rule.detail,
    });
  }

  // ---------- 2. Required fields ----------
  const missing = KEY_FIELDS.filter(([path]) => !present(get(fields, path)));
  if (missing.length) {
    const totalMissing = missing.some(([p]) => p === 'total');
    add({
      id: 'fields.required', group: 'Fields', severity: totalMissing ? 'stop' : 'warn',
      title: `Missing ${missing.map(([, l]) => l.toLowerCase()).join(', ')}`,
      detail: totalMissing
        ? 'No total could be read, so there is nothing safe to pay.'
        : 'Fill these in from the document before approving. Without them, duplicate checks are weaker.',
      fields: missing.map(([p]) => p),
    });
  } else {
    add({ id: 'fields.required', group: 'Fields', severity: 'pass', title: 'Vendor, number, date and total all present' });
  }

  const lines = fields.lineItems || [];
  if (!lines.length) {
    add({ id: 'fields.lines', group: 'Fields', severity: 'warn', title: 'No line items found', detail: 'The totals cannot be cross-checked against individual lines.', fields: ['lineItems'] });
  }

  // ---------- 3. Confidence ----------
  const shaky = CONFIDENCE_FIELDS.filter(([path]) => {
    const m = meta[path];
    return m && present(get(fields, path)) && typeof m.confidence === 'number' && m.confidence < settings.confidenceThreshold && !m.edited;
  });
  const shakyLines = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l, i }) => typeof l.confidence === 'number' && l.confidence < settings.confidenceThreshold && !meta[`lineItems.${i}`]?.edited);
  if (shaky.length || shakyLines.length) {
    const names = shaky.map(([, n]) => n);
    if (shakyLines.length) names.push(`${shakyLines.length} line item${shakyLines.length > 1 ? 's' : ''}`);
    add({
      id: 'confidence', group: 'Fields', severity: 'warn',
      title: `Uncertain reading: ${names.join(', ')}`,
      detail: `The reader was less than ${Math.round(settings.confidenceThreshold * 100)}% sure of these. Compare them with the document.`,
      fields: [...shaky.map(([p]) => p), ...shakyLines.map(({ i }) => `lineItems.${i}`)],
    });
  } else {
    add({ id: 'confidence', group: 'Fields', severity: 'pass', title: 'All key fields read with high confidence' });
  }

  // ---------- 4. Arithmetic ----------
  const tolFor = (n) => 0.01 + 0.005 * n; // allow for per-line rounding

  const badLines = [];
  lines.forEach((l, i) => {
    if (present(l.quantity) && present(l.unitPrice) && present(l.amount)) {
      const expected = round2(l.quantity * l.unitPrice);
      if (!nearlyEqual(expected, l.amount, 0.011)) badLines.push({ i, expected, actual: l.amount, l });
    }
  });
  if (badLines.length) {
    add({
      id: 'math.lines', group: 'Arithmetic', severity: 'warn',
      title: `${badLines.length} line${badLines.length > 1 ? 's do' : ' does'} not multiply out`,
      detail: badLines
        .slice(0, 4)
        .map(({ i, expected, actual, l }) => `Line ${i + 1}: ${l.quantity} × ${money(l.unitPrice)} = ${money(expected)}, but shows ${money(actual)}`)
        .join('. ') + '.',
      fields: badLines.map(({ i }) => `lineItems.${i}`),
    });
  } else if (lines.some((l) => present(l.quantity) && present(l.unitPrice))) {
    add({ id: 'math.lines', group: 'Arithmetic', severity: 'pass', title: 'Every line: quantity × price = amount' });
  }

  const linesSum = lines.length && lines.every((l) => present(l.amount)) ? round2(lines.reduce((s, l) => s + l.amount, 0)) : null;
  const subtotal = present(fields.subtotal) ? fields.subtotal : null;

  if (linesSum !== null && subtotal !== null) {
    if (nearlyEqual(linesSum, subtotal, tolFor(lines.length))) {
      add({ id: 'math.subtotal', group: 'Arithmetic', severity: 'pass', title: `Lines add up to the subtotal (${money(subtotal)})` });
    } else {
      add({
        id: 'math.subtotal', group: 'Arithmetic', severity: 'stop',
        title: 'Line items do not add up to the subtotal',
        detail: `Lines total ${money(linesSum)}, subtotal shows ${money(subtotal)} (difference ${money(round2(subtotal - linesSum))}). Either a line was misread or the invoice is wrong.`,
        fields: ['subtotal', 'lineItems'],
      });
    }
  }

  const taxLines = fields.taxLines || [];
  const taxTotal = present(fields.taxTotal)
    ? fields.taxTotal
    : taxLines.length && taxLines.every((t) => present(t.amount))
      ? round2(taxLines.reduce((s, t) => s + t.amount, 0))
      : null;
  const base = subtotal ?? linesSum;
  const shipping = fields.shipping || 0;
  const discount = Math.abs(fields.discount || 0);
  const total = present(fields.total) ? fields.total : null;

  if (taxLines.length && present(fields.taxTotal) && taxLines.every((t) => present(t.amount))) {
    const sumTax = round2(taxLines.reduce((s, t) => s + t.amount, 0));
    if (!nearlyEqual(sumTax, fields.taxTotal, tolFor(taxLines.length))) {
      add({
        id: 'math.taxlines', group: 'Arithmetic', severity: 'stop',
        title: `${region.taxName} lines do not add up to the ${region.taxName} total`,
        detail: `Tax lines total ${money(sumTax)}, ${region.taxName} total shows ${money(fields.taxTotal)}.`,
        fields: ['taxTotal', 'taxLines'],
      });
    }
  }

  if (base !== null && total !== null) {
    const expected = round2(base + (taxTotal || 0) + shipping - discount);
    // Some invoices print the subtotal after discount; accept either reading.
    const expectedAlt = round2(base + (taxTotal || 0) + shipping);
    if (nearlyEqual(expected, total, tolFor(lines.length + 2)) || (discount && nearlyEqual(expectedAlt, total, tolFor(lines.length + 2)))) {
      add({
        id: 'math.total', group: 'Arithmetic', severity: 'pass',
        title: `Total reconciles: ${money(base)}${taxTotal ? ` + ${money(taxTotal)} ${region.taxName}` : ''}${shipping ? ` + ${money(shipping)} shipping` : ''}${discount ? ` − ${money(discount)}` : ''} = ${money(total)}`,
      });
    } else {
      add({
        id: 'math.total', group: 'Arithmetic', severity: 'stop',
        title: 'Total does not reconcile',
        detail: `Subtotal ${money(base)}${taxTotal ? ` + ${region.taxName} ${money(taxTotal)}` : ''}${shipping ? ` + shipping ${money(shipping)}` : ''}${discount ? ` − discount ${money(discount)}` : ''} = ${money(expected)}, but the invoice asks for ${money(total)} (difference ${money(round2(total - expected))}).`,
        fields: ['total', 'subtotal', 'taxTotal'],
      });
    }
  }

  if (total !== null && total <= 0) {
    add({ id: 'math.nonpositive', group: 'Arithmetic', severity: 'stop', title: 'Total is zero or negative', detail: 'Nothing is owed on this document. It may be a credit note.', fields: ['total'] });
  }

  if (present(fields.amountPaid) && fields.amountPaid > 0 && total !== null) {
    const due = present(fields.balanceDue) ? fields.balanceDue : round2(total - fields.amountPaid);
    add({
      id: 'math.partpaid', group: 'Arithmetic', severity: 'warn',
      title: `Already part-paid: ${money(fields.amountPaid)}`,
      detail: `Only the balance of ${money(due)} should be paid, not the full ${money(total)}.`,
      fields: ['amountPaid', 'balanceDue'],
    });
  }

  // ---------- 5. Tax ----------
  const rates = [
    ...taxLines.filter((t) => present(t.rate)).map((t) => t.rate),
    ...lines.filter((l) => present(l.taxRate)).map((l) => l.taxRate),
  ];
  const badRates = [...new Set(rates)].filter((r) =>
    region.validRates ? !region.validRates.some((v) => Math.abs(v - r) < 0.001) : r < 0 || r > region.maxRate,
  );
  if (badRates.length) {
    add({
      id: 'tax.rate', group: 'Tax', severity: 'warn',
      title: `Unusual ${region.taxName} rate: ${badRates.map((r) => r + '%').join(', ')}`,
      detail: region.validRates
        ? `Valid ${region.name} ${region.taxName} rates are ${region.code === 'IN' ? '0, 5, 12, 18, 28 or 40% (or half of these for CGST/SGST)' : region.validRates.join('%, ') + '%'}.`
        : `Combined US state and local sales tax does not go above about ${region.maxRate}%.`,
      fields: ['taxLines'],
    });
  } else if (rates.length) {
    add({ id: 'tax.rate', group: 'Tax', severity: 'pass', title: `${region.taxName} rate${rates.length > 1 ? 's' : ''} valid for ${region.name}` });
  }

  // Each tax line should be roughly rate × base (base = lines at that rate, or the subtotal).
  if (base !== null && taxLines.length && !badRates.length) {
    const lineRatesKnown = lines.length && lines.every((l) => present(l.taxRate) && present(l.amount));
    const baseFor = (t) => lineRatesKnown
      ? lines.filter((l) => Math.abs(l.taxRate - t.rate) < 0.001 || Math.abs(l.taxRate - t.rate * 2) < 0.001).reduce((s, l) => s + l.amount, 0)
      : base;
    const wrong = taxLines.filter((t) => {
      if (!present(t.rate) || !present(t.amount)) return false;
      const rateBase = baseFor(t);
      const candidates = [rateBase, rateBase - discount, rateBase + shipping];
      const tol = Math.max(0.02, Math.abs(t.amount) * 0.005);
      return !candidates.some((b) => nearlyEqual(round2((b * t.rate) / 100), t.amount, tol));
    });
    if (wrong.length) {
      add({
        id: 'tax.amount', group: 'Tax', severity: 'warn',
        title: `${region.taxName} amount does not match its rate`,
        detail: wrong.map((t) => {
          const b = baseFor(t);
          const what = lineRatesKnown ? `the lines charged at ${t.rate}%` : 'the subtotal';
          return `${t.label || region.taxName} should be about ${money(round2((b * t.rate) / 100))} (${t.rate}% of ${what}, ${money(b)}), but shows ${money(t.amount)}`;
        }).join('. ') + '.',
        fields: ['taxLines', 'taxTotal'],
      });
    } else if (taxLines.some((t) => present(t.rate))) {
      add({ id: 'tax.amount', group: 'Tax', severity: 'pass', title: `${region.taxName} amounts match their rates` });
    }
  }

  // India: CGST and SGST are always equal halves; IGST is never charged alongside them.
  if (region.code === 'IN' && taxLines.length) {
    const find = (k) => taxLines.filter((t) => new RegExp(`\\b${k}\\b`, 'i').test(t.label || ''));
    const cgst = find('CGST'), sgst = find('SGST|UTGST'), igst = find('IGST');
    if ((cgst.length || sgst.length) && igst.length) {
      add({ id: 'tax.gst.mix', group: 'Tax', severity: 'warn', title: 'IGST charged together with CGST/SGST', detail: 'A supply is either inter-state (IGST) or intra-state (CGST + SGST), never both.', fields: ['taxLines'] });
    } else if (cgst.length || sgst.length) {
      const c = round2(cgst.reduce((s, t) => s + (t.amount || 0), 0));
      const sg = round2(sgst.reduce((s, t) => s + (t.amount || 0), 0));
      if (!nearlyEqual(c, sg, 0.02)) {
        add({ id: 'tax.gst.split', group: 'Tax', severity: 'warn', title: 'CGST and SGST are not equal', detail: `CGST ${money(c)} vs SGST ${money(sg)}. They should always be equal halves.`, fields: ['taxLines'] });
      }
    }
    // Place of supply: same state code on both GSTINs ⇒ CGST+SGST, different ⇒ IGST.
    // Uses the state code even when a GSTIN fails its checksum (that is reported separately).
    const sup = validateTaxId('IN', fields.vendor?.taxId);
    const buy = validateTaxId('IN', fields.billTo?.taxId);
    if (sup.stateCode && buy.stateCode && (cgst.length || sgst.length || igst.length)) {
      const sameState = sup.stateCode === buy.stateCode;
      if (sameState && igst.length) add({ id: 'tax.gst.place', group: 'Tax', severity: 'warn', title: 'IGST on an intra-state supply', detail: `Supplier and buyer are both in state ${sup.stateCode}, so CGST + SGST would be expected.`, fields: ['taxLines'] });
      if (!sameState && (cgst.length || sgst.length)) add({ id: 'tax.gst.place', group: 'Tax', severity: 'warn', title: 'CGST/SGST on an inter-state supply', detail: `Supplier is in state ${sup.stateCode}, buyer in ${buy.stateCode}, so IGST would be expected.`, fields: ['taxLines'] });
    }
  }

  // Supplier tax ID
  const taxCharged = (taxTotal || 0) > 0;
  if (present(fields.vendor?.taxId)) {
    const res = validateTaxId(region.code, fields.vendor.taxId);
    if (res.valid) {
      add({ id: 'tax.id', group: 'Tax', severity: 'pass', title: `${region.taxIdName} ${res.normalized} is well-formed` });
    } else {
      add({ id: 'tax.id', group: 'Tax', severity: 'warn', title: `${region.taxIdName} looks invalid`, detail: `"${fields.vendor.taxId}": ${res.reason}.`, fields: ['vendor.taxId'] });
    }
  } else if (taxCharged && region.taxIdRequiredWhenTaxed) {
    add({ id: 'tax.id', group: 'Tax', severity: 'warn', title: `${region.taxName} charged but no ${region.taxIdName} shown`, detail: `A supplier charging ${region.taxName} must show their ${region.taxIdName}. Without it the ${region.taxName} cannot be reclaimed.`, fields: ['vendor.taxId'] });
  }

  // ---------- 6. Currency ----------
  if (!fields.currency) {
    add({ id: 'currency', group: 'Fields', severity: 'warn', title: 'Currency not stated', detail: `Assumed ${region.currency}. Confirm before paying.`, fields: ['currency'] });
  } else if (fields.currency !== region.currency) {
    add({ id: 'currency', group: 'Fields', severity: 'warn', title: `Invoice is in ${fields.currency}, not ${region.currency}`, detail: 'Foreign-currency invoices need an exchange rate and usually a different payment route.', fields: ['currency'] });
  }

  // ---------- 7. Dates ----------
  const inv = fields.invoiceDate;
  const due = fields.dueDate;
  const dateIssues = [];
  for (const [path, label] of [['invoiceDate', 'Invoice date'], ['dueDate', 'Due date']]) {
    const m = meta[path];
    if (m?.ambiguous && !m.edited) {
      dateIssues.push({
        severity: 'warn', title: `${label} could be read two ways`,
        detail: `"${m.raw}" was read as ${day(m.interpreted)} (${region.dateOrder === 'MDY' ? 'month first, US style' : 'day first'}), but could also mean ${day(m.alternative)}. Confirm with the document or supplier.`,
        fields: [path],
      });
    }
  }
  if (inv && inv > today) dateIssues.push({ severity: 'warn', title: 'Invoice is dated in the future', detail: `Dated ${day(inv)}, today is ${day(today)}. Often a misread day/month.`, fields: ['invoiceDate'] });
  if (inv && due && due < inv) dateIssues.push({ severity: 'warn', title: 'Due date is before the invoice date', detail: `Invoice ${day(inv)}, due ${day(due)}. A date was probably misread.`, fields: ['dueDate', 'invoiceDate'] });
  if (inv && daysBetween(inv, today) > settings.staleAfterDays) dateIssues.push({ severity: 'warn', title: 'Invoice is over a year old', detail: `Dated ${day(inv)}. Old invoices are often already paid or disputed. Check payment history.`, fields: ['invoiceDate'] });
  if (dateIssues.length) dateIssues.forEach((d, k) => add({ id: `dates.${k}`, group: 'Dates', ...d }));
  else if (inv) add({ id: 'dates', group: 'Dates', severity: 'pass', title: due ? `Dates are consistent (due ${daysBetween(inv, due)} days after issue)` : 'Invoice date is valid' });

  // ---------- 8. Approval limit ----------
  const limit = settings.approvalLimits?.[region.code] ?? region.approvalLimit;
  if (total !== null && fields.currency === region.currency && total > limit) {
    add({ id: 'limit', group: 'Policy', severity: 'warn', title: `Above the ${money(limit)} single-approver limit`, detail: 'Needs a second sign-off before payment.', fields: ['total'] });
  }

  // ---------- 9. Duplicates and fraud signals ----------
  const vKey = vendorKey(fields.vendor?.name);
  const nKey = invoiceNumberKey(fields.invoiceNumber);
  const describe = (h) => `${h.vendorName || 'Unknown vendor'} #${h.invoiceNumber || '?'}, ${money(h.total)}, uploaded ${day(h.createdAt)}${h.decision && h.decision !== 'pending' ? ` (${h.decision})` : ''}`;
  let dupFound = false;

  const sameFile = ctx.fileHash ? history.filter((h) => h.fileHash && h.fileHash === ctx.fileHash) : [];
  if (sameFile.length) {
    dupFound = true;
    add({ id: 'dup.file', group: 'Duplicates', severity: 'stop', title: 'This exact file was uploaded before', detail: describe(sameFile[0]) + '.', related: sameFile.map((h) => h.id) });
  }

  if (vKey && nKey) {
    const exact = history.filter((h) => h.vendorKey === vKey && h.invoiceNumberKey === nKey && !sameFile.includes(h));
    if (exact.length) {
      dupFound = true;
      add({ id: 'dup.exact', group: 'Duplicates', severity: 'stop', title: 'Same vendor and invoice number already on record', detail: describe(exact[0]) + '. Paying this would pay the same invoice twice.', fields: ['invoiceNumber', 'vendor.name'], related: exact.map((h) => h.id) });
    }
    // One character off, same vendor and same amount: a re-keyed or OCR-shifted number.
    const near = history.filter((h) => h.vendorKey === vKey && h.invoiceNumberKey && h.invoiceNumberKey !== nKey && levenshtein(h.invoiceNumberKey, nKey) === 1 && total !== null && nearlyEqual(h.total, total, 0.01));
    if (near.length) {
      dupFound = true;
      add({ id: 'dup.near', group: 'Duplicates', severity: 'stop', title: 'Near-identical invoice number, same vendor and amount', detail: `${describe(near[0])}. Invoice numbers differ by one character. Likely the same invoice re-keyed.`, fields: ['invoiceNumber'], related: near.map((h) => h.id) });
    }
  }

  if (vKey && total !== null && inv) {
    const already = new Set(checks.flatMap((c) => c.related || []));
    const similar = history.filter((h) => !already.has(h.id) && h.vendorKey === vKey && nearlyEqual(h.total, total, 0.01) && h.invoiceDate && Math.abs(daysBetween(h.invoiceDate, inv)) <= settings.duplicateWindowDays);
    if (similar.length) {
      dupFound = true;
      add({ id: 'dup.amount', group: 'Duplicates', severity: 'warn', title: `Same vendor and amount within ${settings.duplicateWindowDays} days`, detail: `${describe(similar[0])}. Could be a regular charge, or the same invoice with a new number.`, related: similar.map((h) => h.id) });
    }
  }

  if (!dupFound) {
    add({ id: 'dup', group: 'Duplicates', severity: 'pass', title: history.length ? `No duplicates among ${history.length} previous invoice${history.length > 1 ? 's' : ''}` : 'No previous invoices to compare against yet' });
  }

  // Bank details changed: the classic payment-diversion fraud.
  const fp = bankFingerprint(fields.bank);
  if (vKey && fp) {
    const prior = history.filter((h) => h.vendorKey === vKey && h.bankFingerprint);
    const changed = prior.filter((h) => h.bankFingerprint !== fp);
    if (prior.length && changed.length === prior.length) {
      add({ id: 'fraud.bank', group: 'Duplicates', severity: 'stop', title: 'Bank details differ from previous invoices', detail: `Earlier invoices from this vendor used different account details. Before paying, call the supplier on a number you already hold. Don't use one printed on this invoice.`, fields: ['bank.accountNumber', 'bank.routingCode', 'bank.iban'], related: changed.map((h) => h.id) });
    } else if (prior.length) {
      add({ id: 'fraud.bank', group: 'Duplicates', severity: 'pass', title: 'Bank details match previous invoices' });
    }
  }

  // ---------- Verdict ----------
  const stops = checks.filter((c) => c.severity === 'stop');
  const warns = checks.filter((c) => c.severity === 'warn');
  const verdict = stops.length ? 'blocked' : warns.length ? 'review' : 'ready';

  return {
    verdict,
    checks: [...stops, ...warns, ...checks.filter((c) => c.severity === 'info'), ...checks.filter((c) => c.severity === 'pass')],
    summary: {
      stops: stops.length,
      warns: warns.length,
      passes: checks.filter((c) => c.severity === 'pass').length,
      linesSum,
      expectedTotal: base !== null ? round2(base + (taxTotal || 0) + shipping - discount) : null,
      flaggedFields: [...new Set([...stops, ...warns].flatMap((c) => c.fields || []))],
    },
  };
}

/** Summary row stored for each invoice and used as `history` for later duplicate checks. */
export function historyRecord(fields) {
  return {
    vendorName: fields.vendor?.name || null,
    vendorKey: vendorKey(fields.vendor?.name),
    invoiceNumber: fields.invoiceNumber || null,
    invoiceNumberKey: invoiceNumberKey(fields.invoiceNumber),
    invoiceDate: fields.invoiceDate || null,
    total: present(fields.total) ? fields.total : null,
    currency: fields.currency || null,
    bankFingerprint: bankFingerprint(fields.bank),
  };
}
