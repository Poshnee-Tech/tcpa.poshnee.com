import { useState } from 'react';

export default function App() {
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState(null); // { blacklisted, message, detail }
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setResult(null);

    // Strip non-digits, same as the original preg_replace('/[^0-9]/', '', ...).
    const cleaned = phone.replace(/[^0-9]/g, '');
    if (!cleaned) return;

    setLoading(true);
    try {
      const resp = await fetch('/api/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleaned }),
      });
      const data = await resp.json();

      if (!resp.ok) {
        setError(data.error || `Request failed (${resp.status})`);
      } else {
        setResult(data);
      }
    } catch (err) {
      setError('Error: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container">
      <h2>Number Check</h2>

      <form onSubmit={handleSubmit}>
        <label>Phone Number:</label>
        <input
          type="text"
          name="phone"
          required
          placeholder="e.g. 1234567890"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />

        <button type="submit" disabled={loading}>
          {loading ? 'Checking…' : 'Verify'}
        </button>
      </form>

      {error && (
        <div className="status">
          <div className="box danger">{error}</div>
        </div>
      )}

      {result && !error && (
        <div className="status">
          <div className={`box ${result.blacklisted ? 'danger' : 'safe'}`}>
            {result.blacklisted ? (
              <span className="status-blink">
                {result.message}
                {result.detail ? ` (${result.detail})` : ''}
              </span>
            ) : (
              <span className="status-clean">{result.message}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
