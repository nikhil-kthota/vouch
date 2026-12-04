// Region rules. Everything that differs between the US, UK and India lives here,
// so the check engine itself stays region-agnostic.

const IN_FULL_RATES = [0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 12, 18, 28, 40];

export const REGIONS = {
  UK: {
    code: 'UK',
    name: 'United Kingdom',
    currency: 'GBP',
    locale: 'en-GB',
    dateOrder: 'DMY',
    taxName: 'VAT',
    taxIdName: 'VAT number',
    taxIdExample: 'GB 123 4567 89',
    // Standard, reduced, zero.
    validRates: [0, 5, 20],
    maxRate: 20,
    taxIdRequiredWhenTaxed: true,
    bankFields: { routing: 'Sort code', account: 'Account number' },
    approvalLimit: 10000,
  },
  US: {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    locale: 'en-US',
    dateOrder: 'MDY',
    taxName: 'Sales tax',
    taxIdName: 'EIN',
    taxIdExample: '12-3456789',
    // Sales tax is set by state + locality, so there is no fixed list. Highest combined
    // state+local rates sit a little above 10%; anything over the ceiling gets a look.
    validRates: null,
    maxRate: 11.5,
    taxIdRequiredWhenTaxed: false,
    bankFields: { routing: 'Routing number', account: 'Account number' },
    approvalLimit: 10000,
  },
  IN: {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    locale: 'en-IN',
    dateOrder: 'DMY',
    taxName: 'GST',
    taxIdName: 'GSTIN',
    taxIdExample: '27AAPFU0939F1ZV',
    // Full GST slabs (old and post-2025 reform) plus CGST/SGST halves, since an
    // intra-state invoice shows each half as its own line.
    validRates: [...new Set([...IN_FULL_RATES, ...IN_FULL_RATES.map((r) => r / 2)])].sort((a, b) => a - b),
    maxRate: 40,
    taxIdRequiredWhenTaxed: true,
    bankFields: { routing: 'IFSC', account: 'Account number' },
    approvalLimit: 500000,
  },
};

export const REGION_CODES = Object.keys(REGIONS);

export function getRegion(code) {
  return REGIONS[code] || REGIONS.UK;
}

// ---------- Tax ID validators ----------

/** UK VAT: GB + 9 digits (mod-97 check), GB + 12 digits (branch), or GD/HA + 3 digits. */
export function validateUkVat(input) {
  const v = String(input || '').toUpperCase().replace(/[\s.-]/g, '');
  const body = v.startsWith('GB') ? v.slice(2) : v;
  if (/^(GD|HA)\d{3}$/.test(body)) return { valid: true, normalized: 'GB' + body };
  if (!/^\d{9}(\d{3})?$/.test(body)) return { valid: false, reason: 'Expected GB followed by 9 or 12 digits' };
  const d = body.slice(0, 9).split('').map(Number);
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += d[i] * (8 - i);
  sum += d[7] * 10 + d[8];
  // HMRC accepts the original mod-97 scheme and the newer "mod 9755" scheme (+55).
  const ok = sum % 97 === 0 || (sum + 55) % 97 === 0;
  return ok
    ? { valid: true, normalized: 'GB' + body }
    : { valid: false, reason: 'Check digits do not match. Likely a typo or misread digit' };
}

const GST_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** India GSTIN: 2-digit state + PAN (10) + entity + 'Z' + checksum (base-36 Luhn variant). */
export function validateGstin(input) {
  const v = String(input || '').toUpperCase().replace(/\s/g, '');
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)) {
    return { valid: false, reason: 'Expected 15 characters: state code, PAN, entity number, Z, check digit' };
  }
  const state = Number(v.slice(0, 2));
  if (state < 1 || state > 38) return { valid: false, reason: `Unknown state code ${v.slice(0, 2)}` };
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = GST_CHARS.indexOf(v[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  const check = GST_CHARS[(36 - (sum % 36)) % 36];
  return check === v[14]
    ? { valid: true, normalized: v, stateCode: v.slice(0, 2) }
    // The state code is still usable: a wrong check character points to a typo elsewhere in the number.
    : { valid: false, stateCode: v.slice(0, 2), reason: 'Check character does not match. Likely a typo or misread character' };
}

const INVALID_EIN_PREFIXES = new Set(['00', '07', '08', '09', '17', '18', '19', '28', '29', '49', '69', '70', '78', '79', '89', '96', '97']);

/** US EIN: NN-NNNNNNN with an IRS-assigned prefix. */
export function validateEin(input) {
  const v = String(input || '').replace(/\s/g, '');
  if (!/^\d{2}-?\d{7}$/.test(v)) return { valid: false, reason: 'Expected 9 digits in the form 12-3456789' };
  const digits = v.replace('-', '');
  if (INVALID_EIN_PREFIXES.has(digits.slice(0, 2))) return { valid: false, reason: `${digits.slice(0, 2)} is not an IRS-assigned prefix` };
  return { valid: true, normalized: `${digits.slice(0, 2)}-${digits.slice(2)}` };
}

export function validateTaxId(regionCode, value) {
  if (regionCode === 'UK') return validateUkVat(value);
  if (regionCode === 'IN') return validateGstin(value);
  return validateEin(value);
}
