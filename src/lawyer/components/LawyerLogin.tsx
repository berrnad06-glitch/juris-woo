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
    <div className="adm-login-shell lwr-login-shell">
      <div className="adm-login-card">
        <div className="adm-login-brand">
          <div className="adm-login-logo lwr-login-logo">JW</div>
          <div>
            <h1 className="adm-login-title">{t('lawyer.brand.title')}</h1>
            <p className="adm-login-sub">{t('lawyer.brand.subtitle')}</p>
          </div>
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
            {loading ? <span className="adm-login-spinner" /> : t('lawyer.login.submit')}
          </button>
        </form>

        <a href="/" className="adm-login-back">{t('lawyer.login.back')}</a>
      </div>
    </div>
  );
}
