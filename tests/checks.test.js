import { describe, it, expect } from 'vitest';
import { runChecks, historyRecord } from '../lib/checks.js';
import { validateUkVat, validateGstin, validateEin } from '../lib/regions.js';
import { toNumber, vendorKey, invoiceNumberKey, parseInvoiceDate } from '../lib/normalize.js';
import { normalizeModelOutput } from '../lib/extraction.js';

const NOW = '2026-12-03T10:00:00Z';

/** A clean UK invoice that should pass every check. */
function cleanUk(overrides = {}) {
  return {
    documentType: 'invoice',
    vendor: { name: 'Northgate Stationery Ltd', taxId: 'GB999999973' },
    billTo: { name: 'Riverside City Council' },
    invoiceNumber: 'NS-1042',
    invoiceDate: '2026-11-20',
    dueDate: '2026-12-20',
    currency: 'GBP',
    lineItems: [
      { description: 'A4 paper, box of 5 reams', quantity: 10, unitPrice: 24.5, amount: 245, taxRate: 20, confidence: 0.98 },
      { description: 'Toner cartridge', quantity: 2, unitPrice: 62.25, amount: 124.5, taxRate: 20, confidence: 0.97 },
    ],
    subtotal: 369.5,
    taxLines: [{ label: 'VAT 20%', rate: 20, amount: 73.9 }],
    taxTotal: 73.9,
    total: 443.4,
    bank: { accountNumber: '12345678', routingCode: '20-00-00' },
    flags: [],
    ...overrides,
  };
}
const ctx = (extra = {}) => ({ region: 'UK', now: NOW, history: [], ...extra });
const ids = (r, sev) => r.checks.filter((c) => !sev || c.severity === sev).map((c) => c.id);

describe('verdicts', () => {
  it('passes a clean invoice as ready', () => {
    const r = runChecks(cleanUk(), {}, ctx());
    expect(ids(r, 'stop')).toEqual([]);
    expect(ids(r, 'warn')).toEqual([]);
    expect(r.verdict).toBe('ready');
  });

  it('blocks when lines do not add to subtotal', () => {
    const f = cleanUk({ subtotal: 396.5, total: 475.8, taxTotal: 79.3, taxLines: [{ label: 'VAT', rate: 20, amount: 79.3 }] });
    const r = runChecks(f, {}, ctx());
    expect(ids(r, 'stop')).toContain('math.subtotal');
    expect(r.verdict).toBe('blocked');
  });

  it('blocks when subtotal + tax != total', () => {
    const r = runChecks(cleanUk({ total: 453.4 }), {}, ctx());
    expect(ids(r, 'stop')).toContain('math.total');
  });

  it('accepts penny rounding across lines', () => {
    const f = cleanUk({
      lineItems: [
        { description: 'a', quantity: 3, unitPrice: 3.333, amount: 10.0 },
        { description: 'b', quantity: 1, unitPrice: 5, amount: 5 },
      ],
      subtotal: 15, taxLines: [{ label: 'VAT', rate: 20, amount: 3 }], taxTotal: 3, total: 18,
    });
    const r = runChecks(f, {}, ctx());
    expect(ids(r, 'stop')).toEqual([]);
  });

  it('flags a line where qty × price != amount', () => {
    const f = cleanUk();
    f.lineItems[0].amount = 254;
    f.subtotal = 378.5; f.taxLines[0].amount = 75.7; f.taxTotal = 75.7; f.total = 454.2;
    const r = runChecks(f, {}, ctx());
    expect(ids(r, 'warn')).toContain('math.lines');
  });

  it('blocks when total is missing', () => {
    const r = runChecks(cleanUk({ total: null }), {}, ctx());
    expect(r.checks.find((c) => c.id === 'fields.required').severity).toBe('stop');
  });

  it('warns but does not block when the invoice number is missing', () => {
    const r = runChecks(cleanUk({ invoiceNumber: null }), {}, ctx());
    expect(r.checks.find((c) => c.id === 'fields.required').severity).toBe('warn');
  });

  it('blocks non-invoices and PAID stamps', () => {
    expect(runChecks(cleanUk({ documentType: 'credit_note' }), {}, ctx()).verdict).toBe('blocked');
    expect(runChecks(cleanUk({ flags: [{ type: 'paid_stamp' }] }), {}, ctx()).verdict).toBe('blocked');
    expect(runChecks(cleanUk({ flags: [{ type: 'handwritten_changes' }] }), {}, ctx()).verdict).toBe('blocked');
    expect(runChecks(cleanUk({ flags: [{ type: 'copy_marking' }] }), {}, ctx()).verdict).toBe('review');
  });

  it('flags low confidence on key fields unless the clerk edited them', () => {
    const meta = { total: { confidence: 0.55 } };
    expect(ids(runChecks(cleanUk(), meta, ctx()), 'warn')).toContain('confidence');
    expect(ids(runChecks(cleanUk(), { total: { confidence: 0.55, edited: true } }, ctx()), 'warn')).not.toContain('confidence');
  });

  it('flags part-paid invoices', () => {
    const r = runChecks(cleanUk({ amountPaid: 100, balanceDue: 343.4 }), {}, ctx());
    expect(ids(r, 'warn')).toContain('math.partpaid');
  });
});

describe('tax', () => {
  it('flags an invalid UK VAT rate', () => {
    const f = cleanUk({ taxLines: [{ label: 'VAT', rate: 17.5, amount: 64.66 }], taxTotal: 64.66, total: 434.16 });
    f.lineItems.forEach((l) => (l.taxRate = 17.5));
    expect(ids(runChecks(f, {}, ctx()), 'warn')).toContain('tax.rate');
  });

  it('flags VAT amount inconsistent with its rate', () => {
    const f = cleanUk({ taxLines: [{ label: 'VAT 20%', rate: 20, amount: 70 }], taxTotal: 70, total: 439.5 });
    expect(ids(runChecks(f, {}, ctx()), 'warn')).toContain('tax.amount');
  });

  it('flags VAT charged without a VAT number', () => {
    const f = cleanUk({ vendor: { name: 'Northgate Stationery Ltd' } });
    expect(ids(runChecks(f, {}, ctx()), 'warn')).toContain('tax.id');
  });

  it('handles mixed UK rates (20% and zero-rated lines)', () => {
    const f = cleanUk({
      lineItems: [
        { description: 'Chairs', quantity: 2, unitPrice: 100, amount: 200, taxRate: 20 },
        { description: 'Books', quantity: 4, unitPrice: 10, amount: 40, taxRate: 0 },
      ],
      subtotal: 240, taxLines: [{ label: 'VAT 20%', rate: 20, amount: 40 }, { label: 'VAT 0%', rate: 0, amount: 0 }], taxTotal: 40, total: 280,
    });
    const r = runChecks(f, {}, ctx());
    expect(ids(r, 'warn')).toEqual([]);
    expect(ids(r, 'stop')).toEqual([]);
  });

  it('India: CGST + SGST halves pass; unequal halves warn; IGST mixed warns', () => {
    const base = {
      documentType: 'invoice', vendor: { name: 'Shree Ganesh Traders Pvt Ltd', taxId: '27AAPFU0939F1ZV' }, billTo: { taxId: '27AAACR5055K1Z5' },
      invoiceNumber: 'SGT/26-27/0091', invoiceDate: '2026-11-15', currency: 'INR',
      lineItems: [{ description: 'Office chairs', quantity: 10, unitPrice: 4500, amount: 45000, taxRate: 18 }],
      subtotal: 45000, taxLines: [{ label: 'CGST 9%', rate: 9, amount: 4050 }, { label: 'SGST 9%', rate: 9, amount: 4050 }], taxTotal: 8100, total: 53100, flags: [],
    };
    const ok = runChecks(base, {}, { region: 'IN', now: NOW });
    expect(ids(ok, 'warn').filter((i) => i.startsWith('tax'))).toEqual([]);

    const uneven = { ...base, taxLines: [{ label: 'CGST 9%', rate: 9, amount: 4050 }, { label: 'SGST 9%', rate: 9, amount: 4500 }], taxTotal: 8550, total: 53550 };
    expect(ids(runChecks(uneven, {}, { region: 'IN', now: NOW }), 'warn')).toContain('tax.gst.split');

    const mixed = { ...base, taxLines: [...base.taxLines, { label: 'IGST 18%', rate: 18, amount: 0 }] };
    expect(ids(runChecks(mixed, {}, { region: 'IN', now: NOW }), 'warn')).toContain('tax.gst.mix');

    // IGST between two Maharashtra (27) GSTINs, one with a typo'd check character: both problems reported.
    const igst = { ...base, vendor: { ...base.vendor, taxId: '27AADCS0472N1Z5' }, taxLines: [{ label: 'IGST @ 18%', rate: 18, amount: 8100 }] };
    const w = ids(runChecks(igst, {}, { region: 'IN', now: NOW }), 'warn');
    expect(w).toContain('tax.gst.place');
    expect(w).toContain('tax.id');
  });

  it('US: accepts a normal sales tax and flags an implausible one', () => {
    const base = {
      documentType: 'invoice', vendor: { name: 'Lakeside Janitorial LLC' }, invoiceNumber: '5531', invoiceDate: '2026-11-10', currency: 'USD',
      lineItems: [{ description: 'Monthly cleaning', quantity: 1, unitPrice: 1200, amount: 1200 }],
      subtotal: 1200, taxLines: [{ label: 'Sales tax 8.25%', rate: 8.25, amount: 99 }], taxTotal: 99, total: 1299, flags: [],
    };
    expect(runChecks(base, {}, { region: 'US', now: NOW }).verdict).toBe('ready');
    const high = { ...base, taxLines: [{ label: 'Sales tax', rate: 18, amount: 216 }], taxTotal: 216, total: 1416 };
    expect(ids(runChecks(high, {}, { region: 'US', now: NOW }), 'warn')).toContain('tax.rate');
  });
});

describe('dates', () => {
  it('flags a future-dated invoice and due-before-issue', () => {
    expect(ids(runChecks(cleanUk({ invoiceDate: '2027-01-05', dueDate: '2027-02-05' }), {}, ctx()), 'warn').some((i) => i.startsWith('dates'))).toBe(true);
    const r = runChecks(cleanUk({ dueDate: '2026-11-01' }), {}, ctx());
    expect(r.checks.some((c) => c.title.startsWith('Due date is before'))).toBe(true);
  });

  it('flags ambiguous dates', () => {
    const meta = { invoiceDate: { raw: '03/11/2026', interpreted: '2026-11-03', alternative: '2026-03-11', ambiguous: true, confidence: 0.95 } };
    const r = runChecks(cleanUk({ invoiceDate: '2026-11-03' }), meta, ctx());
    expect(r.checks.some((c) => c.title.includes('could be read two ways'))).toBe(true);
  });
});

describe('duplicates', () => {
  const prior = (over = {}) => ({ id: 'old1', createdAt: '2026-11-21T09:00:00Z', decision: 'approved', ...historyRecord(cleanUk()), fileHash: 'abc', ...over });

  it('blocks same vendor + invoice number, despite formatting differences', () => {
    const f = cleanUk({ vendor: { name: 'NORTHGATE STATIONERY LIMITED', taxId: 'GB999999973' }, invoiceNumber: 'ns 1042' });
    const r = runChecks(f, {}, ctx({ history: [prior()] }));
    expect(ids(r, 'stop')).toContain('dup.exact');
  });

  it('blocks a re-upload of the exact same file', () => {
    const r = runChecks(cleanUk(), {}, ctx({ history: [prior()], fileHash: 'abc' }));
    expect(ids(r, 'stop')).toContain('dup.file');
  });

  it('blocks a near-identical number with same amount', () => {
    const r = runChecks(cleanUk({ invoiceNumber: 'NS-1043' }), {}, ctx({ history: [prior()] }));
    expect(ids(r, 'stop')).toContain('dup.near');
  });

  it('warns on same vendor and amount within the window', () => {
    const r = runChecks(cleanUk({ invoiceNumber: 'NS-2001', invoiceDate: '2026-12-01', dueDate: '2026-12-31' }), {}, ctx({ history: [prior()] }));
    expect(ids(r, 'warn')).toContain('dup.amount');
  });

  it('does not flag a different vendor with the same number', () => {
    const r = runChecks(cleanUk({ vendor: { name: 'Other Supplies Ltd', taxId: 'GB999999973' } }), {}, ctx({ history: [prior()] }));
    expect(ids(r, 'stop')).toEqual([]);
  });

  it('blocks when bank details change for a known vendor', () => {
    const f = cleanUk({ invoiceNumber: 'NS-1100', total: 443.4, bank: { accountNumber: '99887766', routingCode: '40-11-22' }, invoiceDate: '2026-09-01', dueDate: '2026-10-01' });
    const r = runChecks(f, {}, ctx({ history: [prior()] }));
    expect(ids(r, 'stop')).toContain('fraud.bank');
  });

  it('ignores itself when re-checking after an edit', () => {
    const r = runChecks(cleanUk(), {}, ctx({ history: [prior({ id: 'self' })], selfId: 'self', fileHash: 'abc' }));
    expect(r.verdict).toBe('ready');
  });
});

describe('normalizers', () => {
  it('parses money in many formats', () => {
    expect(toNumber('£1,234.50')).toBe(1234.5);
    expect(toNumber('1.234,50')).toBe(1234.5);
    expect(toNumber('₹ 53,100.00')).toBe(53100);
    expect(toNumber('(12.00)')).toBe(-12);
    expect(toNumber('n/a')).toBe(null);
  });

  it('normalizes vendor names and invoice numbers', () => {
    expect(vendorKey('The ACME Supplies Ltd.')).toBe(vendorKey('Acme Supplies Limited'));
    expect(invoiceNumberKey('INV-000123')).toBe('123');
    expect(invoiceNumberKey('Invoice No. 123')).toBe('123');
    expect(invoiceNumberKey('NOVA-12')).toBe('NOVA12');
  });

  it('parses dates by region and detects ambiguity', () => {
    expect(parseInvoiceDate('03/04/2026', 'DMY')).toEqual({ iso: '2026-04-03', ambiguous: true, alternative: '2026-03-04' });
    expect(parseInvoiceDate('03/04/2026', 'MDY').iso).toBe('2026-03-04');
    expect(parseInvoiceDate('13/04/2026', 'MDY')).toEqual({ iso: '2026-04-13', ambiguous: false, alternative: null });
    expect(parseInvoiceDate('4th March 2026').iso).toBe('2026-03-04');
    expect(parseInvoiceDate('Mar 4, 2026').iso).toBe('2026-03-04');
    expect(parseInvoiceDate('2026-03-04').iso).toBe('2026-03-04');
    expect(parseInvoiceDate('31/02/2026')).toBe(null);
  });

  it('validates tax IDs', () => {
    expect(validateUkVat('GB 999 9999 73').valid).toBe(true);
    expect(validateUkVat('GB 999 9999 74').valid).toBe(false);
    expect(validateGstin('27AAPFU0939F1ZV').valid).toBe(true);
    expect(validateGstin('27AAPFU0939F1ZX').valid).toBe(false);
    expect(validateEin('12-3456789').valid).toBe(true);
    expect(validateEin('07-3456789').valid).toBe(false);
  });
});

describe('model output normalization', () => {
  it('cleans a messy model answer', () => {
    const { fields, meta } = normalizeModelOutput({
      document_type: 'invoice',
      vendor_name: { value: 'Northgate Stationery Ltd', confidence: 97, source: 'Northgate Stationery Ltd' },
      invoice_number: { value: 'NS-1042', confidence: 0.99 },
      invoice_date: { value: '03/11/2026', confidence: 0.9 },
      currency: { value: 'gbp', confidence: 0.8 },
      total: { value: '£443.40', confidence: 0.95 },
      line_items: [{ description: 'Paper', quantity: '10', unit_price: '24.50', amount: '245.00', confidence: 0.9 }],
      flags: [{ type: 'paid_stamp' }, { type: 'nonsense' }],
    }, 'UK');
    expect(fields.total).toBe(443.4);
    expect(fields.currency).toBe('GBP');
    expect(fields.invoiceDate).toBe('2026-11-03');
    expect(meta.invoiceDate.ambiguous).toBe(true);
    expect(meta['vendor.name'].confidence).toBe(0.97);
    expect(fields.lineItems[0].unitPrice).toBe(24.5);
  });
});
