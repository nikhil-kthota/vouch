import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Local dev shim for Vercel serverless functions.
 * Requests to /api/<name> are routed to the default export of api/<name>.js,
 * with a minimal Vercel-style req/res (req.query, req.body, res.status().json()).
 * In production Vercel runs those files natively, so this only affects `npm run dev`.
 */
function vercelApiDev() {
  return {
    name: 'vercel-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next();
        const url = new URL(req.url, 'http://localhost');
        const name = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
        if (!/^[a-z-]+$/.test(name)) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${name}.js`);
          const chunks = [];
          for await (const c of req) chunks.push(c);
          const raw = Buffer.concat(chunks).toString('utf8');
          req.query = Object.fromEntries(url.searchParams);
          try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
          res.status = (code) => { res.statusCode = code; return res; };
          res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); return res; };
          await mod.default(req, res);
        } catch (err) {
          server.ssrFixStacktrace?.(err);
          console.error(err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Dev server error', detail: String(err?.message || err) }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Expose .env values (including non-VITE_ ones) to the API shim only. Never to the client bundle.
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    plugins: [react(), vercelApiDev()],
    server: { port: 5173 },
  };
});
