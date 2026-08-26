import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useClient } from '../../client/context/ClientContext';
import { useClientAuth } from '../../shared/context/AuthContext';
import { QuotaBar } from '../../client/components/QuotaBar';

export const Route = createFileRoute('/dashboard/')({
  component: DashboardOverview,
});

const IN_PROGRESS: readonly string[] = [
  'received', 'generating', 'generated', 'submitted', 'pending_review', 'in_review', 'escalated',
];
const IN_VERIFICATION: readonly string[] = ['submitted', 'pending_review', 'in_review', 'escalated'];

function DashboardOverview() {
  const { t } = useTranslation();
  const { documents } = useClient();
  const { user } = useClientAuth();

  const inProgress = documents.filter(d => IN_PROGRESS.includes(d.status)).length;
  const finalized = documents.filter(d => d.status === 'approved' || d.status === 'delivered').length;
  const inVerification = documents.filter(d => IN_VERIFICATION.includes(d.status)).length;

  return (
    <div className="clt-dashboard">
      <div className="clt-overview-head">
        <h1 className="jw-h2">{t('dashboard.overview.title')}</h1>
        <p className="jw-h2-sub">{t('dashboard.overview.subtitle')}</p>
      </div>

      {user && (
        <section className="clt-quota-section">
          <h2 className="clt-section-title">{t('dashboard.quota.title')}</h2>
          <div className="clt-quota-grid">
            <div className="clt-quota-card">
              <div className="clt-quota-card__header">
                <span className="clt-quota-card__label">{t('dashboard.quota.standard')}</span>
                <span className="clt-quota-card__count">
                  {user.docs_used_standard} {t('dashboard.quota.of')} {user.docs_quota_standard}
                </span>
              </div>
              <QuotaBar used={user.docs_used_standard} total={user.docs_quota_standard} />
              <span className="clt-quota-card__sub">
                {user.docs_quota_standard - user.docs_used_standard} remaining
              </span>
            </div>

            <div className="clt-quota-card">
              <div className="clt-quota-card__header">
                <span className="clt-quota-card__label">{t('dashboard.quota.premium')}</span>
                <span className="clt-quota-card__count">
                  {user.docs_used_premium} {t('dashboard.quota.of')} {user.docs_quota_premium}
                </span>
              </div>
              <QuotaBar used={user.docs_used_premium} total={user.docs_quota_premium} />
              <span className="clt-quota-card__sub">
                {user.docs_quota_premium - user.docs_used_premium} remaining
              </span>
            </div>

            <div className="clt-quota-card clt-quota-card--plan">
              <span className="clt-quota-card__plan-tag">{user.plan ?? 'No plan'}</span>
              <span className="clt-quota-card__plan-label">
                {user.plan ? 'Current plan' : 'No active subscription'}
              </span>
              <Link to="/dashboard/billing" className="clt-quota-card__plan-link">
                {user.plan ? 'Upgrade →' : 'Choose a plan →'}
              </Link>
            </div>
          </div>
        </section>
      )}

      <div className="clt-overview-stats">
        <div className="clt-overview-card">
          <span className="clt-overview-card__label">{t('dashboard.overview.card1Label')}</span>
          <span className="clt-overview-card__kpi">{inProgress}</span>
          <p className="clt-overview-card__body">
            {inProgress === 1
              ? t('dashboard.overview.card1BodyOne')
              : t('dashboard.overview.card1BodyMany', { count: inProgress })}
          </p>
        </div>
        <div className="clt-overview-card">
          <span className="clt-overview-card__label">{t('dashboard.overview.card2Label')}</span>
          <span className="clt-overview-card__kpi">{finalized}</span>
          <p className="clt-overview-card__body">{t('dashboard.overview.card2Body')}</p>
        </div>
        <div className="clt-overview-card">
          <span className="clt-overview-card__label">{t('dashboard.overview.card3Label')}</span>
          <span className="clt-overview-card__kpi">{inVerification}</span>
          <p className="clt-overview-card__body">
            {inVerification === 1
              ? t('dashboard.overview.card3BodyOne')
              : t('dashboard.overview.card3BodyMany', { count: inVerification })}
          </p>
        </div>
      </div>

      <div className="clt-create-card">
        <h2>{t('dashboard.overview.createTitle')}</h2>
        <p>{t('dashboard.overview.createBody')}</p>
        <Link to="/dashboard/new" className="jw-btn jw-btn-primary">
          {t('dashboard.overview.createCta')}
        </Link>
      </div>
    </div>
  );
}
