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
    <div className="portal-login-shell">
      {/* Left panel */}
      <div className="portal-login-panel portal-login-panel--admin">
        <a href="/" className="portal-login-panel__logo-link">
          <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="portal-login-panel__logo" />
        </a>
        <div className="portal-login-panel__body">
          <div className="portal-login-panel__badge">Admin Portal</div>
          <h2 className="portal-login-panel__heading">Internal<br />Operations Hub</h2>
          <p className="portal-login-panel__sub">Manage document queues, assign legal reviewers, and oversee all client activity from one place.</p>
          <ul className="portal-login-panel__features">
            <li>Real-time queue management</li>
            <li>Lawyer assignment & oversight</li>
            <li>Client account management</li>
          </ul>
        </div>
        <p className="portal-login-panel__footer">Authorized personnel only</p>
      </div>

      {/* Right form */}
      <div className="portal-login-form-side">
        <div className="portal-login-card">
          <div className="portal-login-card__header">
            <h1 className="portal-login-card__title">Admin sign in</h1>
            <p className="portal-login-card__sub">Internal portal — restricted access</p>
          </div>

          <form className="adm-login-form" onSubmit={handleSubmit}>
            <div className="adm-login-field">
              <label htmlFor="adm-email">Email address</label>
              <input
                id="adm-email"
                type="email"
                className="adm-login-input"
                defaultValue="admin@juriswoo.com"
                placeholder="admin@juriswoo.com"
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
                <button type="button" className="adm-login-toggle" onClick={() => setShowPw(v => !v)} tabIndex={-1}>
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && <p className="adm-login-error">{error}</p>}

            <button type="submit" className="adm-login-btn" disabled={!password || loading}>
              {loading ? <span className="adm-login-spinner" /> : 'Sign in to Admin'}
            </button>
          </form>

          <div className="portal-login-demo">
            <span className="portal-login-demo__label">Demo credentials</span>
            <div className="portal-login-demo__row">
              <span className="portal-login-demo__key">Email</span>
              <code>admin@juriswoo.com</code>
            </div>
            <div className="portal-login-demo__row">
              <span className="portal-login-demo__key">Password</span>
              <code>Password@123</code>
            </div>
          </div>

          <a href="/" className="portal-login-back">← Back to JurisWoo</a>
        </div>
      </div>
    </div>
  );
}
