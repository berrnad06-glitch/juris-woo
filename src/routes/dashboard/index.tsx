import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useClient } from '../../client/context/ClientContext';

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

  const inProgress = documents.filter(d => IN_PROGRESS.includes(d.status)).length;
  const finalized = documents.filter(d => d.status === 'approved' || d.status === 'delivered').length;
  const inVerification = documents.filter(d => IN_VERIFICATION.includes(d.status)).length;

  return (
    <div className="clt-dashboard">
      <div className="clt-overview-head">
        <h1 className="jw-h2">{t('dashboard.overview.title')}</h1>
        <p className="jw-h2-sub">{t('dashboard.overview.subtitle')}</p>
      </div>

      {/* Billing cleanup phase: the subscription quota/plan card was removed
          from here — documents are billed per-document now (R2), not gated
          by a quota, so "0 of 0 remaining" + a "choose a plan" link would be
          actively misleading for the common pay-per-document client. The
          document-status stats below already reflect real activity. */}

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
