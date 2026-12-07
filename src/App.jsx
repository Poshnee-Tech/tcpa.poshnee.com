import { useState } from 'react';

const PHONE_MIN_DIGITS = 7;
const PHONE_MAX_DIGITS = 15;

// Result status (from /api/check) -> box style.
const BOX_CLASS = {
  blacklisted: 'danger',
  clean: 'safe',
  unverified: 'warning',
  invalid: 'warning',
};

export default function App() {
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState(null); // { status, message, detail }
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setResult(null);

    // Strip non-digits, same as index.php's preg_replace('/[^0-9]/', '', ...).
    const cleaned = phone.replace(/[^0-9]/g, '');
    setPhone(cleaned);

    if (cleaned.length < PHONE_MIN_DIGITS || cleaned.length > PHONE_MAX_DIGITS) {
      setResult({ phone: cleaned, status: 'invalid', message: '⚠️ Invalid Phone Number', detail: '' });
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleaned }),
      });

      let data = null;
      try {
        data = await resp.json();
      } catch {
        // Non-JSON reply (e.g. a platform timeout page).
      }

      if (data && data.status) {
        setResult(data);
      } else {
        setError(
          (data && data.error) ||
            `⚠️ Unable to Verify - Do Not Transfer (request failed: ${resp.status})`
        );
      }
    } catch (err) {
      setError('⚠️ Unable to Verify - Do Not Transfer (' + err.message + ')');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container">
      <h2>📞 Number Check</h2>

      <form onSubmit={handleSubmit}>
        <label>Phone Number:</label>
        <input
          type="text"
          name="phone"
          required
          placeholder="e.g. 1234567890"
          value={phone}
          disabled={loading}
          onChange={(e) => {
            // A result always belongs to the number that was checked —
            // clear it as soon as the number is edited.
            setPhone(e.target.value);
            setResult(null);
            setError('');
          }}
        />

        <button type="submit" disabled={loading}>
          {loading ? 'Checking…' : 'Verify'}
        </button>
      </form>

      {error && (
        <div className="status">
          <div className="box warning">{error}</div>
        </div>
      )}

      {result && !error && (
        <div className="status">
          <div className={`box ${BOX_CLASS[result.status] || 'warning'}`}>
            {result.phone && <div className="checked-phone">{result.phone}</div>}
            <span className={result.status === 'blacklisted' ? 'status-blink' : undefined}>
              {result.message}
            </span>
            {result.detail && <div className="detail">{result.detail}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
