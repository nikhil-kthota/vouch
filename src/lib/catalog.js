// Human-readable catalogue of every rule in lib/checks.js, for the landing page and Settings.
// Keep in step with the engine when adding a check.

export const CHECK_CATALOG = [
  {
    group: 'Duplicates & fraud',
    items: [
      { name: 'Same file uploaded twice', severity: 'stop', how: 'SHA-256 fingerprint of the original file' },
      { name: 'Same vendor + invoice number', severity: 'stop', how: '"Acme Ltd" = "ACME Limited", "INV-0042" = "42"' },
      { name: 'Invoice number one character off', severity: 'stop', how: 'Same vendor and amount, edit distance of 1' },
      { name: 'Same vendor and amount, close dates', severity: 'warn', how: 'Within a configurable window (45 days by default)' },
      { name: 'Bank details changed', severity: 'stop', how: 'Account differs from every earlier invoice by that vendor' },
      { name: 'Marked PAID', severity: 'stop', how: 'Stamp or note on the document' },
    ],
  },
  {
    group: 'Arithmetic',
    items: [
      { name: 'Lines add up to subtotal', severity: 'stop', how: 'Tolerance of a penny per line for rounding' },
      { name: 'Subtotal + tax + shipping − discount = total', severity: 'stop', how: 'Recomputed, never trusted from the page' },
      { name: 'Quantity × unit price = line amount', severity: 'warn', how: 'Every line, independently' },
      { name: 'Tax lines add up to tax total', severity: 'stop', how: '' },
      { name: 'Zero or negative total', severity: 'stop', how: 'Usually a credit note in disguise' },
      { name: 'Already part-paid', severity: 'warn', how: 'Pay the balance, not the total' },
    ],
  },
  {
    group: 'Tax',
    items: [
      { name: 'Rate is valid for the region', severity: 'warn', how: 'UK VAT 0/5/20%, India GST slabs, US ≤ 11.5%' },
      { name: 'Tax amount matches its rate', severity: 'warn', how: 'Per rate, including mixed-rate invoices' },
      { name: 'Supplier tax ID is genuine-looking', severity: 'warn', how: 'UK VAT mod-97, GSTIN checksum, EIN prefix' },
      { name: 'Tax charged without a tax ID', severity: 'warn', how: 'UK and India' },
      { name: 'CGST equals SGST, never with IGST', severity: 'warn', how: 'India only' },
      { name: 'Place of supply', severity: 'warn', how: 'GSTIN state codes vs IGST or CGST+SGST' },
    ],
  },
  {
    group: 'Document & dates',
    items: [
      { name: 'Not an invoice', severity: 'stop', how: 'Credit note, receipt, statement, quote, PO' },
      { name: 'Several invoices in one file', severity: 'stop', how: '' },
      { name: 'Ambiguous date (03/04 vs 04/03)', severity: 'warn', how: 'Read by region; both readings shown' },
      { name: 'Future-dated, due before issue, over a year old', severity: 'warn', how: '' },
      { name: 'Handwritten changes to figures or details', severity: 'stop', how: 'Reported by the reader' },
      { name: 'Copy or reminder marks, poor scan', severity: 'warn', how: 'Reported by the reader' },
      { name: 'Missing vendor, number, date or total', severity: 'warn', how: 'Missing total blocks payment' },
      { name: 'Low confidence on a key field', severity: 'warn', how: 'Threshold set in Settings' },
      { name: 'Foreign currency, over approval limit', severity: 'warn', how: '' },
    ],
  },
];

export const CHECK_COUNT = CHECK_CATALOG.reduce((n, g) => n + g.items.length, 0);
