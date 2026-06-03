// api/check.js
// -----------------------------------------------------------------------------
// Vercel Serverless Function — TCPA / Blacklist phone-number verification.
//
// This is the secure backend. ALL secrets (API keys / credentials) are read
// from environment variables via process.env and are NEVER sent to the browser.
// The IP allowlist is also enforced here, exactly like the original PHP gate.
// -----------------------------------------------------------------------------

// Codes that the original PHP version treated as a blacklist hit.
const BLACKLIST_CODES = ['federal-dnc', 'prelitigation2', 'anti-telemarketing'];

// Pull the real client IP out of the request. On Vercel the client IP is in
// the `x-forwarded-for` header (possibly a comma-separated proxy chain — the
// first entry is the original client).
function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff) {
    return String(xff).split(',')[0].trim();
  }
  return (
    req.headers['x-real-ip'] ||
    (req.socket && req.socket.remoteAddress) ||
    (req.connection && req.connection.remoteAddress) ||
    ''
  );
}

// Mirrors the original `in_array($visitor_ip, $allowed_ips)` gate.
// Configure the allowlist via the ALLOWED_IPS env var (comma-separated).
// If ALLOWED_IPS is empty/unset, all IPs are allowed (convenient for local dev).
function isIpAllowed(req) {
  const allowed = (process.env.ALLOWED_IPS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (allowed.length === 0) return true;

  const ip = getClientIp(req);
  // Normalize IPv6-mapped IPv4 addresses, e.g. "::ffff:1.2.3.4" -> "1.2.3.4".
  const normalized = ip.replace(/^::ffff:/, '');

  return allowed.includes(ip) || allowed.includes(normalized);
}

export default async function handler(req, res) {
  // ---------------------------------------------------------------------------
  // IP allowlist (replaces the original 403 "Access denied" gate)
  // ---------------------------------------------------------------------------
  if (!isIpAllowed(req)) {
    return res
      .status(403)
      .json({ error: 'Access denied. Your IP is blocked.' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  // Body may arrive already parsed (Vercel) or as a raw string — handle both.
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  // Strip everything except digits, just like preg_replace('/[^0-9]/', '', ...).
  const phone = String((body && body.phone) || '').replace(/[^0-9]/g, '');

  if (!phone) {
    return res.status(400).json({ error: 'Phone number is required.' });
  }

  try {
    // -------------------------------------------------------------------------
    // 1) BlacklistAlliance API
    // -------------------------------------------------------------------------
    const blKey = process.env.BLACKLIST_API_KEY;
    const blUrl =
      `https://api.blacklistalliance.net/standard/api/v3/Lookup/key/` +
      `${blKey}/phone/${phone}/response/json`;

    const blResp = await fetch(blUrl);
    const blText = await blResp.text();

    let blData;
    try {
      blData = JSON.parse(blText);
    } catch (e) {
      throw new Error('JSON Decode Error: ' + e.message);
    }

    const codes = blData.code
      ? String(blData.code)
          .toLowerCase()
          .split(',')
          .map((c) => c.trim())
      : [];

    const message = String(blData.message || '');
    const isBlacklisted =
      message.toLowerCase().includes('dnc') ||
      message.toLowerCase().includes('blacklist') ||
      BLACKLIST_CODES.some((code) => codes.includes(code));

    // -------------------------------------------------------------------------
    // 2) TCPA Litigator List API (HTTP Basic Auth)
    // -------------------------------------------------------------------------
    const tcpaUser = process.env.TCPA_API_USERNAME;
    const tcpaPass = process.env.TCPA_API_PASSWORD;
    const auth = Buffer.from(`${tcpaUser}:${tcpaPass}`).toString('base64');

    const form = new URLSearchParams();
    form.set('type', JSON.stringify(['tcpa', 'dnc']));
    form.set('phone_number', phone);
    form.set('contact_name', 'Unknown');

    let tcpaData = {};
    try {
      const tcpaResp = await fetch(
        'https://api.tcpalitigatorlist.com/scrub/phone/',
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      const tcpaText = await tcpaResp.text();
      tcpaData = tcpaText ? JSON.parse(tcpaText) : {};
    } catch {
      // A TCPA failure should not crash the whole lookup (matches the original
      // behaviour where a missing TCPA result simply isn't flagged).
      tcpaData = {};
    }

    const isTCPABad =
      !!tcpaData &&
      !!tcpaData.results &&
      tcpaData.results.is_bad_number === true;

    // -------------------------------------------------------------------------
    // Combine both results (same logic & wording as the PHP version)
    // -------------------------------------------------------------------------
    const blacklisted = Boolean(isBlacklisted || isTCPABad);

    let detail = '';
    if (isTCPABad && tcpaData.results && tcpaData.results.status) {
      detail = String(tcpaData.results.status);
    }

    return res.status(200).json({
      phone,
      blacklisted,
      detail,
      message: blacklisted
        ? '❌ Blacklisted - Do not Transfer'
        : '✅ Clean: Safe to transfer',
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error: ' + err.message });
  }
}
