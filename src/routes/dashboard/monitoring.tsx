import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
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
  Layers,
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
// trialing status line, never for gating access (the server/webhook is the
// source of truth for when a trial actually ends).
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

  if (loading) return null;

  const highCount = alerts.filter(a => a.severity === 'high').length;
  const monitorCount = alerts.filter(a => a.severity === 'monitor').length;
  const infoCount = alerts.filter(a => a.severity === 'info').length;
  const isSubscribed = subscription && (subscription.status === 'trialing' || subscription.status === 'active');

  return (
    <div className="clt-dashboard">
      <div className="clt-section-header">
        <h2 className="clt-section-title">
          <Radar size={16} className="clt-section-title-icon" aria-hidden="true" />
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
        <div className="clt-empty">
          <div className="clt-empty__icon">
            <Radar size={26} aria-hidden="true" />
          </div>
          <p className="clt-empty__title">{t('dashboard.monitoring.subscribeTitle')}</p>
          <p className="clt-empty__sub">{t('dashboard.monitoring.subscribeSub')}</p>
          <button
            type="button"
            className="jw-btn jw-btn-primary jw-btn-sm"
            style={{ marginTop: 18 }}
            disabled={starting}
            onClick={() => void handleStart()}
          >
            {starting ? (
              <Loader2 size={15} className="jw-btn-spinner" aria-hidden="true" />
            ) : (
              <span>{t('dashboard.monitoring.startTrial')}</span>
            )}
          </button>
        </div>
      ) : (
        <>
          {/* Phase 28: same clt-overview-card family as the stat cards
              below, instead of the old plain jw-summary bar — its own
              accent (--subscription) rather than one of the severity
              colors, since it's the subscription itself, not an alert
              count. */}
          <div className="clt-overview-card clt-overview-card--subscription" style={{ marginBottom: 20 }}>
            <div className="clt-overview-card__header">
              <div className="clt-overview-card__icon-wrap">
                <ShieldCheck size={22} aria-hidden="true" />
              </div>
            </div>
            <div className="clt-overview-card__main">
              <span className="clt-overview-card__label">{t('dashboard.monitoring.planName')}</span>
              <span className="clt-overview-card__kpi" style={{ fontSize: 22 }}>
                {t(`dashboard.monitoring.status.${subscription.status}`)}
              </span>
            </div>
            {subscription.status === 'trialing' && (
              <p className="clt-overview-card__body">
                {t('dashboard.monitoring.trialDaysLeft', { count: daysUntil(subscription.trial_ends_at) })}
              </p>
            )}
            {subscription.status === 'active' && (
              <p className="clt-overview-card__body">{t('dashboard.monitoring.activeNote')}</p>
            )}
            <button
              type="button"
              className="jw-btn jw-btn-outline jw-btn-sm"
              disabled={managing}
              onClick={() => void handleManage()}
            >
              {managing ? (
                <Loader2 size={15} className="jw-btn-spinner" aria-hidden="true" />
              ) : (
                <span>{t('dashboard.monitoring.manage')}</span>
              )}
            </button>
          </div>

          <div className="clt-overview-stats">
            <div className="clt-overview-card clt-overview-card--verification">
              <div className="clt-overview-card__header">
                <div className="clt-overview-card__icon-wrap">
                  <AlertTriangle size={22} aria-hidden="true" />
                </div>
              </div>
              <div className="clt-overview-card__main">
                <span className="clt-overview-card__kpi">{highCount}</span>
                <span className="clt-overview-card__label">{t('dashboard.monitoring.severity.high')}</span>
              </div>
            </div>
            <div className="clt-overview-card clt-overview-card--progress">
              <div className="clt-overview-card__header">
                <div className="clt-overview-card__icon-wrap">
                  <Eye size={22} aria-hidden="true" />
                </div>
              </div>
              <div className="clt-overview-card__main">
                <span className="clt-overview-card__kpi">{monitorCount}</span>
                <span className="clt-overview-card__label">{t('dashboard.monitoring.severity.monitor')}</span>
              </div>
            </div>
            <div className="clt-overview-card clt-overview-card--finalized">
              <div className="clt-overview-card__header">
                <div className="clt-overview-card__icon-wrap">
                  <Info size={22} aria-hidden="true" />
                </div>
              </div>
              <div className="clt-overview-card__main">
                <span className="clt-overview-card__kpi">{infoCount}</span>
                <span className="clt-overview-card__label">{t('dashboard.monitoring.severity.info')}</span>
              </div>
            </div>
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
                    className={`clt-pref-panel__status-dot ${subscription.tracked_topics.length > 0 ? 'clt-pref-panel__status-dot--active' : 'clt-pref-panel__status-dot--empty'}`}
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

          <section className="clt-section">
            <div className="clt-section-header">
              <h2 className="clt-section-title">{t('dashboard.monitoring.whyTitle')}</h2>
            </div>

            {/* Phase 26: real content once a company profile exists —
                company profile → tracked jurisdiction → how it connects,
                as a timeline (same jw-timeline pattern used for document
                tracking) instead of Phase 2's static plan/status summary. */}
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
                  <Link to="/dashboard/my-company" className="jw-btn jw-btn-outline jw-btn-sm" style={{ marginTop: 10, display: 'inline-flex' }}>
                    {t('dashboard.myCompany.addLink')}
                  </Link>
                </div>
              </div>
            )}
          </section>

          <section className="clt-section">
            <div className="clt-section-header">
              <h2 className="clt-section-title">{t('dashboard.monitoring.feedTitle')}</h2>
            </div>
            {alerts.length === 0 ? (
              <div className="clt-empty">
                <div className="clt-empty__icon">
                  <Radar size={26} aria-hidden="true" />
                </div>
                <p className="clt-empty__title">{t('dashboard.monitoring.feedEmptyTitle')}</p>
                <p className="clt-empty__sub">{t('dashboard.monitoring.feedEmptySub')}</p>
              </div>
            ) : (
              <div className="clt-alert-feed">
                {alerts.map(alert => (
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
                          <p><b>{t('dashboard.monitoring.impact')}</b> {alert.impact}</p>
                        )}
                        {alert.recommended_action && (
                          <p><b>{t('dashboard.monitoring.recommendedAction')}</b> {alert.recommended_action}</p>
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
