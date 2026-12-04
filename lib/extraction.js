// Everything about talking to the model: the schema it must answer in, the prompt, and the
// conversion of its raw answer into the normalized `fields` + `meta` the rest of the app uses.

import { z } from 'zod';
import { getRegion } from './regions.js';
import { toNumber, parseInvoiceDate } from './normalize.js';

export const DOC_TYPES = ['invoice', 'credit_note', 'receipt', 'statement', 'quote', 'purchase_order', 'remittance', 'other'];
export const FLAG_TYPES = ['paid_stamp', 'multiple_invoices', 'copy_marking', 'handwritten_changes', 'illegible', 'low_quality_scan', 'non_english'];

// ---------- Schema sent to Gemini (OpenAPI subset) ----------

const field = (type, description) => ({
  type: 'OBJECT',
  description,
  properties: {
    value: { type, nullable: true, description: 'Exactly as printed. null if not on the document.' },
    confidence: { type: 'NUMBER', description: '0 to 1. How sure you are this value is read correctly.' },
    source: { type: 'STRING', nullable: true, description: 'The short snippet of document text this value was read from, e.g. "Invoice No: INV-0042".' },
  },
  required: ['value', 'confidence'],
});
const S = (d) => field('STRING', d);
const N = (d) => field('NUMBER', d);

export const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    document_type: { type: 'STRING', enum: DOC_TYPES },
    vendor_name: S('Supplier / seller issuing the invoice (not the customer).'),
    vendor_address: S('Supplier postal address, one line.'),
    vendor_tax_id: S('Supplier VAT number / GSTIN / EIN / tax ID.'),
    vendor_email: S('Supplier email.'),
    vendor_phone: S('Supplier phone.'),
    bill_to_name: S('Customer the invoice is addressed to.'),
    bill_to_address: S('Customer address, one line.'),
    bill_to_tax_id: S('Customer tax ID / GSTIN if printed.'),
    invoice_number: S('Invoice number exactly as printed, including prefixes.'),
    po_number: S('Purchase order / PO reference if printed.'),
    invoice_date: S('Invoice / issue / tax point date EXACTLY as printed. Do not reformat.'),
    due_date: S('Payment due date EXACTLY as printed. null if only terms like "Net 30" are given.'),
    currency: S('ISO 4217 code (GBP, USD, INR, EUR...). Infer from symbol if no code; lower confidence if inferred.'),
    line_items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          description: { type: 'STRING' },
          quantity: { type: 'NUMBER', nullable: true },
          unit_price: { type: 'NUMBER', nullable: true },
          amount: { type: 'NUMBER', nullable: true, description: 'Line total as printed (net of tax unless only gross is shown).' },
          tax_rate: { type: 'NUMBER', nullable: true, description: 'Percent, e.g. 20 for 20%. null if not printed per line.' },
          confidence: { type: 'NUMBER' },
          source: { type: 'STRING', nullable: true },
        },
        required: ['description', 'confidence'],
      },
    },
    subtotal: N('Net subtotal before tax as printed.'),
    tax_lines: {
      type: 'ARRAY',
      description: 'Each tax line printed (e.g. "VAT 20%", "CGST 9%", "SGST 9%", "Sales tax 8.25%").',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING' },
          rate: { type: 'NUMBER', nullable: true },
          amount: { type: 'NUMBER', nullable: true },
          confidence: { type: 'NUMBER' },
        },
        required: ['label', 'confidence'],
      },
    },
    tax_total: N('Total tax as printed. null if only individual tax lines are shown.'),
    shipping: N('Shipping / delivery / freight charge if separate.'),
    discount: N('Discount amount if printed (positive number).'),
    total: N('Grand total / amount due as printed.'),
    amount_paid: N('Amount already paid / deposit received, if printed.'),
    balance_due: N('Balance due, if printed separately from total.'),
    bank_account_name: S('Payee account name.'),
    bank_account_number: S('Bank account number.'),
    bank_routing_code: S('Sort code (UK), routing/ABA number (US) or IFSC (India).'),
    bank_iban: S('IBAN if printed.'),
    bank_swift: S('SWIFT/BIC if printed.'),
    payment_terms: S('Payment terms, e.g. "Net 30".'),
    flags: {
      type: 'ARRAY',
      description: 'Anything a careful clerk would want to know about the physical document.',
      items: {
        type: 'OBJECT',
        properties: {
          type: { type: 'STRING', enum: FLAG_TYPES },
          note: { type: 'STRING', nullable: true },
        },
        required: ['type'],
      },
    },
  },
  required: ['document_type', 'vendor_name', 'invoice_number', 'invoice_date', 'total', 'line_items', 'flags'],
};

export function buildPrompt(regionCode) {
  const region = getRegion(regionCode);
  return `You are reading a supplier document for the accounts payable team of a public body in ${region.name}.
Extract the fields in the schema. Your output is checked by deterministic rules afterwards, so accuracy matters more than completeness.

Rules:
1. Copy values EXACTLY as printed. Never calculate, correct or infer a value that is not on the page. If the totals look wrong, report what is printed anyway. Mismatches are caught later.
2. If a field is not on the document, return value null with confidence 1. Do not guess.
3. Dates: return the date text exactly as printed (e.g. "03/04/2026" or "4 March 2026"). Do not convert formats.
4. Numbers: return plain numbers without currency symbols or thousands separators. A value printed in brackets or with CR is negative.
5. confidence reflects legibility and certainty: 0.95+ for clean print, 0.6–0.85 for blurred, handwritten or partially hidden text, below 0.5 for guesses.
6. source: a short verbatim snippet (under 80 chars) around where you read the value.
7. The vendor is the party being paid, usually beside the logo or "From". The customer is under "Bill to" / "To".
8. document_type: "invoice" only if it requests payment. Credit notes, receipts, statements, quotes, purchase orders and remittances must be labelled as such.
9. flags: add paid_stamp if marked PAID; copy_marking for COPY/DUPLICATE/REMINDER; handwritten_changes if any figure or detail is handwritten or crossed out; illegible if parts can't be read; low_quality_scan for blur, skew or low resolution; multiple_invoices if more than one invoice is present; non_english if not in English.
10. Include every line item row; skip subtotal, tax and total rows from line_items.`;
}

// ---------- Validation of the model's answer ----------

const num = z.preprocess((v) => toNumber(v), z.number().nullable()).catch(null);
const conf = z.preprocess((v) => {
  const n = toNumber(v);
  if (n === null) return 0.5;
  return Math.max(0, Math.min(1, n > 1 ? n / 100 : n));
}, z.number()).catch(0.5);
const str = z.preprocess((v) => (v === null || v === undefined ? null : String(v).trim() || null), z.string().nullable()).catch(null);

const Field = (value) => z.object({ value, confidence: conf, source: str.optional() }).partial().catch({ value: null, confidence: 0 });
const SF = Field(str);
const NF = Field(num);

const ModelOutput = z.object({
  document_type: z.enum(DOC_TYPES).catch('other'),
  vendor_name: SF, vendor_address: SF, vendor_tax_id: SF, vendor_email: SF, vendor_phone: SF,
  bill_to_name: SF, bill_to_address: SF, bill_to_tax_id: SF,
  invoice_number: SF, po_number: SF, invoice_date: SF, due_date: SF, currency: SF,
  line_items: z.array(z.object({
    description: str, quantity: num, unit_price: num, amount: num, tax_rate: num, confidence: conf, source: str.optional(),
  }).partial()).catch([]),
  subtotal: NF,
  tax_lines: z.array(z.object({ label: str, rate: num, amount: num, confidence: conf }).partial()).catch([]),
  tax_total: NF, shipping: NF, discount: NF, total: NF, amount_paid: NF, balance_due: NF,
  bank_account_name: SF, bank_account_number: SF, bank_routing_code: SF, bank_iban: SF, bank_swift: SF,
  payment_terms: SF,
  flags: z.array(z.object({ type: z.enum(FLAG_TYPES), note: str.optional() })).catch([]),
}).partial();

/**
 * Turn the raw model JSON into { fields, meta }.
 * fields: clean values the clerk sees and edits.
 * meta:   per-field confidence, source snippet, and for dates the raw text + interpretation.
 */
export function normalizeModelOutput(raw, regionCode) {
  const region = getRegion(regionCode);
  const parsed = ModelOutput.safeParse(raw || {});
  if (!parsed.success) throw new Error('Model output did not match the expected shape');
  const o = parsed.data;
  const meta = {};
  const take = (key, path, transform = (v) => v) => {
    const f = o[key];
    if (!f) return null;
    const value = f.value === undefined ? null : transform(f.value);
    meta[path] = { confidence: f.confidence ?? 0.5, source: f.source || null };
    return value;
  };
  const takeDate = (key, path) => {
    const f = o[key];
    if (!f || !f.value) {
      if (f) meta[path] = { confidence: f.confidence ?? 0.5, source: f.source || null };
      return null;
    }
    const p = parseInvoiceDate(f.value, region.dateOrder);
    meta[path] = {
      confidence: p ? f.confidence ?? 0.5 : Math.min(f.confidence ?? 0.5, 0.4),
      source: f.source || null,
      raw: f.value,
      interpreted: p?.iso || null,
      ambiguous: !!p?.ambiguous,
      alternative: p?.alternative || null,
    };
    return p?.iso || null;
  };

  const currencyRaw = take('currency', 'currency');
  const currency = currencyRaw && /^[A-Za-z]{3}$/.test(currencyRaw.trim()) ? currencyRaw.trim().toUpperCase() : null;

  const fields = {
    documentType: o.document_type || 'invoice',
    vendor: {
      name: take('vendor_name', 'vendor.name'),
      address: take('vendor_address', 'vendor.address'),
      taxId: take('vendor_tax_id', 'vendor.taxId'),
      email: take('vendor_email', 'vendor.email'),
      phone: take('vendor_phone', 'vendor.phone'),
    },
    billTo: {
      name: take('bill_to_name', 'billTo.name'),
      address: take('bill_to_address', 'billTo.address'),
      taxId: take('bill_to_tax_id', 'billTo.taxId'),
    },
    invoiceNumber: take('invoice_number', 'invoiceNumber'),
    poNumber: take('po_number', 'poNumber'),
    invoiceDate: takeDate('invoice_date', 'invoiceDate'),
    dueDate: takeDate('due_date', 'dueDate'),
    currency,
    lineItems: (o.line_items || [])
      .filter((l) => l.description || l.amount !== null)
      .map((l) => ({
        description: l.description || '',
        quantity: l.quantity ?? null,
        unitPrice: l.unit_price ?? null,
        amount: l.amount ?? null,
        taxRate: l.tax_rate ?? null,
        confidence: l.confidence ?? 0.5,
        source: l.source || null,
      })),
    subtotal: take('subtotal', 'subtotal'),
    taxLines: (o.tax_lines || []).map((t) => ({ label: t.label || '', rate: t.rate ?? null, amount: t.amount ?? null, confidence: t.confidence ?? 0.5 })),
    taxTotal: take('tax_total', 'taxTotal'),
    shipping: take('shipping', 'shipping'),
    discount: take('discount', 'discount'),
    total: take('total', 'total'),
    amountPaid: take('amount_paid', 'amountPaid'),
    balanceDue: take('balance_due', 'balanceDue'),
    bank: {
      accountName: take('bank_account_name', 'bank.accountName'),
      accountNumber: take('bank_account_number', 'bank.accountNumber'),
      routingCode: take('bank_routing_code', 'bank.routingCode'),
      iban: take('bank_iban', 'bank.iban'),
      swift: take('bank_swift', 'bank.swift'),
    },
    paymentTerms: take('payment_terms', 'paymentTerms'),
    flags: o.flags || [],
  };
  return { fields, meta };
}

/** Validate a clerk-edited `fields` object coming back from the browser. */
export const EditedFields = z.object({
  documentType: z.enum(DOC_TYPES),
  vendor: z.object({ name: str, address: str, taxId: str, email: str, phone: str }).partial(),
  billTo: z.object({ name: str, address: str, taxId: str }).partial(),
  invoiceNumber: str, poNumber: str,
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null),
  currency: z.preprocess((v) => (v ? String(v).toUpperCase() : null), z.string().length(3).nullable()).catch(null),
  lineItems: z.array(z.object({ description: z.string().catch(''), quantity: num, unitPrice: num, amount: num, taxRate: num, confidence: conf.optional(), source: str.optional() })),
  subtotal: num,
  taxLines: z.array(z.object({ label: z.string().catch(''), rate: num, amount: num, confidence: conf.optional() })),
  taxTotal: num, shipping: num, discount: num, total: num, amountPaid: num, balanceDue: num,
  bank: z.object({ accountName: str, accountNumber: str, routingCode: str, iban: str, swift: str }).partial(),
  paymentTerms: str,
  flags: z.array(z.object({ type: z.enum(FLAG_TYPES), note: str.optional() })).catch([]),
}).partial();
