import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  FileClock,
  CheckCircle2,
  ShieldCheck,
  PlusCircle,
  ArrowRight,
  Sparkles,
  Shield,
  FileSignature,
  Users,
  Briefcase,
  ChevronRight,
  FileText,
  Clock,
  Building2,
} from 'lucide-react';
import { useClient } from '../../client/context/ClientContext';
import { StatusBadge, ResumePaymentAction } from './documents';

export const Route = createFileRoute('/dashboard/')({
  component: DashboardOverview,
});

const IN_PROGRESS: readonly string[] = [
  'received', 'generating', 'generated', 'submitted', 'pending_review', 'in_review', 'escalated',
];
const IN_VERIFICATION: readonly string[] = ['submitted', 'pending_review', 'in_review', 'escalated'];

const TEMPLATE_CONFIGS = [
  { key: 'nda', icon: Shield },
  { key: 'service', icon: FileSignature },
  { key: 'partnership', icon: Users },
  { key: 'freelance', icon: Briefcase },
] as const;

function DashboardOverview() {
  const { t } = useTranslation();
  const { documents } = useClient();

  const quickTemplates = TEMPLATE_CONFIGS.map(cfg => ({
    title: t(`dashboard.overview.templates.${cfg.key}.title`),
    desc: t(`dashboard.overview.templates.${cfg.key}.desc`),
    icon: cfg.icon,
  }));

  const inProgress = documents.filter(d => IN_PROGRESS.includes(d.status)).length;
  const finalized = documents.filter(d => d.status === 'approved' || d.status === 'delivered').length;
  const inVerification = documents.filter(d => IN_VERIFICATION.includes(d.status)).length;

  const recentDocs = documents.slice(0, 4);

  return (
    <div className="clt-dashboard">
      {/* 1. Hero Welcome Banner */}
      <div className="clt-hero-banner">
        <div className="clt-hero-banner__content">
          <div className="clt-hero-banner__badge-row">
            <span className="clt-hero-banner__badge">
              <Sparkles size={13} aria-hidden="true" />
              <span>{t('dashboard.overview.heroBadge', 'AI-Powered & Certified Lawyers')}</span>
            </span>
          </div>
          {/* The client's model leads the dashboard with company creation,
              not a greeting — the greeting already sits in the top bar. */}
          <h1 className="clt-hero-banner__title">
            {t('dashboard.overview.heroTitle')}
          </h1>
          <p className="clt-hero-banner__sub">
            {t('dashboard.overview.heroSub')}
          </p>
        </div>
        <div className="clt-hero-banner__actions">
          <Link to="/dashboard/company" className="clt-hero-btn">
            <Building2 size={16} aria-hidden="true" />
            <span>{t('dashboard.overview.createCompanyCta')}</span>
            <ArrowRight size={15} className="clt-hero-btn__icon" aria-hidden="true" />
          </Link>
          <Link to="/dashboard/new" className="clt-hero-btn clt-hero-btn--ghost">
            <PlusCircle size={16} aria-hidden="true" />
            <span>{t('dashboard.overview.createCta')}</span>
          </Link>
        </div>
      </div>

      {/* 1b. "Votre parcours de creation" — the four stages of a dossier,
          straight from the client's model. Static by design: it explains
          the service before a dossier exists, so it holds no state. */}
      <section className="clt-section">
        <div className="clt-section-header">
          <h2 className="clt-section-title">
            <Building2 size={16} className="clt-section-title-icon" aria-hidden="true" />
            <span>{t('dashboard.journey.title')}</span>
          </h2>
        </div>
        <ol className="clt-journey">
          {[1, 2, 3, 4].map((n) => (
            <li key={n} className="clt-journey__step">
              <span className="clt-journey__num">{n}</span>
              <div className="clt-journey__body">
                <span className="clt-journey__label">{t(`dashboard.journey.s${n}Title`)}</span>
                <span className="clt-journey__desc">{t(`dashboard.journey.s${n}Desc`)}</span>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* 2. Services section (Phase 3 fix: a section within the real
          Dashboard, not a page that replaces it — per Abdullah's Slack
          clarification). Legal Monitoring tile was removed back then —
          never confirmed to build, so not shown at all rather than kept
          as a locked placeholder. Phase 24 confirmed and built it for
          real; the tile is back below, fully functional. */}
      <section className="clt-section">
        <div className="clt-section-header">
          <h2 className="clt-section-title">
            <Sparkles size={16} className="clt-section-title-icon" aria-hidden="true" />
            <span>{t('dashboard.hub.title')}</span>
          </h2>
        </div>
        <div className="clt-hub-grid clt-hub-grid--services">
          <Link to="/dashboard/company" className="clt-hub-tile">
            <div className="clt-hub-tile__icon">
              <Building2 size={24} aria-hidden="true" />
            </div>
            <h3 className="clt-hub-tile__title">{t('dashboard.hub.company.title')}</h3>
            <p className="clt-hub-tile__desc">{t('dashboard.hub.company.desc')}</p>
            <div className="clt-hub-tile__footer">
              <span>{t('dashboard.hub.enter')}</span>
              <ArrowRight size={14} className="clt-hub-tile__arrow" aria-hidden="true" />
            </div>
          </Link>

          <Link to="/dashboard/documents" className="clt-hub-tile">
            <div className="clt-hub-tile__icon">
              <FileText size={24} aria-hidden="true" />
            </div>
            <h3 className="clt-hub-tile__title">{t('dashboard.hub.documents.title')}</h3>
            <p className="clt-hub-tile__desc">{t('dashboard.hub.documents.desc')}</p>
            <div className="clt-hub-tile__footer">
              <span>{t('dashboard.hub.enter')}</span>
              <ArrowRight size={14} className="clt-hub-tile__arrow" aria-hidden="true" />
            </div>
          </Link>

          <Link to="/dashboard/pieces" className="clt-hub-tile">
            <div className="clt-hub-tile__icon">
              <ShieldCheck size={24} aria-hidden="true" />
            </div>
            <h3 className="clt-hub-tile__title">{t('dashboard.hub.pieces.title')}</h3>
            <p className="clt-hub-tile__desc">{t('dashboard.hub.pieces.desc')}</p>
            <div className="clt-hub-tile__footer">
              <span>{t('dashboard.hub.enter')}</span>
              <ArrowRight size={14} className="clt-hub-tile__arrow" aria-hidden="true" />
            </div>
          </Link>

          {/* The "Veille juridique" tile is deliberately absent — see the
              matching note in ClientSidebar. The client space offers two
              services now: documents and company creation. */}
        </div>
      </section>

      {/* 3. Interactive KPI Stat Cards */}
      <div className="clt-overview-stats">
        <Link
          to="/dashboard/documents"
          className="clt-overview-card clt-overview-card--progress"
          title={t('dashboard.sidebar.myDocuments')}
        >
          <div className="clt-overview-card__header">
            <div className="clt-overview-card__icon-wrap">
              <FileClock size={22} aria-hidden="true" />
            </div>
            <div className="clt-overview-card__action-indicator">
              <ChevronRight size={15} aria-hidden="true" />
            </div>
          </div>
          <div className="clt-overview-card__main">
            <span className="clt-overview-card__kpi">{inProgress}</span>
            <span className="clt-overview-card__label">{t('dashboard.overview.card1Label')}</span>
            <p className="clt-overview-card__body">
              {inProgress === 1
                ? t('dashboard.overview.card1BodyOne')
                : t('dashboard.overview.card1BodyMany', { count: inProgress })}
            </p>
          </div>
        </Link>

        <Link
          to="/dashboard/documents"
          className="clt-overview-card clt-overview-card--finalized"
          title={t('dashboard.sidebar.myDocuments')}
        >
          <div className="clt-overview-card__header">
            <div className="clt-overview-card__icon-wrap">
              <CheckCircle2 size={22} aria-hidden="true" />
            </div>
            <div className="clt-overview-card__action-indicator">
              <ChevronRight size={15} aria-hidden="true" />
            </div>
          </div>
          <div className="clt-overview-card__main">
            <span className="clt-overview-card__kpi">{finalized}</span>
            <span className="clt-overview-card__label">{t('dashboard.overview.card2Label')}</span>
            <p className="clt-overview-card__body">{t('dashboard.overview.card2Body')}</p>
          </div>
        </Link>

        <Link
          to="/dashboard/verification"
          className="clt-overview-card clt-overview-card--verification"
          title={t('dashboard.sidebar.verification')}
        >
          <div className="clt-overview-card__header">
            <div className="clt-overview-card__icon-wrap">
              <ShieldCheck size={22} aria-hidden="true" />
            </div>
            <div className="clt-overview-card__action-indicator">
              <ChevronRight size={15} aria-hidden="true" />
            </div>
          </div>
          <div className="clt-overview-card__main">
            <span className="clt-overview-card__kpi">{inVerification}</span>
            <span className="clt-overview-card__label">{t('dashboard.overview.card3Label')}</span>
            <p className="clt-overview-card__body">
              {inVerification === 1
                ? t('dashboard.overview.card3BodyOne')
                : t('dashboard.overview.card3BodyMany', { count: inVerification })}
            </p>
          </div>
        </Link>
      </div>

      {/* 4. Quick Start Templates Grid */}
      <section className="clt-section">
        <div className="clt-section-header">
          <h2 className="clt-section-title">
            <Sparkles size={16} className="clt-section-title-icon" aria-hidden="true" />
            <span>{t('dashboard.overview.popularTemplates', 'Popular Legal Templates')}</span>
          </h2>
          <Link to="/dashboard/new" className="clt-recent-head__link">
            <span>{t('dashboard.overview.exploreAll', 'Explore all documents')}</span>
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
        <div className="clt-templates-grid">
          {quickTemplates.map(tmpl => {
            const Icon = tmpl.icon;
            return (
              <Link key={tmpl.title} to="/dashboard/new" className="clt-template-card">
                <div className="clt-template-card__icon">
                  <Icon size={19} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="clt-template-card__title">{tmpl.title}</h3>
                  <p className="clt-template-card__desc">{tmpl.desc}</p>
                </div>
                <div className="clt-template-card__footer">
                  <span>{t('dashboard.overview.startDrafting', 'Start drafting')}</span>
                  <ArrowRight size={12} className="clt-template-card__arrow" aria-hidden="true" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 5. Recent Documents Section */}
      <section className="clt-section">
        <div className="clt-section-header">
          <h2 className="clt-section-title">
            <Clock size={16} className="clt-section-title-icon" aria-hidden="true" />
            <span>{t('dashboard.documents.title')}</span>
          </h2>
          {documents.length > 0 && (
            <Link to="/dashboard/documents" className="clt-recent-head__link">
              <span>{t('dashboard.overview.viewAll', { count: documents.length, defaultValue: `View all (${documents.length})` })}</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          )}
        </div>

        {recentDocs.length === 0 ? (
          <div className="clt-empty">
            <div className="clt-empty__icon">
              <FileText size={26} aria-hidden="true" />
            </div>
            <p className="clt-empty__title">{t('dashboard.documents.empty')}</p>
            <p className="clt-empty__sub">{t('dashboard.documents.emptySubtitle')}</p>
            <Link to="/dashboard/new" className="jw-btn jw-btn-primary jw-btn-sm" style={{ marginTop: 18 }}>
              <PlusCircle size={15} aria-hidden="true" />
              <span>{t('dashboard.documents.newRequest')}</span>
            </Link>
          </div>
        ) : (
          <div className="clt-table-wrap">
            <table className="clt-table clt-table--cards">
              <thead>
                <tr>
                  <th>{t('dashboard.documents.type')}</th>
                  <th>{t('dashboard.documents.jurisdiction')}</th>
                  <th>{t('dashboard.documents.submitted')}</th>
                  <th>{t('dashboard.documents.status')}</th>
                  <th>{t('dashboard.documents.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {recentDocs.map(doc => {
                  const isDelivered = doc.status === 'delivered' || doc.status === 'approved';
                  const isVerifying = IN_VERIFICATION.includes(doc.status);
                  return (
                    <tr key={doc.id}>
                      <td data-label={t('dashboard.documents.type')}>
                        <div className="clt-doc-type-wrap">
                          <div className="clt-doc-icon">
                            <FileText size={16} aria-hidden="true" />
                          </div>
                          <div className="clt-doc-type">
                            <strong>{doc.document_type}</strong>
                            <span className="clt-doc-parties">
                              {doc.parties.party_a}
                              {doc.parties.party_b ? ` · ${doc.parties.party_b}` : ''}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td data-label={t('dashboard.documents.jurisdiction')}>{doc.jurisdiction}</td>
                      <td data-label={t('dashboard.documents.submitted')}>
                        {new Date(doc.created_at).toLocaleDateString()}
                      </td>
                      <td data-label={t('dashboard.documents.status')}>
                        <StatusBadge status={doc.status} />
                      </td>
                      <td data-label={t('dashboard.documents.actions')} className="clt-table__actions-cell">
                        {doc.status === 'pending_payment' ? (
                          <ResumePaymentAction doc={doc} />
                        ) : isVerifying ? (
                          <Link
                            to="/dashboard/verification/$id"
                            params={{ id: doc.id }}
                            className="clt-track-btn"
                          >
                            <ShieldCheck size={14} aria-hidden="true" />
                            <span>{t('dashboard.documents.track')}</span>
                          </Link>
                        ) : (
                          <Link
                            to="/dashboard/documents"
                            className="jw-btn jw-btn-outline jw-btn-sm"
                          >
                            <span>{isDelivered ? t('dashboard.documents.open') : t('dashboard.documents.track')}</span>
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
