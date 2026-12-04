import { getActor } from './actor.js';

export class ApiError extends Error {
  constructor(message, status, hint) {
    super(message);
    this.status = status;
    this.hint = hint;
  }
}

async function request(path, { method = 'GET', body, signal } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      signal,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        'X-Vouch-Actor': encodeURIComponent(getActor() || 'Clerk'),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError('Could not reach the server. Check your connection.', 0);
  }
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const fallback = res.status === 413 ? 'File is too large for the server (max ~3 MB).' : res.status === 504 ? 'The reader took too long. Try again or use a smaller file.' : `Request failed (${res.status})`;
    throw new ApiError(data?.error || fallback, res.status, data?.hint);
  }
  return data;
}

const qs = (o) => {
  const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const api = {
  health: () => request('/api/health'),
  stats: () => request('/api/stats'),
  extract: (payload, signal) => request('/api/extract', { method: 'POST', body: payload, signal }),
  list: (filters = {}) => request('/api/invoices' + qs(filters)),
  get: (id) => request('/api/invoices' + qs({ id })),
  update: (id, fields) => request('/api/invoices' + qs({ id }), { method: 'PATCH', body: { fields } }),
  decide: (id, decision, note) => request('/api/invoices' + qs({ id, action: 'decide' }), { method: 'POST', body: { decision, note } }),
  setRegion: (id, region) => request('/api/invoices' + qs({ id, action: 'region' }), { method: 'POST', body: { region } }),
  remove: (id) => request('/api/invoices' + qs({ id }), { method: 'DELETE' }),
  removeAll: () => request('/api/invoices' + qs({ all: 1 }), { method: 'DELETE' }),
  vendors: () => request('/api/vendors'),
  settings: () => request('/api/settings'),
  saveSettings: (s) => request('/api/settings', { method: 'PUT', body: s }),
};
