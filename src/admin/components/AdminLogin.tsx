import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';

export function AdminLogin() {
  const { login } = useAdminAuth();
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    await new Promise(r => setTimeout(r, 600));
    const ok = login(password);
    setLoading(false);
    if (!ok) {
      setError('Incorrect password. Try again.');
      setPassword('');
    }
  }

  return (
    <div className="adm-login-shell">
      <div className="adm-login-card">
        <div className="adm-login-brand">
          <div className="adm-login-logo">JW</div>
          <div>
            <h1 className="adm-login-title">JurisWoo Admin</h1>
            <p className="adm-login-sub">Internal portal — authorized personnel only</p>
          </div>
        </div>

        <form className="adm-login-form" onSubmit={handleSubmit}>
          <div className="adm-login-field">
            <label htmlFor="adm-email">Email</label>
            <input
              id="adm-email"
              type="email"
              className="adm-login-input"
              defaultValue="admin@juriswoo.com"
              autoComplete="username"
            />
          </div>

          <div className="adm-login-field">
            <label htmlFor="adm-password">Password</label>
            <div className="adm-login-input-wrap">
              <input
                id="adm-password"
                type={showPw ? 'text' : 'password'}
                className="adm-login-input"
                placeholder="Enter admin password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
                autoFocus
              />
              <button
                type="button"
                className="adm-login-toggle"
                onClick={() => setShowPw(v => !v)}
                tabIndex={-1}
              >
                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {error && <p className="adm-login-error">{error}</p>}

          <button
            type="submit"
            className="adm-login-btn"
            disabled={!password || loading}
          >
            {loading ? (
              <span className="adm-login-spinner" />
            ) : (
              'Sign in to Admin'
            )}
          </button>
        </form>

        <a href="/" className="adm-login-back">← Back to JurisWoo</a>
      </div>
    </div>
  );
}
