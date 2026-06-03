import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// -----------------------------------------------------------------------------
// Local dev API middleware.
//
// In production, Vercel runs `api/check.js` as a real Serverless Function and
// routes `/api/check` to it automatically. The Vite dev server does NOT do that
// on its own, so this small plugin wires the SAME handler into `vite dev` so
// that `npm run dev` gives you a fully working app (frontend + API) locally.
// -----------------------------------------------------------------------------
function devApiPlugin() {
  return {
    name: 'dev-api-check',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/check')) return next();

        // Read the raw request body.
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const raw = Buffer.concat(chunks).toString('utf8');
        try {
          req.body = raw ? JSON.parse(raw) : {};
        } catch {
          req.body = {};
        }

        // Provide the Vercel-style res helpers the handler expects.
        res.status = (code) => {
          res.statusCode = code;
          return res;
        };
        res.json = (obj) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(obj));
          return res;
        };

        try {
          // Load the actual serverless handler and run it.
          const mod = await server.ssrLoadModule('/api/check.js');
          await mod.default(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Error: ' + err.message }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Load every env var (no prefix filter) from .env files and expose them to
  // process.env so the dev API handler can read its secrets locally.
  const env = loadEnv(mode, process.cwd(), '');
  for (const key in env) {
    if (process.env[key] === undefined) process.env[key] = env[key];
  }

  return {
    plugins: [react(), devApiPlugin()],
  };
});
