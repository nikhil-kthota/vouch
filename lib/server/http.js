// Tiny helpers so each API route stays a few lines long.

export function actorOf(req) {
  const raw = req.headers?.['x-vouch-actor'];
  const name = Array.isArray(raw) ? raw[0] : raw;
  return name ? decodeURIComponent(String(name)).slice(0, 60) : 'Clerk';
}

export function bodyOf(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

export function route(handlers) {
  return async (req, res) => {
    const fn = handlers[req.method];
    if (!fn) {
      res.setHeader('Allow', Object.keys(handlers).join(', '));
      return res.status(405).json({ error: `Method ${req.method} not allowed` });
    }
    try {
      const out = await fn(req, res);
      if (!res.writableEnded) res.status(200).json(out ?? { ok: true });
    } catch (err) {
      const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      if (status >= 500) console.error('[api]', err);
      res.status(status).json({ error: status === 500 ? 'Something went wrong on the server.' : err.message, hint: err.hint || (status === 500 ? String(err.message || '').slice(0, 200) : undefined) });
    }
  };
}

export function notFound() {
  return Object.assign(new Error('Invoice not found'), { status: 404 });
}
