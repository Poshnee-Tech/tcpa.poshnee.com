# 📞 TCPA Phone Number Verification

React + Vite frontend with a **Vercel Serverless Function** backend. This is a
full conversion of the original PHP tool — same functionality, same look & feel,
but the API keys now live only on the server (never in the browser).

## What it does

For a submitted phone number it checks two services and returns a combined
verdict:

1. **BlacklistAlliance** — flags the number if the response message contains
   `dnc`/`blacklist`, or the response code is one of
   `federal-dnc`, `prelitigation2`, `anti-telemarketing`.
2. **TCPA Litigator List** — flags the number if `results.is_bad_number === true`.

If either flags the number → **❌ Blacklisted - Do not Transfer** (with the TCPA
status appended when available). Otherwise → **✅ Clean: Safe to transfer**.

An **IP allowlist** is enforced in the serverless function (replaces the
original PHP 403 gate).

## Project structure

```
.
├── api/
│   └── check.js          # Vercel Serverless Function (all secrets + IP gate live here)
├── src/
│   ├── App.jsx           # The form + result UI
│   ├── main.jsx          # React entry point
│   └── index.css         # Styles ported verbatim from the original PHP
├── index.html            # Vite HTML entry
├── vite.config.js        # Vite config + local dev middleware for /api/check
├── vercel.json           # Vercel build config
├── .env.example          # Documents the required env vars
├── .gitignore
└── .vercelignore         # Keeps old PHP files out of the deploy
```

## Run locally

```bash
npm install
npm run dev
```

Then open the printed URL (default http://localhost:5173). Both the UI **and**
the `/api/check` endpoint work locally — the Vite dev server runs the same
serverless handler via a small middleware in `vite.config.js`.

A ready-to-use `.env` (with the original keys) is already included for local
dev. To start clean, copy `.env.example` to `.env` and fill in your own values.

## Environment variables

| Variable             | Description                                                        |
| -------------------- | ----------------------------------------------------------------- |
| `BLACKLIST_API_KEY`  | BlacklistAlliance API key (used in the Lookup URL).               |
| `TCPA_API_USERNAME`  | TCPA Litigator List Basic-Auth username.                          |
| `TCPA_API_PASSWORD`  | TCPA Litigator List Basic-Auth password.                          |
| `ALLOWED_IPS`        | Comma-separated allowlist for `/api/check`. Empty = allow all.    |

> These are read **only** in `api/check.js` via `process.env`. They are never
> sent to the browser. Do not prefix them with `VITE_`.

## Deploy to Vercel (free tier)

1. Push this folder to a Git repo (GitHub/GitLab/Bitbucket) and
   **Import Project** in Vercel — or run `vercel` with the Vercel CLI.
2. Vercel auto-detects Vite (build → `dist`) and turns `api/check.js` into a
   Serverless Function at `/api/check`.
3. In **Project → Settings → Environment Variables**, add the four variables
   above. For production, set:
   `ALLOWED_IPS=221.120.239.121,58.65.163.235`
4. Deploy. Done.

## Notes

- The original PHP files (`index.php`, `default.php`, `test-*.php`, `vendor/`,
  logs) are no longer used and are excluded from deployment via `.vercelignore`.
  You can delete them whenever you like.
- Unlike the PHP version, TLS verification is **not** disabled — Vercel's
  environment has valid CA certificates, so `cacert.pem` is no longer needed.
