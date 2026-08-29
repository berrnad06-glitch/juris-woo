import { createFileRoute } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useClientAuth } from '../../shared/context/AuthContext';
import { PasswordField, passwordScore } from '../../components/auth/AuthShell';
import { PLAN_NAMES } from '../../shared/lib/planConstants';

export const Route = createFileRoute('/dashboard/account')({
  component: AccountPage,
});

function AccountPage() {
  const { t } = useTranslation();
  const { user, changePassword, updateProfile } = useClientAuth();

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const [company, setCompany] = useState(user?.company ?? '');
  const [country, setCountry] = useState(user?.country ?? '');
  const [profileSaved, setProfileSaved] = useState(false);

  if (!user) return null;

  async function handleProfileSave(e: FormEvent) {
    e.preventDefault();
    await updateProfile({ company, country });
    setProfileSaved(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSuccess(false);

    if (!current) {
      setError(t('dashboard.account.errorRequired'));
      return;
    }
    if (passwordScore(next) < 3) {
      setError(t('dashboard.account.errorWeak'));
      return;
    }
    if (next !== confirm) {
      setError(t('dashboard.account.errorMismatch'));
      return;
    }

    const result = await changePassword(current, next);
    if (!result.ok) {
      setError(t('dashboard.account.errorWrongCurrent'));
      return;
    }

    setError('');
    setSuccess(true);
    setCurrent('');
    setNext('');
    setConfirm('');
  }

  const initials = user.name
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="clt-account-page">

      <div className="acct-card">
        <h3 className="acct-card__heading">{t('dashboard.account.profileTitle')}</h3>
        <div className="clt-account-profile">
          <div className="clt-account-profile__avatar">{initials}</div>
          <div className="clt-account-profile__info">
            <span className="clt-account-profile__name">{user.name}</span>
            <span className="clt-account-profile__email">{user.email}</span>
            <span className="clt-account-profile__plan">
              {user.plan ? `${PLAN_NAMES[user.plan]} plan` : 'No active plan'}
            </span>
          </div>
        </div>
      </div>

      <div className="acct-card">
        <h3 className="acct-card__heading">{t('dashboard.account.detailsTitle')}</h3>
        <form className="clt-account-form" onSubmit={handleProfileSave}>
          <div className="jw-field">
            <label className="jw-label">{t('dashboard.account.companyLabel')}</label>
            <input
              className="jw-input"
              value={company}
              onChange={e => { setCompany(e.target.value); setProfileSaved(false); }}
            />
          </div>
          <div className="jw-field">
            <label className="jw-label">{t('dashboard.account.emailLabel')}</label>
            <input className="jw-input" value={user.email} readOnly />
          </div>
          <div className="jw-field">
            <label className="jw-label">{t('dashboard.account.countryLabel')}</label>
            <input
              className="jw-input"
              value={country}
              onChange={e => { setCountry(e.target.value); setProfileSaved(false); }}
            />
          </div>
          {profileSaved && <div className="jw-success">{t('dashboard.account.profileSaved')}</div>}
          <button type="submit" className="jw-btn jw-btn-primary">
            {t('dashboard.account.saveButton')}
          </button>
        </form>
      </div>

      <div className="acct-card">
        <h3 className="acct-card__heading">{t('dashboard.account.passwordTitle')}</h3>
        <p className="acct-subtext">{t('dashboard.account.passwordSub')}</p>

        <form className="jw-auth-form clt-account-form" onSubmit={handleSubmit}>
          <PasswordField
            label={t('dashboard.account.currentPassword')}
            value={current}
            onChange={v => { setCurrent(v); setError(''); }}
            visible={showCurrent}
            onToggle={() => setShowCurrent(v => !v)}
            autoComplete="current-password"
          />
          <PasswordField
            label={t('dashboard.account.newPassword')}
            value={next}
            onChange={v => { setNext(v); setError(''); }}
            visible={showNext}
            onToggle={() => setShowNext(v => !v)}
            autoComplete="new-password"
          />
          <PasswordField
            label={t('dashboard.account.confirmPassword')}
            value={confirm}
            onChange={v => { setConfirm(v); setError(''); }}
            visible={showConfirm}
            onToggle={() => setShowConfirm(v => !v)}
            autoComplete="new-password"
          />

          {error && <div className="jw-auth-error">{error}</div>}
          {success && <div className="jw-success">{t('dashboard.account.successMessage')}</div>}

          <button type="submit" className="jw-btn jw-btn-primary jw-btn-full">
            {t('dashboard.account.updateButton')}
          </button>
        </form>
      </div>

    </div>
  );
}
