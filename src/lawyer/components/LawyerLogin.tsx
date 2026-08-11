import { useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useLawyerAuth } from '../context/LawyerAuthContext';

export function LawyerLogin() {
  const { login } = useLawyerAuth();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const email = emailRef.current?.value ?? '';
    const password = passwordRef.current?.value ?? '';
    setError('');
    setLoading(true);
    await new Promise(r => setTimeout(r, 600));
    const ok = login(email, password);
    setLoading(false);
    if (!ok) {
      setError('Invalid email or password.');
      if (passwordRef.current) passwordRef.current.value = '';
    }
  }

  return (
    <div className="adm-login-shell lwr-login-shell">
      <div className="adm-login-card">
        <div className="adm-login-brand">
          <div className="adm-login-logo lwr-login-logo">JW</div>
          <div>
            <h1 className="adm-login-title">Reviewer Portal</h1>
            <p className="adm-login-sub">Legal team — authorized reviewers only</p>
          </div>
        </div>

        <form className="adm-login-form" onSubmit={handleSubmit}>
          <div className="adm-login-field">
            <label htmlFor="lwr-email">Reviewer email</label>
            <input
              id="lwr-email"
              ref={emailRef}
              type="email"
              className="adm-login-input"
              placeholder="your.name@juriswoo.com"
              autoComplete="username"
              autoFocus
            />
          </div>

          <div className="adm-login-field">
            <label htmlFor="lwr-password">Password</label>
            <div className="adm-login-input-wrap">
              <input
                id="lwr-password"
                ref={passwordRef}
                type={showPw ? 'text' : 'password'}
                className="adm-login-input"
                placeholder="Enter reviewer password"
                autoComplete="current-password"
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
            className="adm-login-btn lwr-login-btn"
            disabled={loading}
          >
            {loading ? <span className="adm-login-spinner" /> : 'Sign in to Reviewer Portal'}
          </button>
        </form>

        <a href="/" className="adm-login-back">← Back to JurisWoo</a>
      </div>
    </div>
  );
}
