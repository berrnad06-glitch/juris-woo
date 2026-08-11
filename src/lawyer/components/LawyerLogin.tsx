import { useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLawyerAuth } from '../context/LawyerAuthContext';
import '../../i18n';

export function LawyerLogin() {
  const { t } = useTranslation();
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
      setError(t('lawyer.login.error'));
      if (passwordRef.current) passwordRef.current.value = '';
    }
  }

  return (
    <div className="portal-login-shell">
      {/* Left panel */}
      <div className="portal-login-panel portal-login-panel--lawyer">
        <a href="/" className="portal-login-panel__logo-link">
          <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="portal-login-panel__logo" />
        </a>
        <div className="portal-login-panel__body">
          <div className="portal-login-panel__badge">{t('lawyer.brand.title')}</div>
          <h2 className="portal-login-panel__heading">Legal Review<br />Portal</h2>
          <p className="portal-login-panel__sub">Review AI-generated legal documents, approve or escalate cases, and collaborate with the JurisWoo team.</p>
          <ul className="portal-login-panel__features">
            <li>Document review & annotation</li>
            <li>Approve, reject or escalate</li>
            <li>Track your active caseload</li>
          </ul>
        </div>
        <p className="portal-login-panel__footer">For certified legal reviewers only</p>
      </div>

      {/* Right form */}
      <div className="portal-login-form-side">
        <div className="portal-login-card">
          <div className="portal-login-card__header">
            <h1 className="portal-login-card__title">{t('lawyer.brand.title')}</h1>
            <p className="portal-login-card__sub">{t('lawyer.brand.subtitle')}</p>
          </div>

          <form className="adm-login-form" onSubmit={handleSubmit}>
            <div className="adm-login-field">
              <label htmlFor="lwr-email">{t('lawyer.login.emailLabel')}</label>
              <input
                id="lwr-email"
                ref={emailRef}
                type="email"
                className="adm-login-input"
                placeholder={t('lawyer.login.emailPlaceholder')}
                autoComplete="username"
                autoFocus
              />
            </div>

            <div className="adm-login-field">
              <label htmlFor="lwr-password">{t('lawyer.login.passwordLabel')}</label>
              <div className="adm-login-input-wrap">
                <input
                  id="lwr-password"
                  ref={passwordRef}
                  type={showPw ? 'text' : 'password'}
                  className="adm-login-input"
                  placeholder={t('lawyer.login.passwordPlaceholder')}
                  autoComplete="current-password"
                />
                <button type="button" className="adm-login-toggle" onClick={() => setShowPw(v => !v)} tabIndex={-1}>
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && <p className="adm-login-error">{error}</p>}

            <button type="submit" className="adm-login-btn lwr-login-btn" disabled={loading}>
              {loading ? <span className="adm-login-spinner" /> : t('lawyer.login.submit')}
            </button>
          </form>

          <div className="portal-login-demo">
            <span className="portal-login-demo__label">Demo credentials</span>
            <div className="portal-login-demo__row">
              <span className="portal-login-demo__key">Email</span>
              <code>c.fontaine@juriswoo.com</code>
            </div>
            <div className="portal-login-demo__row">
              <span className="portal-login-demo__key">Password</span>
              <code>Reviewer@123</code>
            </div>
          </div>

          <a href="/" className="portal-login-back">{t('lawyer.login.back')}</a>
        </div>
      </div>
    </div>
  );
}
