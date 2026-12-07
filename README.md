# 📞 TCPA Phone Number Verification

React + Vite frontend with a **Vercel Serverless Function** backend. This is a
full conversion of the original PHP tool — same functionality, same look & feel,
but the API keys now live only on the server (never in the browser).

## What it does

For a submitted phone number (7–15 digits, otherwise **⚠️ Invalid Phone Number**)
it checks two services in parallel. The logic mirrors `index.php`:

1. **BlacklistAlliance** (v3 Lookup)
   - **bad** if the message contains `dnc`/`blacklist`, or the code is one of
     `federal-dnc`, `prelitigation2`, `anti-telemarketing`
   - **clean** only if the reply has `status: "success"` and none of the above
   - **error** on HTTP error, redirect, invalid JSON, timeout, an unrecognised
     reply or a non-success `status`
2. **TCPA Litigator List** (`/scrub/phone/`, JSON body, `type: "all"`)
   - **bad** if `results.is_bad_number` is true (`true`/`1`/`"1"`/`"true"`), or
     `results.status_array` / `results.status` mention
     dnc, blacklist, litigator, complainer or prelitigation
   - **clean** only if `results.clean` is true
   - **unknown** otherwise; **error** on HTTP error, redirect, invalid JSON,
     timeout or a missing `results` object

Final verdict:

| Condition | Result |
| --- | --- |
| Either service says **bad** | ❌ Blacklisted - Do Not Transfer |
| **Both** services say **clean** | ✅ Clean: Safe to Transfer |
| Anything else (error / unknown / timeout) | ⚠️ Unable to Verify - Do Not Transfer |

A number is never shown as safe unless both services positively confirm it.
API failures are logged to the Vercel function logs.

An **IP allowlist** is enforced in the serverless function (replaces the
original PHP 403 gate). On Vercel production and preview, an empty `ALLOWED_IPS` blocks everyone.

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
| `ALLOWED_IPS`        | Comma-separated allowlist for `/api/check`. Empty = allow all locally, block all on Vercel production/preview. |

> These are read **only** in `api/check.js` via `process.env`. They are never
> sent to the browser. Do not prefix them with `VITE_`.

## Deploy to Vercel (free tier)

1. Push this folder to a Git repo (GitHub/GitLab/Bitbucket) and
   **Import Project** in Vercel — or run `vercel` with the Vercel CLI.
2. Vercel auto-detects Vite (build → `dist`) and turns `api/check.js` into a
   Serverless Function at `/api/check`.
3. In **Project → Settings → Environment Variables**, add the four variables
   above. For production, set:
4. Deploy. Done.

## Notes

- The original PHP files (`index.php`, `default.php`, `test-*.php`, `vendor/`,
  logs) are no longer used and are excluded from deployment via `.vercelignore`.
  You can delete them whenever you like.
- TLS verification is enabled (as in the current `index.php`); Vercel's
  environment has valid CA certificates, so `cacert.pem` is no longer needed.
- The PHP leftovers are also in `.gitignore` because they contain hard-coded
  API keys and phone-number logs.
