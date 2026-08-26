import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useClientAuth } from '../../shared/context/AuthContext';
import { PasswordField, passwordScore } from '../../components/auth/AuthShell';
import { QuotaBar } from '../../client/components/QuotaBar';
import { fetchPlans, formatAmount, type PlanRow } from '../../shared/lib/plans';
import { PLAN_NAMES, type LocalePlan } from './billing';
import { JURISDICTIONS } from '../../constants/wizardOptions';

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
  // Real price comes from the plans table (Phase 10).
  const [planRows, setPlanRows] = useState<PlanRow[] | null>(null);
  useEffect(() => {
    void fetchPlans().then(setPlanRows);
  }, []);

  // Phase 11: "choose your jurisdictions" — only meaningful when the plan
  // allows picking any (currently just Business). Initialized once from the
  // real column, same pattern as company/country above.
  const [jurisdictionPicks, setJurisdictionPicks] = useState<string[]>(user?.selected_jurisdictions ?? []);
  const [jurisdictionSaved, setJurisdictionSaved] = useState(false);
  const [jurisdictionError, setJurisdictionError] = useState('');

  if (!user) return null;

  function toggleJurisdiction(jurisdiction: string, cap: number) {
    setJurisdictionSaved(false);
    setJurisdictionPicks(picks => {
      if (picks.includes(jurisdiction)) return picks.filter(j => j !== jurisdiction);
      if (picks.length >= cap) return picks;
      return [...picks, jurisdiction];
    });
  }

  async function handleSaveJurisdictions() {
    setJurisdictionError('');
    const result = await updateProfile({ selected_jurisdictions: jurisdictionPicks });
    if (!result.ok) {
      setJurisdictionError(t('dashboard.account.jurisdictionsError'));
      return;
    }
    setJurisdictionSaved(true);
  }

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

  const planKey = user.plan;
  const planLocale = planKey ? (t(`pricing.plans.${planKey}`, { returnObjects: true }) as unknown as LocalePlan) : null;
  const planRow = planKey ? planRows?.find(r => r.id === planKey) : null;
  const realAmount = planRow ? formatAmount(planRow) : null;
  const planPrice = planLocale
    ? planKey === 'enterprise'
      ? planLocale.price
      : realAmount !== null
        ? `€${realAmount}`
        : null
    : null;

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

      <div>
        <h3 className="acct-card__heading">{t('dashboard.account.subscriptionTitle')}</h3>
        <div className="acct-billing-card">
          {!user.plan || !planLocale ? (
            <>
              <p className="acct-subtext">
                You don't have an active plan yet — choose one to start generating documents.
              </p>
              <div className="acct-billing-card__actions">
                <Link to="/dashboard/billing" className="jw-btn jw-btn-primary jw-btn-sm">
                  Choose a plan →
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="acct-billing-card__header">
                <span className="clt-quota-card__plan-tag">{user.plan}</span>
                <span className="acct-billing-card__price">
                  {planPrice}
                  {planLocale.period && <span className="acct-billing-card__unit">{planLocale.period}</span>}
                </span>
              </div>

              <div className="acct-billing-card__quotas">
                <div className="clt-quota-card">
                  <div className="clt-quota-card__header">
                    <span className="clt-quota-card__label">{t('dashboard.quota.standard')}</span>
                    <span className="clt-quota-card__count">
                      {user.docs_used_standard} {t('dashboard.quota.of')} {user.docs_quota_standard}
                    </span>
                  </div>
                  <QuotaBar used={user.docs_used_standard} total={user.docs_quota_standard} />
                </div>
                <div className="clt-quota-card">
                  <div className="clt-quota-card__header">
                    <span className="clt-quota-card__label">{t('dashboard.quota.premium')}</span>
                    <span className="clt-quota-card__count">
                      {user.docs_used_premium} {t('dashboard.quota.of')} {user.docs_quota_premium}
                    </span>
                  </div>
                  <QuotaBar used={user.docs_used_premium} total={user.docs_quota_premium} />
                </div>
              </div>

              <div className="acct-billing-card__actions">
                <Link to="/dashboard/billing" className="jw-btn jw-btn-primary jw-btn-sm">
                  {t('dashboard.account.manageBilling')} →
                </Link>
              </div>
            </>
          )}
        </div>
      </div>

      {planRow && planRow.choosable_jurisdiction_count > 0 && (
        <div className="acct-card">
          <h3 className="acct-card__heading">{t('dashboard.account.jurisdictionsTitle')}</h3>
          <p className="acct-subtext">
            {t('dashboard.account.jurisdictionsSub', { count: planRow.choosable_jurisdiction_count })}
          </p>

          <div className="acct-jurisdiction-section">
            <span className="acct-jurisdiction-section-label">
              {t('dashboard.account.jurisdictionsIncluded')}
            </span>
            <div className="acct-jurisdiction-chips">
              {planRow.fixed_jurisdictions.map(j => (
                <span key={j} className="jw-doctype-badge jw-doctype-badge--standard">{j}</span>
              ))}
            </div>
          </div>

          <div className="acct-jurisdiction-section">
            <span className="acct-jurisdiction-section-label">
              {t('dashboard.account.jurisdictionsChoose', {
                picked: jurisdictionPicks.length,
                cap: planRow.choosable_jurisdiction_count,
              })}
            </span>
            <div className="acct-jurisdiction-checks">
              {JURISDICTIONS.filter(j => !planRow.fixed_jurisdictions.includes(j)).map(j => {
                const checked = jurisdictionPicks.includes(j);
                const disabled = !checked && jurisdictionPicks.length >= planRow.choosable_jurisdiction_count;
                return (
                  <label key={j} className="acct-jurisdiction-check">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggleJurisdiction(j, planRow.choosable_jurisdiction_count)}
                    />
                    <span>{j}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {jurisdictionError && (
            <div className="jw-auth-error acct-jurisdiction-message">{jurisdictionError}</div>
          )}
          {jurisdictionSaved && (
            <div className="jw-success acct-jurisdiction-message">{t('dashboard.account.jurisdictionsSaved')}</div>
          )}

          <div className="acct-jurisdiction-actions">
            <button
              type="button"
              className="jw-btn jw-btn-primary jw-btn-sm"
              onClick={() => void handleSaveJurisdictions()}
            >
              {t('dashboard.account.saveButton')}
            </button>
          </div>
        </div>
      )}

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
