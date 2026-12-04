import { getRegion } from '../../lib/regions.js';

export function money(n, currency, regionCode) {
  if (n === null || n === undefined || n === '') return '—';
  const region = getRegion(regionCode);
  try {
    return new Intl.NumberFormat(region.locale, { style: 'currency', currency: currency || region.currency }).format(n);
  } catch {
    return Number(n).toFixed(2);
  }
}

export function moneyCompact(n, currency, regionCode) {
  const region = getRegion(regionCode);
  try {
    return new Intl.NumberFormat(region.locale, { style: 'currency', currency: currency || region.currency, notation: 'compact', maximumFractionDigits: 1 }).format(n);
  } catch {
    return String(n);
  }
}

export function date(iso, regionCode, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(getRegion(regionCode).locale, opts).format(d);
}

export function dateTime(iso, regionCode) {
  return date(iso, regionCode, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function relative(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} d ago`;
  return date(iso);
}

export const VERDICT = {
  ready: { label: 'Ready to approve', short: 'Ready', tone: 'ok' },
  review: { label: 'Needs review', short: 'Review', tone: 'warn' },
  blocked: { label: 'Do not pay', short: 'Do not pay', tone: 'stop' },
};

export const DECISION = {
  pending: { label: 'Awaiting decision' },
  approved: { label: 'Approved' },
  rejected: { label: 'Rejected' },
  escalated: { label: 'Escalated' },
};
