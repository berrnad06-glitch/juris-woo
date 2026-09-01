import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PasswordField, passwordScore } from '../../components/auth/AuthShell';
import { useAuth } from '../../shared/context/AuthContext';

// Phase 6: shown in place of the whole lawyer portal (see routes/lawyer.tsx's
// LawyerGate) whenever mustChangePassword is true — a lawyer created via
// admin-lawyer-account (temp password, no SMTP flow) can't reach any other
// lawyer route until this resolves. Reuses the existing changePassword()
// from AuthContext (Phase 1) rather than duplicating its logic; that
// function also clears the must_change_password flag on success.
export function LawyerSetPasswordScreen() {
  const { t } = useTranslation();
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!current) {
      setError(t('lawyer.setPassword.errorEnterTemp'));
      return;
    }
    if (passwordScore(next) < 3) {
      setError(t('lawyer.setPassword.errorWeak'));
      return;
    }
    if (next !== confirm) {
      setError(t('lawyer.setPassword.errorMismatch'));
      return;
    }

    setSubmitting(true);
    const result = await changePassword(current, next);
    setSubmitting(false);
    if (!result.ok) {
      setError(t('lawyer.setPassword.errorIncorrectTemp'));
      return;
    }
    // No further action needed — clearing must_change_password refreshes
    // the session via onAuthStateChange, and LawyerGate re-renders into
    // the normal portal automatically.
  }

  return (
    <div className="jw-auth-split">
      <div className="jw-auth-form-side" style={{ margin: '0 auto' }}>
        <div className="jw-auth-card">
          <h1 className="jw-auth-title">{t('lawyer.setPassword.title')}</h1>
          <p className="jw-auth-sub">
            {t('lawyer.setPassword.subtitle')}
          </p>

          <form className="jw-auth-form" onSubmit={handleSubmit} noValidate>
            <PasswordField
              label={t('lawyer.setPassword.temporaryPasswordLabel')}
              value={current}
              onChange={v => { setCurrent(v); setError(''); }}
              visible={showCurrent}
              onToggle={() => setShowCurrent(v => !v)}
              autoComplete="current-password"
            />
            <PasswordField
              label={t('lawyer.setPassword.newPasswordLabel')}
              value={next}
              onChange={v => { setNext(v); setError(''); }}
              visible={showNext}
              onToggle={() => setShowNext(v => !v)}
              autoComplete="new-password"
            />
            <PasswordField
              label={t('lawyer.setPassword.confirmPasswordLabel')}
              value={confirm}
              onChange={v => { setConfirm(v); setError(''); }}
              visible={showConfirm}
              onToggle={() => setShowConfirm(v => !v)}
              autoComplete="new-password"
            />

            {error && <div className="jw-auth-error">{error}</div>}

            <button className="jw-btn jw-btn-primary jw-btn-full" type="submit" disabled={submitting}>
              {submitting ? t('lawyer.setPassword.submitting') : t('lawyer.setPassword.submit')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
