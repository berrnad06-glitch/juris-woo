import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Radar,
  AlertTriangle,
  Eye,
  Info,
  Loader2,
  Building2,
  ShieldCheck,
  SlidersHorizontal,
  CheckCircle2,
  Sparkles,
  Plus,
  Search,
  X,
  CreditCard,
  Scale,
  BellRing,
  ExternalLink,
  Filter,
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { useClientAuth } from '../../shared/context/AuthContext';
import { callCreateBillingPortalSession } from '../../shared/lib/billing';
import { fetchCompanyProfile, type CompanyProfile } from '../../shared/lib/companyProfile';
import {
  callCreateMonitoringCheckoutSession,
  MONITORING_TOPICS,
  TOPIC_CATEGORIES,
  TOPIC_METADATA_MAP,
  type MonitoringAlert,
  type MonitoringSeverity,
  type MonitoringSubscription,
  type MonitoringTopic,
} from '../../shared/lib/monitoring';
import { MonitoringPreferencesModal } from '../../client/components/MonitoringPreferencesModal';
import { MonitoringTopicIcon } from '../../client/components/MonitoringTopicIcon';

export const Route = createFileRoute('/dashboard/monitoring')({
  component: MonitoringPage,
});

function checkoutResultFromUrl(): 'success' | 'cancelled' | null {
  if (typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get('checkout');
  return v === 'success' || v === 'cancelled' ? v : null;
}

function clearCheckoutParams() {
  window.history.replaceState({}, '', window.location.pathname);
}

const SEVERITY_ICON: Record<MonitoringSeverity, typeof AlertTriangle> = {
  high: AlertTriangle,
  monitor: Eye,
  info: Info,
};

function SeverityBadge({ severity }: { severity: MonitoringSeverity }) {
  const { t } = useTranslation();
  const Icon = SEVERITY_ICON[severity];
  return (
    <span className={`clt-status clt-status--monitoring-${severity}`}>
      <Icon size={12} aria-hidden="true" />
      <span>{t(`dashboard.monitoring.severity.${severity}`)}</span>
    </span>
  );
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString();
}

// Whole days remaining until `iso`, floored at 0 — used only for the
// trialing status line, never for gating access.
function daysUntil(iso: string | null): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

function MonitoringPage() {
  const { t } = useTranslation();
  const { user } = useClientAuth();
  const [checkoutResult] = useState(checkoutResultFromUrl);
  const [subscription, setSubscription] = useState<MonitoringSubscription | null>(null);
  const [alerts, setAlerts] = useState<MonitoringAlert[]>([]);
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [managing, setManaging] = useState(false);
  const [actionError, setActionError] = useState('');
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [preferencesToast, setPreferencesToast] = useState(false);

  // Search & Filter State
  const [severityFilter, setSeverityFilter] = useState<'all' | MonitoringSeverity>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (checkoutResult) clearCheckoutParams();
  }, [checkoutResult]);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void (async () => {
      const [{ data: subRow }, { data: alertRows }, profile] = await Promise.all([
        supabase
          .from('monitoring_subscriptions')
          .select('id, client_id, stripe_subscription_id, status, trial_ends_at, created_at, tracked_topics')
          .eq('client_id', user.id)
          .maybeSingle(),
        supabase
          .from('monitoring_alerts')
          .select('id, client_id, severity, title, description, impact, recommended_action, created_at')
          .eq('client_id', user.id)
          .order('created_at', { ascending: false }),
        fetchCompanyProfile(user.id),
      ]);
      if (cancelled) return;
      setSubscription((subRow as MonitoringSubscription | null) ?? null);
      setAlerts((alertRows as MonitoringAlert[] | null) ?? []);
      setCompanyProfile(profile);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleStart() {
    setActionError('');
    setStarting(true);
    const result = await callCreateMonitoringCheckoutSession();
    setStarting(false);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    window.location.href = result.url;
  }

  async function handleManage() {
    setActionError('');
    setManaging(true);
    const result = await callCreateBillingPortalSession();
    setManaging(false);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    window.location.href = result.url;
  }

  // Filtered Alerts Computation
  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter(alert => {
      if (severityFilter !== 'all' && alert.severity !== severityFilter) {
        return false;
      }
      if (!q) return true;
      const inTitle = alert.title.toLowerCase().includes(q);
      const inDesc = alert.description.toLowerCase().includes(q);
      const inImpact = alert.impact ? alert.impact.toLowerCase().includes(q) : false;
      const inAction = alert.recommended_action ? alert.recommended_action.toLowerCase().includes(q) : false;
      return inTitle || inDesc || inImpact || inAction;
    });
  }, [alerts, severityFilter, searchQuery]);

  if (loading) return null;

  const totalCount = alerts.length;
  const highCount = alerts.filter(a => a.severity === 'high').length;
  const monitorCount = alerts.filter(a => a.severity === 'monitor').length;
  const infoCount = alerts.filter(a => a.severity === 'info').length;
  const isSubscribed = subscription && (subscription.status === 'trialing' || subscription.status === 'active');

  return (
    <div className="clt-dashboard">
      <div className="clt-section-header">
        <h2 className="clt-section-title">
          <Radar size={18} className="clt-section-title-icon" aria-hidden="true" />
          <span>{t('dashboard.monitoring.title')}</span>
        </h2>
      </div>

      {checkoutResult === 'cancelled' && (
        <div className="clt-status-desc" style={{ marginBottom: 16 }}>
          {t('dashboard.monitoring.checkoutCancelled')}
        </div>
      )}
      {actionError && <div className="jw-auth-error" style={{ marginBottom: 16 }}>{actionError}</div>}

      {!subscription || !isSubscribed ? (
        /* ══════════════════════════════════════════════════════════════════════
           UNSUBSCRIBED VISITOR SHOWCASE
           ══════════════════════════════════════════════════════════════════════ */
        <div className="clt-mon-showcase">
          <div className="clt-mon-showcase__hero">
            <span className="clt-mon-showcase__hero-badge">
              <Sparkles size={13} aria-hidden="true" />
              {t('dashboard.monitoring.trialPill')}
            </span>
            <h1 className="clt-mon-showcase__hero-title">
              {t('dashboard.monitoring.subscribeTitle')}
            </h1>
            <p className="clt-mon-showcase__hero-sub">
              {t('dashboard.monitoring.subscribeSub')}
            </p>
            <button
              type="button"
              className="jw-btn jw-btn-primary jw-btn-lg"
              style={{ marginTop: 8 }}
              disabled={starting}
              onClick={() => void handleStart()}
            >
              {starting ? (
                <Loader2 size={16} className="jw-btn-spinner" aria-hidden="true" />
              ) : (
                <>
                  <CreditCard size={16} aria-hidden="true" />
                  <span>{t('dashboard.monitoring.startTrial')}</span>
                </>
              )}
            </button>
          </div>

          <div className="clt-mon-features-grid">
            <div className="clt-mon-feature-card">
              <div className="clt-mon-feature-card__icon">
                <SlidersHorizontal size={22} aria-hidden="true" />
              </div>
              <h3 className="clt-mon-feature-card__title">
                {t('dashboard.monitoring.features.f1Title')}
              </h3>
              <p className="clt-mon-feature-card__desc">
                {t('dashboard.monitoring.features.f1Desc')}
              </p>
            </div>

            <div className="clt-mon-feature-card">
              <div className="clt-mon-feature-card__icon">
                <Scale size={22} aria-hidden="true" />
              </div>
              <h3 className="clt-mon-feature-card__title">
                {t('dashboard.monitoring.features.f2Title')}
              </h3>
              <p className="clt-mon-feature-card__desc">
                {t('dashboard.monitoring.features.f2Desc')}
              </p>
            </div>

            <div className="clt-mon-feature-card">
              <div className="clt-mon-feature-card__icon">
                <BellRing size={22} aria-hidden="true" />
              </div>
              <h3 className="clt-mon-feature-card__title">
                {t('dashboard.monitoring.features.f3Title')}
              </h3>
              <p className="clt-mon-feature-card__desc">
                {t('dashboard.monitoring.features.f3Desc')}
              </p>
            </div>
          </div>
        </div>
      ) : (
        /* ══════════════════════════════════════════════════════════════════════
           ACTIVE SUBSCRIBER MONITORING HUB
           ══════════════════════════════════════════════════════════════════════ */
        <>
          {/* Subscription Hero Banner */}
          <div className="clt-mon-hero">
            <div className="clt-mon-hero__left">
              <div className="clt-mon-hero__icon">
                <ShieldCheck size={28} aria-hidden="true" />
              </div>
              <div className="clt-mon-hero__meta">
                <div className="clt-mon-hero__badge-row">
                  <span
                    className={`clt-mon-hero__status-badge ${
                      subscription.status === 'trialing'
                        ? 'clt-mon-hero__status-badge--trialing'
                        : 'clt-mon-hero__status-badge--active'
                    }`}
                  >
                    <CheckCircle2 size={11} aria-hidden="true" />
                    {subscription.status === 'trialing'
                      ? t('dashboard.monitoring.trialSubscriptionBadge')
                      : t('dashboard.monitoring.activeSubscriptionBadge')}
                  </span>
                  {subscription.status === 'trialing' && (
                    <span style={{ fontSize: 12, color: '#fde68a', fontWeight: 600 }}>
                      {t('dashboard.monitoring.trialDaysLeft', { count: daysUntil(subscription.trial_ends_at) })}
                    </span>
                  )}
                </div>
                <h3 className="clt-mon-hero__title">{t('dashboard.monitoring.planName')}</h3>
                <p className="clt-mon-hero__subtitle">
                  {subscription.status === 'trialing'
                    ? t('dashboard.monitoring.subscribeSub')
                    : t('dashboard.monitoring.activeNote')}
                </p>
              </div>
            </div>

            <div className="clt-mon-hero__right">
              <button
                type="button"
                className="clt-mon-hero__btn-manage"
                disabled={managing}
                onClick={() => void handleManage()}
              >
                {managing ? (
                  <Loader2 size={15} className="jw-btn-spinner" aria-hidden="true" />
                ) : (
                  <>
                    <ExternalLink size={14} aria-hidden="true" />
                    <span>{t('dashboard.monitoring.manage')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Interactive KPI Severity Stats (Click to filter alerts) */}
          <div className="clt-mon-stats">
            <button
              type="button"
              className={`clt-mon-stat-card clt-mon-stat-card--all ${
                severityFilter === 'all' ? 'clt-mon-stat-card--active' : ''
              }`}
              onClick={() => setSeverityFilter('all')}
            >
              <div className="clt-mon-stat-card__top">
                <div className="clt-mon-stat-card__icon">
                  <Radar size={18} aria-hidden="true" />
                </div>
                <span className="clt-mon-stat-card__count">{totalCount}</span>
              </div>
              <div>
                <p className="clt-mon-stat-card__label">{t('dashboard.monitoring.filterAll')}</p>
                <p className="clt-mon-stat-card__sub">{t('dashboard.monitoring.allSeverities')}</p>
              </div>
            </button>

            <button
              type="button"
              className={`clt-mon-stat-card clt-mon-stat-card--high ${
                severityFilter === 'high' ? 'clt-mon-stat-card--active' : ''
              }`}
              onClick={() => setSeverityFilter(prev => (prev === 'high' ? 'all' : 'high'))}
            >
              <div className="clt-mon-stat-card__top">
                <div className="clt-mon-stat-card__icon">
                  <AlertTriangle size={18} aria-hidden="true" />
                </div>
                <span className="clt-mon-stat-card__count">{highCount}</span>
              </div>
              <div>
                <p className="clt-mon-stat-card__label">{t('dashboard.monitoring.severity.high')}</p>
                <p className="clt-mon-stat-card__sub">{highCount} active</p>
              </div>
            </button>

            <button
              type="button"
              className={`clt-mon-stat-card clt-mon-stat-card--monitor ${
                severityFilter === 'monitor' ? 'clt-mon-stat-card--active' : ''
              }`}
              onClick={() => setSeverityFilter(prev => (prev === 'monitor' ? 'all' : 'monitor'))}
            >
              <div className="clt-mon-stat-card__top">
                <div className="clt-mon-stat-card__icon">
                  <Eye size={18} aria-hidden="true" />
                </div>
                <span className="clt-mon-stat-card__count">{monitorCount}</span>
              </div>
              <div>
                <p className="clt-mon-stat-card__label">{t('dashboard.monitoring.severity.monitor')}</p>
                <p className="clt-mon-stat-card__sub">{monitorCount} active</p>
              </div>
            </button>

            <button
              type="button"
              className={`clt-mon-stat-card clt-mon-stat-card--info ${
                severityFilter === 'info' ? 'clt-mon-stat-card--active' : ''
              }`}
              onClick={() => setSeverityFilter(prev => (prev === 'info' ? 'all' : 'info'))}
            >
              <div className="clt-mon-stat-card__top">
                <div className="clt-mon-stat-card__icon">
                  <Info size={18} aria-hidden="true" />
                </div>
                <span className="clt-mon-stat-card__count">{infoCount}</span>
              </div>
              <div>
                <p className="clt-mon-stat-card__label">{t('dashboard.monitoring.severity.info')}</p>
                <p className="clt-mon-stat-card__sub">{infoCount} active</p>
              </div>
            </button>
          </div>

          {/* Legal Monitoring Tracked Topics Panel */}
          <div className="clt-pref-panel">
            {preferencesToast && (
              <div className="clt-pref-panel__toast">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>{t('dashboard.monitoring.preferencesSaved')}</span>
              </div>
            )}

            <div className="clt-pref-panel__header">
              <div className="clt-pref-panel__title-group">
                <div className="clt-pref-panel__icon-badge">
                  <SlidersHorizontal size={20} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="clt-pref-panel__title">
                    {t('dashboard.monitoring.preferencesPanelTitle')}
                  </h3>
                  <p className="clt-pref-panel__subtitle">
                    {t('dashboard.monitoring.preferencesPanelSubtitle')}
                  </p>
                </div>
              </div>

              <div className="clt-pref-panel__actions">
                <div className="clt-pref-panel__status-badge">
                  <span
                    className={`clt-pref-panel__status-dot ${
                      subscription.tracked_topics.length > 0
                        ? 'clt-pref-panel__status-dot--active'
                        : 'clt-pref-panel__status-dot--empty'
                    }`}
                  />
                  <span>
                    {t('dashboard.monitoring.preferencesActiveCount', {
                      count: subscription.tracked_topics.length,
                      total: MONITORING_TOPICS.length,
                    })}
                  </span>
                </div>

                <button
                  type="button"
                  className="jw-btn jw-btn-outline jw-btn-sm clt-pref-panel__btn"
                  onClick={() => setPreferencesOpen(true)}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  <span>{t('dashboard.monitoring.preferencesCustomize')}</span>
                </button>
              </div>
            </div>

            {subscription.tracked_topics.length > 0 ? (
              <div className="clt-pref-panel__body">
                <div className="clt-pref-chips">
                  {subscription.tracked_topics.map(topic => {
                    const meta = TOPIC_METADATA_MAP[topic];
                    return (
                      <div
                        key={topic}
                        className={`clt-pref-chip clt-pref-chip--${meta?.category ?? 'corporate_tax'}`}
                        onClick={() => setPreferencesOpen(true)}
                        role="button"
                        tabIndex={0}
                        title={t(`dashboard.monitoring.topicDescriptions.${topic}`, {
                          defaultValue: meta?.defaultDesc ?? '',
                        })}
                        onKeyDown={e => {
                          if (e.key === ' ' || e.key === 'Enter') {
                            e.preventDefault();
                            setPreferencesOpen(true);
                          }
                        }}
                      >
                        <span className="clt-pref-chip__icon">
                          <MonitoringTopicIcon topic={topic} size={14} />
                        </span>
                        <span className="clt-pref-chip__label">
                          {t(`dashboard.monitoring.topics.${topic}`)}
                        </span>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    className="clt-pref-chip clt-pref-chip--add"
                    onClick={() => setPreferencesOpen(true)}
                  >
                    <Plus size={13} aria-hidden="true" />
                    <span>{t('dashboard.monitoring.preferencesCustomize')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="clt-pref-empty-panel">
                <div className="clt-pref-empty-panel__icon">
                  <Sparkles size={24} aria-hidden="true" />
                </div>
                <div className="clt-pref-empty-panel__text">
                  <h4 className="clt-pref-empty-panel__title">
                    {t('dashboard.monitoring.preferencesEmpty')}
                  </h4>
                  <p className="clt-pref-empty-panel__desc">
                    {t('dashboard.monitoring.preferencesEmptyDesc')}
                  </p>
                </div>
                <button
                  type="button"
                  className="jw-btn jw-btn-primary jw-btn-sm"
                  onClick={() => setPreferencesOpen(true)}
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>{t('dashboard.monitoring.preferencesCustomize')}</span>
                </button>
              </div>
            )}
          </div>

          {preferencesOpen && (
            <MonitoringPreferencesModal
              clientId={subscription.client_id}
              trackedTopics={subscription.tracked_topics}
              onSaved={topics => {
                setSubscription(prev => (prev ? { ...prev, tracked_topics: topics } : prev));
                setPreferencesToast(true);
                setTimeout(() => setPreferencesToast(false), 4000);
              }}
              onClose={() => setPreferencesOpen(false)}
            />
          )}

          {/* Business Alignment Timeline */}
          <section className="clt-section">
            <div className="clt-section-header">
              <h2 className="clt-section-title">{t('dashboard.monitoring.whyTitle')}</h2>
            </div>

            {companyProfile?.company_name ? (
              <div className="jw-timeline">
                <div className="jw-timeline-node done">
                  <span className="jw-timeline-dot" aria-hidden="true" />
                  <div>
                    <b>{t('dashboard.monitoring.why.profileNode')}</b>
                    <span>
                      {companyProfile.company_name}
                      {companyProfile.activity ? ` — ${companyProfile.activity}` : ''}
                    </span>
                  </div>
                </div>
                <div className={`jw-timeline-node ${companyProfile.country ? 'done' : 'upcoming'}`}>
                  <span className="jw-timeline-dot" aria-hidden="true" />
                  <div>
                    <b>{t('dashboard.monitoring.why.jurisdictionNode')}</b>
                    <span>{companyProfile.country || t('dashboard.monitoring.why.jurisdictionUnset')}</span>
                  </div>
                </div>
                <div className="jw-timeline-node current">
                  <span className="jw-timeline-dot" aria-hidden="true" />
                  <div>
                    <b>{t('dashboard.monitoring.why.connectionNode')}</b>
                    <span>
                      {t('dashboard.monitoring.why.connectionBody', {
                        activity: companyProfile.activity || t('dashboard.monitoring.why.yourActivity'),
                        country: companyProfile.country || t('dashboard.monitoring.why.yourJurisdiction'),
                      })}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="jw-notice" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <Building2 size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <p style={{ margin: 0, fontWeight: 600 }}>{t('dashboard.monitoring.completeProfileTitle')}</p>
                  <p style={{ margin: '4px 0 0' }}>{t('dashboard.monitoring.completeProfileSub')}</p>
                  <Link
                    to="/dashboard/my-company"
                    className="jw-btn jw-btn-outline jw-btn-sm"
                    style={{ marginTop: 10, display: 'inline-flex' }}
                  >
                    {t('dashboard.myCompany.addLink')}
                  </Link>
                </div>
              </div>
            )}
          </section>

          {/* Regulatory Briefings & Feed Section */}
          <section className="clt-section">
            <div className="clt-section-header">
              <div>
                <h2 className="clt-section-title">{t('dashboard.monitoring.feedTitle')}</h2>
                <p className="clt-muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                  {t('dashboard.monitoring.feedSubtitle')}
                </p>
              </div>
            </div>

            {/* Feed Search & Filter Toolbar */}
            <div className="clt-mon-toolbar">
              <div className="clt-mon-search">
                <Search size={16} className="clt-mon-search__icon" aria-hidden="true" />
                <input
                  type="text"
                  className="clt-mon-search__input"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder={t('dashboard.monitoring.searchPlaceholder')}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="clt-mon-search__clear"
                    onClick={() => setSearchQuery('')}
                    aria-label={t('dashboard.monitoring.clearSearch')}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="clt-mon-filter-pills">
                <button
                  type="button"
                  className={`clt-mon-pill ${severityFilter === 'all' ? 'clt-mon-pill--active' : ''}`}
                  onClick={() => setSeverityFilter('all')}
                >
                  <Filter size={12} aria-hidden="true" />
                  <span>{t('dashboard.monitoring.filterAll')}</span>
                </button>
                <button
                  type="button"
                  className={`clt-mon-pill ${severityFilter === 'high' ? 'clt-mon-pill--active' : ''}`}
                  onClick={() => setSeverityFilter(prev => (prev === 'high' ? 'all' : 'high'))}
                >
                  <AlertTriangle size={12} aria-hidden="true" />
                  <span>{t('dashboard.monitoring.severity.high')}</span>
                </button>
                <button
                  type="button"
                  className={`clt-mon-pill ${severityFilter === 'monitor' ? 'clt-mon-pill--active' : ''}`}
                  onClick={() => setSeverityFilter(prev => (prev === 'monitor' ? 'all' : 'monitor'))}
                >
                  <Eye size={12} aria-hidden="true" />
                  <span>{t('dashboard.monitoring.severity.monitor')}</span>
                </button>
                <button
                  type="button"
                  className={`clt-mon-pill ${severityFilter === 'info' ? 'clt-mon-pill--active' : ''}`}
                  onClick={() => setSeverityFilter(prev => (prev === 'info' ? 'all' : 'info'))}
                >
                  <Info size={12} aria-hidden="true" />
                  <span>{t('dashboard.monitoring.severity.info')}</span>
                </button>
              </div>
            </div>

            {/* Alert List or Empty State */}
            {alerts.length === 0 ? (
              <div className="clt-empty">
                <div className="clt-empty__icon">
                  <Radar size={26} aria-hidden="true" />
                </div>
                <p className="clt-empty__title">{t('dashboard.monitoring.feedEmptyTitle')}</p>
                <p className="clt-empty__sub">{t('dashboard.monitoring.feedEmptySub')}</p>
              </div>
            ) : filteredAlerts.length === 0 ? (
              <div className="clt-empty">
                <div className="clt-empty__icon">
                  <Search size={24} aria-hidden="true" />
                </div>
                <p className="clt-empty__title">{t('dashboard.monitoring.noSearchResults')}</p>
                <button
                  type="button"
                  className="jw-btn jw-btn-outline jw-btn-sm"
                  style={{ marginTop: 12 }}
                  onClick={() => {
                    setSearchQuery('');
                    setSeverityFilter('all');
                  }}
                >
                  {t('dashboard.monitoring.clearSearch')}
                </button>
              </div>
            ) : (
              <div className="clt-alert-feed">
                {filteredAlerts.map(alert => (
                  <div key={alert.id} className="clt-alert-card">
                    <div className="clt-alert-card__head">
                      <SeverityBadge severity={alert.severity} />
                      <span className="clt-alert-card__date">{formatDate(alert.created_at)}</span>
                    </div>
                    <h3 className="clt-alert-card__title">{alert.title}</h3>
                    <p className="clt-alert-card__desc">{alert.description}</p>
                    {(alert.impact || alert.recommended_action) && (
                      <div className="clt-alert-card__extra">
                        {alert.impact && (
                          <div className="clt-alert-card__callout clt-alert-card__callout--impact">
                            <span className="clt-alert-card__callout-label">
                              <AlertTriangle size={13} aria-hidden="true" />
                              {t('dashboard.monitoring.impact')}
                            </span>
                            {alert.impact}
                          </div>
                        )}
                        {alert.recommended_action && (
                          <div className="clt-alert-card__callout clt-alert-card__callout--action">
                            <span className="clt-alert-card__callout-label">
                              <CheckCircle2 size={13} aria-hidden="true" />
                              {t('dashboard.monitoring.recommendedAction')}
                            </span>
                            {alert.recommended_action}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
