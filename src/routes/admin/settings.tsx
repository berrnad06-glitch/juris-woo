import { createFileRoute } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAdminAuth } from '../../shared/context/AuthContext';
import { passwordScore } from '../../components/auth/AuthShell';

export const Route = createFileRoute('/admin/settings')({
  component: AdminSettings,
});

function AdmPasswordField({
  label,
  value,
  onChange,
  visible,
  onToggle,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  visible: boolean;
  onToggle: () => void;
  autoComplete: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="adm-login-field">
      <label>{label}</label>
      <div className="adm-login-input-wrap">
        <input
          className="adm-login-input"
          type={visible ? 'text' : 'password'}
          value={value}
          autoComplete={autoComplete}
          onChange={e => onChange(e.target.value)}
        />
        <button
          type="button"
          className="adm-login-toggle"
          onClick={onToggle}
          aria-label={visible ? t('admin.settingsPage.hidePassword') : t('admin.settingsPage.showPassword')}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}

function AdminSettings() {
  const { t } = useTranslation();
  const { admin, changePassword } = useAdminAuth();

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  if (!admin) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSuccess(false);

    if (!current) {
      setError(t('admin.settingsPage.errorEnterCurrent'));
      return;
    }
    if (passwordScore(next) < 3) {
      setError(t('admin.settingsPage.errorWeakPassword'));
      return;
    }
    if (next !== confirm) {
      setError(t('admin.settingsPage.errorMismatch'));
      return;
    }

    const result = await changePassword(current, next);
    if (!result.ok) {
      setError(t('admin.settingsPage.errorIncorrectCurrent'));
      return;
    }

    setError('');
    setSuccess(true);
    setCurrent('');
    setNext('');
    setConfirm('');
  }

  const initials = admin.name
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="adm-settings">

      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('admin.settingsPage.adminProfile')}</h2>
        </div>
        <div className="adm-account-profile">
          <div className="adm-account-profile__avatar">{initials}</div>
          <div className="adm-account-profile__info">
            <span className="adm-account-profile__name">{admin.name}</span>
            <span className="adm-account-profile__email">{admin.email}</span>
            <span className="adm-account-profile__role">{admin.role}</span>
          </div>
        </div>
      </section>

      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('admin.settingsPage.password')}</h2>
        </div>
        <form className="adm-settings-form" onSubmit={handleSubmit}>
          <AdmPasswordField
            label={t('admin.settingsPage.currentPassword')}
            value={current}
            onChange={v => { setCurrent(v); setError(''); }}
            visible={showCurrent}
            onToggle={() => setShowCurrent(v => !v)}
            autoComplete="current-password"
          />
          <AdmPasswordField
            label={t('admin.settingsPage.newPassword')}
            value={next}
            onChange={v => { setNext(v); setError(''); }}
            visible={showNext}
            onToggle={() => setShowNext(v => !v)}
            autoComplete="new-password"
          />
          <AdmPasswordField
            label={t('admin.settingsPage.confirmPassword')}
            value={confirm}
            onChange={v => { setConfirm(v); setError(''); }}
            visible={showConfirm}
            onToggle={() => setShowConfirm(v => !v)}
            autoComplete="new-password"
          />

          {error && <p className="adm-login-error">{error}</p>}
          {success && <p className="adm-login-success">{t('admin.settingsPage.success')}</p>}

          <button type="submit" className="adm-btn adm-btn--primary">
            {t('admin.settingsPage.updatePassword')}
          </button>
        </form>
      </section>

    </div>
  );
}
