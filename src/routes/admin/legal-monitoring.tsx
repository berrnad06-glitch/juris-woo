import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  Loader2,
  AlertTriangle,
  Eye,
  Info,
  Users,
  Radar,
  Send,
  Sparkles,
  SlidersHorizontal,
  Check,
  CheckCircle2,
  CheckCheck,
  RotateCcw,
  Search,
  Building2,
  Calendar,
  Layers,
  FileText,
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { useAdminAuth } from '../../shared/context/AuthContext';
import { markSectionViewed } from '../../shared/lib/adminNotifications';
import {
  callPublishMonitoringAlert,
  MONITORING_TOPICS,
  TOPIC_CATEGORIES,
  TOPIC_METADATA_MAP,
  type MonitoringSeverity,
  type MonitoringTopic,
} from '../../shared/lib/monitoring';
import { MonitoringTopicIcon } from '../../client/components/MonitoringTopicIcon';
import type { CompanyProfile } from '../../shared/lib/companyProfile';

export const Route = createFileRoute('/admin/legal-monitoring')({
  component: AdminLegalMonitoring,
});

type SubscriptionStatus = 'trialing' | 'active' | 'cancelled' | 'past_due';

interface SubscriberOption {
  id: string; // client_id
  name: string;
  email: string;
  status: SubscriptionStatus;
  trial_ends_at: string | null;
  created_at: string;
  tracked_topics: MonitoringTopic[];
}

interface AlertHistoryRow {
  id: string;
  severity: MonitoringSeverity;
  title: string;
  description: string;
  impact: string | null;
  recommended_action: string | null;
  created_at: string;
  profiles: { name: string; email: string } | null;
}

const SEVERITY_ICONS: Record<MonitoringSeverity, typeof AlertTriangle> = {
  high: AlertTriangle,
  monitor: Eye,
  info: Info,
};

function MonitoringSeverityIcon({
  severity,
  size = 14,
}: {
  severity: MonitoringSeverity;
  size?: number;
}) {
  const Icon = SEVERITY_ICONS[severity] ?? Info;
  return <Icon size={size} aria-hidden="true" />;
}

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// ── Standalone Enhanced Client Detail Modal ──
function ClientDetailModal({
  client,
  companyProfile,
  statusLabel,
  onTargetClient,
  onClose,
}: {
  client: SubscriberOption;
  companyProfile: CompanyProfile | undefined;
  statusLabel: string;
  onTargetClient?: (client: SubscriberOption) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="clt-modal-overlay" onClick={onClose}>
      <div className="clt-modal" style={{ maxWidth: 560 }} onClick={e => e.stopPropagation()}>
        <div className="clt-modal__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} className="adm-mon-card__icon" aria-hidden="true" />
            <h3 className="clt-modal__title">{t('admin.monitoring.detailModalTitle')}</h3>
          </div>
          <button className="clt-modal__close" onClick={onClose} aria-label={t('common.close')}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Client Header Card */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--adm-surface-2, rgba(255,255,255,0.03))',
              border: '1px solid var(--adm-border)',
              borderRadius: 12,
              padding: '12px 16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #22b388, #1a9a77)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: 14,
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                {initials(client.name)}
              </div>
              <div className="adm-client-cell">
                <span className="adm-client-name" style={{ fontSize: 14.5 }}>{client.name}</span>
                <span className="adm-client-email">{client.email}</span>
              </div>
            </div>
            <span className="adm-badge adm-badge--monitoring-info" style={{ whiteSpace: 'nowrap' }}>
              {statusLabel}
            </span>
          </div>

          {/* Company Profile Details */}
          <div className="adm-meta-block">
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Building2 size={13} aria-hidden="true" />
              {t('admin.monitoring.companyProfile')}
            </label>
            {companyProfile?.company_name ? (
              <div
                style={{
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid var(--adm-border)',
                  borderRadius: 8,
                  padding: '10px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <span style={{ fontWeight: 700, color: 'var(--adm-text)', fontSize: 13.5 }}>
                  {companyProfile.company_name}
                  {companyProfile.legal_form ? ` (${companyProfile.legal_form})` : ''}
                </span>
                {companyProfile.activity && (
                  <span style={{ fontSize: 12.5, color: 'var(--adm-text-2)' }}>
                    {companyProfile.activity}
                  </span>
                )}
                <div style={{ display: 'flex', gap: 12, fontSize: 11.5, color: 'var(--adm-muted)' }}>
                  {companyProfile.country && <span>📍 {companyProfile.country}</span>}
                  {companyProfile.registration_number && <span>SIREN: {companyProfile.registration_number}</span>}
                </div>
              </div>
            ) : (
              <div
                style={{
                  background: 'rgba(234, 179, 8, 0.05)',
                  border: '1px solid rgba(234, 179, 8, 0.2)',
                  borderRadius: 8,
                  padding: '10px 14px',
                }}
              >
                <span className="adm-badge adm-badge--pending-review" style={{ alignSelf: 'flex-start' }}>
                  <AlertTriangle size={11} aria-hidden="true" />
                  {t('admin.monitoring.noCompanyProfile')}
                </span>
                <p className="adm-muted" style={{ margin: '6px 0 0', fontSize: 12 }}>
                  {t('admin.monitoring.noCompanyProfileHint')}
                </p>
              </div>
            )}
          </div>

          {/* Categorized Monitored Topics */}
          <div className="adm-meta-block">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <label style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Radar size={13} aria-hidden="true" />
                {t('admin.monitoring.trackedTopics')}
              </label>
              <span className="clt-pref-panel__status-badge" style={{ fontSize: 11, padding: '2px 8px' }}>
                {client.tracked_topics.length} / {MONITORING_TOPICS.length}
              </span>
            </div>

            {client.tracked_topics.length > 0 ? (
              <div className="clt-pref-chips" style={{ gap: 5, marginTop: 4 }}>
                {client.tracked_topics.map(topic => {
                  const meta = TOPIC_METADATA_MAP[topic];
                  return (
                    <span
                      key={topic}
                      className={`clt-pref-chip clt-pref-chip--${meta?.category ?? 'corporate_tax'}`}
                      style={{ fontSize: 12, padding: '4px 10px', cursor: 'default' }}
                    >
                      <span className="clt-pref-chip__icon" style={{ width: 18, height: 18 }}>
                        <MonitoringTopicIcon topic={topic} size={11} />
                      </span>
                      <span>{t(`dashboard.monitoring.topics.${topic}`)}</span>
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="adm-muted" style={{ margin: 0 }}>{t('admin.monitoring.noTrackedTopics')}</p>
            )}
          </div>

          {/* Action Footer */}
          {onTargetClient && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10, paddingTop: 14, borderTop: '1px solid var(--adm-border)' }}>
              <button type="button" className="adm-btn adm-btn--ghost" onClick={onClose}>
                {t('common.close')}
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--primary"
                onClick={() => {
                  onTargetClient(client);
                  onClose();
                }}
              >
                <Send size={13} aria-hidden="true" />
                {t('admin.monitoring.clientDetail.targetThisClient')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Standalone Alert Inspection Modal ──
function AlertDetailModal({
  alert,
  onClose,
}: {
  alert: AlertHistoryRow;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="clt-modal-overlay" onClick={onClose}>
      <div className="clt-modal" style={{ maxWidth: 580 }} onClick={e => e.stopPropagation()}>
        <div className="clt-modal__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={18} className="adm-mon-card__icon" aria-hidden="true" />
            <h3 className="clt-modal__title">{t('admin.monitoring.alertDetailModal.title')}</h3>
          </div>
          <button className="clt-modal__close" onClick={onClose} aria-label={t('common.close')}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="adm-mon-detail-grid">
          {/* Metadata Row */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span className={`adm-badge adm-badge--monitoring-${alert.severity}`}>
              <MonitoringSeverityIcon severity={alert.severity} size={12} />
              {t(`dashboard.monitoring.severity.${alert.severity}`)}
            </span>
            <span style={{ fontSize: 12.5, color: 'var(--adm-text-2)' }}>
              {new Date(alert.created_at).toLocaleString()}
            </span>
          </div>

          {/* Recipient */}
          <div className="adm-mon-detail-box">
            <span className="adm-mon-detail-box__label">{t('admin.monitoring.alertDetailModal.dispatchedTo')}</span>
            <div className="adm-client-cell">
              <span className="adm-client-name">{alert.profiles?.name ?? '—'}</span>
              <span className="adm-client-email">{alert.profiles?.email ?? '—'}</span>
            </div>
          </div>

          {/* Title & Description */}
          <div className="adm-mon-detail-box">
            <span className="adm-mon-detail-box__label">{t('admin.monitoring.alertDetailModal.contentTitle')}</span>
            <h4 style={{ margin: '0 0 6px', fontSize: 16, color: 'var(--adm-text)' }}>{alert.title}</h4>
            <p className="adm-mon-detail-box__content" style={{ margin: 0 }}>{alert.description}</p>
          </div>

          {/* Business Impact if present */}
          {alert.impact && (
            <div className="adm-mon-preview-card__block adm-mon-preview-card__block--impact">
              <span className="adm-mon-preview-card__block-label">
                <AlertTriangle size={12} aria-hidden="true" />
                {t('admin.monitoring.alertDetailModal.impactTitle')}
              </span>
              <span>{alert.impact}</span>
            </div>
          )}

          {/* Recommended Action if present */}
          {alert.recommended_action && (
            <div className="adm-mon-preview-card__block adm-mon-preview-card__block--action">
              <span className="adm-mon-preview-card__block-label">
                <Check size={12} aria-hidden="true" />
                {t('admin.monitoring.alertDetailModal.actionTitle')}
              </span>
              <span>{alert.recommended_action}</span>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={onClose}>
              {t('admin.monitoring.alertDetailModal.close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminLegalMonitoring() {
  const { t } = useTranslation();
  const { adminId } = useAdminAuth();

  // Notification bell: entering this section resets its unread count.
  useEffect(() => {
    if (adminId) void markSectionViewed(adminId, 'legal_monitoring');
  }, [adminId]);

  // Tab State
  const [activeTab, setActiveTab] = useState<'compose' | 'subscribers' | 'history'>('compose');

  // Search & Filters
  const [search, setSearch] = useState('');
  const [targetTopicFilter, setTargetTopicFilter] = useState<'all' | MonitoringTopic>('all');
  const [subscribersStatusFilter, setSubscribersStatusFilter] = useState<'all' | 'active' | 'trialing'>('all');
  const [historySeverityFilter, setHistorySeverityFilter] = useState<'all' | MonitoringSeverity>('all');
  const [historySearch, setHistorySearch] = useState('');

  // Data State
  const [subscribers, setSubscribers] = useState<SubscriberOption[]>([]);
  const [subscribersLoading, setSubscribersLoading] = useState(true);
  const [selected, setSelected] = useState<SubscriberOption[]>([]);
  const [detailClient, setDetailClient] = useState<SubscriberOption | null>(null);
  const [detailAlert, setDetailAlert] = useState<AlertHistoryRow | null>(null);
  const [companyProfiles, setCompanyProfiles] = useState<Record<string, CompanyProfile>>({});

  // Compose Form State
  const [severity, setSeverity] = useState<MonitoringSeverity>('info');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [impact, setImpact] = useState('');
  const [recommendedAction, setRecommendedAction] = useState('');

  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [publishSuccess, setPublishSuccess] = useState('');

  // History State
  const [history, setHistory] = useState<AlertHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyReload, setHistoryReload] = useState(0);

  // Fetch Subscribers & Profiles
  useEffect(() => {
    let cancelled = false;
    setSubscribersLoading(true);
    supabase
      .from('monitoring_subscriptions')
      .select('client_id, status, trial_ends_at, created_at, tracked_topics, profiles!client_id(name, email)')
      .in('status', ['trialing', 'active'])
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (cancelled) return;
        const rows = (data as unknown as Array<{
          client_id: string;
          status: SubscriptionStatus;
          trial_ends_at: string | null;
          created_at: string;
          tracked_topics: MonitoringTopic[];
          profiles: { name: string; email: string } | null;
        }> | null) ?? [];
        setSubscribers(
          rows.map(r => ({
            id: r.client_id,
            name: r.profiles?.name ?? '—',
            email: r.profiles?.email ?? '—',
            status: r.status,
            trial_ends_at: r.trial_ends_at,
            created_at: r.created_at,
            tracked_topics: r.tracked_topics ?? [],
          })),
        );
        setSubscribersLoading(false);

        const clientIds = rows.map(r => r.client_id);
        if (clientIds.length === 0) return;
        void supabase
          .from('client_company_profiles')
          .select('*')
          .in('client_id', clientIds)
          .then(({ data: profileRows }) => {
            if (cancelled) return;
            const map: Record<string, CompanyProfile> = {};
            for (const p of (profileRows as CompanyProfile[] | null) ?? []) {
              map[p.client_id] = p;
            }
            setCompanyProfiles(map);
          });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch History
  useEffect(() => {
    let cancelled = false;
    setHistoryLoading(true);
    supabase
      .from('monitoring_alerts')
      .select('id, severity, title, description, impact, recommended_action, created_at, profiles!client_id(name, email)')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => {
        if (cancelled) return;
        setHistory((data as unknown as AlertHistoryRow[] | null) ?? []);
        setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [historyReload]);

  // Executive KPI stats calculation
  const stats = useMemo(() => {
    const activeCount = subscribers.filter(s => s.status === 'active').length;
    const trialingCount = subscribers.filter(s => s.status === 'trialing').length;
    const totalDispatched = history.length;

    // Find most popular topic among subscribers
    const topicFrequency: Record<string, number> = {};
    for (const sub of subscribers) {
      for (const t of sub.tracked_topics) {
        topicFrequency[t] = (topicFrequency[t] ?? 0) + 1;
      }
    }
    let topTopicName = '—';
    let maxFreq = 0;
    for (const [topic, freq] of Object.entries(topicFrequency)) {
      if (freq > maxFreq) {
        maxFreq = freq;
        topTopicName = t(`dashboard.monitoring.topics.${topic}`);
      }
    }

    return {
      activeCount,
      trialingCount,
      totalDispatched,
      topTopicName: topTopicName !== '—' ? `${topTopicName} (${maxFreq})` : '—',
    };
  }, [subscribers, history, t]);

  // Topic-wise subscriber counts for quick filter pills
  const topicSubscriberCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const topic of MONITORING_TOPICS) {
      counts[topic] = subscribers.filter(s => s.tracked_topics.includes(topic)).length;
    }
    return counts;
  }, [subscribers]);

  // Filtered subscribers for Compose Targeting
  const targetedSubscribers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscribers.filter(s => {
      if (targetTopicFilter !== 'all' && !s.tracked_topics.includes(targetTopicFilter)) {
        return false;
      }
      if (!q) return true;
      const comp = companyProfiles[s.id]?.company_name?.toLowerCase() ?? '';
      return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q) || comp.includes(q);
    });
  }, [subscribers, search, targetTopicFilter, companyProfiles]);

  // Filtered subscribers for Subscribers Directory Tab
  const directorySubscribers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscribers.filter(s => {
      if (subscribersStatusFilter !== 'all' && s.status !== subscribersStatusFilter) {
        return false;
      }
      if (!q) return true;
      const comp = companyProfiles[s.id]?.company_name?.toLowerCase() ?? '';
      return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q) || comp.includes(q);
    });
  }, [subscribers, search, subscribersStatusFilter, companyProfiles]);

  // Filtered history
  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return history.filter(row => {
      if (historySeverityFilter !== 'all' && row.severity !== historySeverityFilter) {
        return false;
      }
      if (!q) return true;
      const clientName = row.profiles?.name?.toLowerCase() ?? '';
      const clientEmail = row.profiles?.email?.toLowerCase() ?? '';
      return row.title.toLowerCase().includes(q) || clientName.includes(q) || clientEmail.includes(q);
    });
  }, [history, historySearch, historySeverityFilter]);

  function statusLabel(sub: Pick<SubscriberOption, 'status' | 'trial_ends_at' | 'created_at'>): string {
    if (sub.status === 'trialing' && sub.trial_ends_at) {
      const days = Math.max(0, Math.ceil((new Date(sub.trial_ends_at).getTime() - Date.now()) / 86_400_000));
      return t('admin.monitoring.trialDaysLeft', { count: days });
    }
    if (sub.status === 'active') {
      return t('admin.monitoring.activeSince', { date: new Date(sub.created_at).toLocaleDateString() });
    }
    return t(`dashboard.monitoring.status.${sub.status}`);
  }

  function toggleSelect(client: SubscriberOption) {
    setSelected(prev =>
      prev.some(c => c.id === client.id) ? prev.filter(c => c.id !== client.id) : [...prev, client],
    );
  }

  function removeSelected(id: string) {
    setSelected(prev => prev.filter(c => c.id !== id));
  }

  function handleSelectAllTargeted() {
    setSelected(prev => {
      const map = new Map(prev.map(c => [c.id, c]));
      for (const client of targetedSubscribers) {
        map.set(client.id, client);
      }
      return Array.from(map.values());
    });
  }

  function handleTargetFromDirectory(client: SubscriberOption) {
    if (!selected.some(c => c.id === client.id)) {
      setSelected(prev => [...prev, client]);
    }
    setActiveTab('compose');
  }

  const canPublish = selected.length > 0 && title.trim().length > 0 && description.trim().length > 0 && !publishing;

  async function handlePublish() {
    if (!canPublish) return;
    setPublishError('');
    setPublishSuccess('');
    setPublishing(true);
    const result = await callPublishMonitoringAlert({
      clientIds: selected.map(c => c.id),
      severity,
      title: title.trim(),
      description: description.trim(),
      ...(impact.trim() ? { impact: impact.trim() } : {}),
      ...(recommendedAction.trim() ? { recommendedAction: recommendedAction.trim() } : {}),
    });
    setPublishing(false);
    if (!result.ok) {
      setPublishError(result.message);
      return;
    }
    setPublishSuccess(t('admin.monitoring.publishSuccess', { count: result.published }));
    setSelected([]);
    setTitle('');
    setDescription('');
    setImpact('');
    setRecommendedAction('');
    setSeverity('info');
    setHistoryReload(v => v + 1);
  }

  return (
    <div className="adm-mon-container">
      {/* ── Page Header ── */}
      <div className="adm-mon-header">
        <div className="adm-mon-header__title-group">
          <div className="adm-mon-header__title-row">
            <h2 className="adm-mon-header__title">{t('admin.monitoring.pageTitle')}</h2>
            <span className="adm-mon-header__badge">
              <Radar size={13} aria-hidden="true" />
              {subscribers.length} {t('admin.monitoring.stats.activeSubscribers')}
            </span>
          </div>
          <p className="adm-mon-header__sub">{t('admin.monitoring.pageSubtitle')}</p>
        </div>
      </div>

      {/* ── KPI Stats Cards ── */}
      <div className="adm-mon-stats">
        <div className="adm-mon-stat-card">
          <div className="adm-mon-stat-card__icon adm-mon-stat-card__icon--subscribers">
            <Users size={20} aria-hidden="true" />
          </div>
          <div className="adm-mon-stat-card__info">
            <span className="adm-mon-stat-card__value">{stats.activeCount}</span>
            <span className="adm-mon-stat-card__label">{t('admin.monitoring.stats.activeSubscribers')}</span>
          </div>
        </div>

        <div className="adm-mon-stat-card">
          <div className="adm-mon-stat-card__icon adm-mon-stat-card__icon--trial">
            <Calendar size={20} aria-hidden="true" />
          </div>
          <div className="adm-mon-stat-card__info">
            <span className="adm-mon-stat-card__value">{stats.trialingCount}</span>
            <span className="adm-mon-stat-card__label">{t('admin.monitoring.stats.trialingAccounts')}</span>
          </div>
        </div>

        <div className="adm-mon-stat-card">
          <div className="adm-mon-stat-card__icon adm-mon-stat-card__icon--alerts">
            <Send size={20} aria-hidden="true" />
          </div>
          <div className="adm-mon-stat-card__info">
            <span className="adm-mon-stat-card__value">{stats.totalDispatched}</span>
            <span className="adm-mon-stat-card__label">{t('admin.monitoring.stats.alertsPublished')}</span>
          </div>
        </div>

        <div className="adm-mon-stat-card">
          <div className="adm-mon-stat-card__icon adm-mon-stat-card__icon--topics">
            <Layers size={20} aria-hidden="true" />
          </div>
          <div className="adm-mon-stat-card__info">
            <span className="adm-mon-stat-card__value" style={{ fontSize: 16 }}>{stats.topTopicName}</span>
            <span className="adm-mon-stat-card__label">{t('admin.monitoring.stats.topTopic')}</span>
          </div>
        </div>
      </div>

      {/* ── Navigation Tabs ── */}
      <div className="adm-mon-tabs-nav" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'compose'}
          className={`adm-mon-tab-btn ${activeTab === 'compose' ? 'adm-mon-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('compose')}
        >
          <Send size={15} aria-hidden="true" />
          <span>{t('admin.monitoring.tabs.compose')}</span>
          {selected.length > 0 && <span className="adm-mon-tab-btn__badge">{selected.length}</span>}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'subscribers'}
          className={`adm-mon-tab-btn ${activeTab === 'subscribers' ? 'adm-mon-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('subscribers')}
        >
          <Users size={15} aria-hidden="true" />
          <span>{t('admin.monitoring.tabs.subscribers')}</span>
          <span className="adm-mon-tab-btn__badge">{subscribers.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'history'}
          className={`adm-mon-tab-btn ${activeTab === 'history' ? 'adm-mon-tab-btn--active' : ''}`}
          onClick={() => setActiveTab('history')}
        >
          <FileText size={15} aria-hidden="true" />
          <span>{t('admin.monitoring.tabs.history')}</span>
          <span className="adm-mon-tab-btn__badge">{history.length}</span>
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 1: COMPOSE & DISPATCH STUDIO
          ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'compose' && (
        <div className="adm-mon-studio">
          {/* Left Column: Editor & Targeting */}
          <div className="adm-mon-studio__form">
            {/* Step 1: Smart Recipient Selector */}
            <div className="adm-mon-card">
              <div className="adm-mon-card__header">
                <div className="adm-mon-card__title-group">
                  <Users size={18} className="adm-mon-card__icon" aria-hidden="true" />
                  <h3 className="adm-mon-card__title">{t('admin.monitoring.targeting.title')}</h3>
                </div>
                <span className="adm-badge adm-badge--monitoring-info">
                  {t('admin.monitoring.targeting.selectedCount', {
                    count: selected.length,
                    total: subscribers.length,
                  })}
                </span>
              </div>

              <div className="adm-mon-targeting-controls">
                {/* Search & Topic Selector */}
                <div className="adm-mon-filter-row">
                  <div className="clt-pref-search" style={{ flex: 1, minWidth: 200 }}>
                    <Search size={15} className="clt-pref-search__icon" aria-hidden="true" />
                    <input
                      type="text"
                      className="clt-pref-search__input"
                      placeholder={t('admin.monitoring.searchSubscribers')}
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                    />
                    {search && (
                      <button
                        type="button"
                        className="clt-pref-search__clear"
                        onClick={() => setSearch('')}
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <select
                    className="adm-mon-topic-select"
                    value={targetTopicFilter}
                    onChange={e => setTargetTopicFilter(e.target.value as 'all' | MonitoringTopic)}
                    aria-label={t('admin.monitoring.targeting.targetByTopic')}
                  >
                    <option value="all">🌐 {t('admin.monitoring.targeting.allTopics')}</option>
                    {TOPIC_CATEGORIES.map(cat => (
                      <optgroup key={cat.id} label={t(cat.labelKey)}>
                        {MONITORING_TOPICS.filter(top => TOPIC_METADATA_MAP[top].category === cat.id).map(top => (
                          <option key={top} value={top}>
                            {t(`dashboard.monitoring.topics.${top}`)} ({topicSubscriberCounts[top] ?? 0})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  <div className="adm-mon-bulk-btn-group">
                    <button
                      type="button"
                      className="adm-btn adm-btn--sm adm-btn--ghost"
                      onClick={handleSelectAllTargeted}
                      title={t('admin.monitoring.targeting.selectAll')}
                    >
                      <CheckCheck size={14} aria-hidden="true" />
                      <span>{t('admin.monitoring.targeting.selectAll')}</span>
                    </button>
                    {selected.length > 0 && (
                      <button
                        type="button"
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                        onClick={() => setSelected([])}
                        title={t('admin.monitoring.targeting.clearSelection')}
                      >
                        <RotateCcw size={13} aria-hidden="true" />
                        <span>{t('admin.monitoring.targeting.clearSelection')}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Quick Topic Pills Bar */}
                <div className="adm-mon-quick-pills">
                  <button
                    type="button"
                    className={`adm-mon-quick-pill ${targetTopicFilter === 'all' ? 'adm-mon-quick-pill--active' : ''}`}
                    onClick={() => setTargetTopicFilter('all')}
                  >
                    <span>{t('admin.monitoring.targeting.allTopics')}</span>
                    <span className="adm-mon-quick-pill__count">{subscribers.length}</span>
                  </button>
                  {MONITORING_TOPICS.map(top => {
                    const count = topicSubscriberCounts[top] ?? 0;
                    if (count === 0) return null;
                    const isActive = targetTopicFilter === top;
                    return (
                      <button
                        key={top}
                        type="button"
                        className={`adm-mon-quick-pill ${isActive ? 'adm-mon-quick-pill--active' : ''}`}
                        onClick={() => setTargetTopicFilter(isActive ? 'all' : top)}
                      >
                        <MonitoringTopicIcon topic={top} size={12} />
                        <span>{t(`dashboard.monitoring.topics.${top}`)}</span>
                        <span className="adm-mon-quick-pill__count">{count}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Recipients Badge Bar */}
                {selected.length > 0 && (
                  <div className="adm-mon-selected-box">
                    <div className="adm-mon-selected-box__header">
                      <span className="adm-mon-selected-box__title">
                        {t('admin.monitoring.targeting.selectedRecipients', { count: selected.length })}
                      </span>
                      <button
                        type="button"
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                        style={{ padding: '2px 8px', fontSize: 11.5 }}
                        onClick={() => setSelected([])}
                      >
                        {t('admin.monitoring.targeting.clearSelection')}
                      </button>
                    </div>
                    <div className="adm-mon-selected-chips">
                      {selected.map(client => (
                        <span key={client.id} className="adm-mon-recipient-chip">
                          <span>{client.name}</span>
                          <button
                            type="button"
                            className="adm-mon-recipient-chip__remove"
                            onClick={() => removeSelected(client.id)}
                            aria-label={`Remove ${client.name}`}
                          >
                            <X size={12} aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Interactive Recipient Picker Table */}
                {subscribersLoading ? (
                  <p className="adm-muted">{t('common.loading')}</p>
                ) : targetedSubscribers.length === 0 ? (
                  <p className="adm-muted" style={{ padding: '12px 0' }}>{t('admin.monitoring.noSubscribers')}</p>
                ) : (
                  <div className="adm-mon-picker-wrap">
                    <table className="adm-mon-picker-table">
                      <tbody>
                        {targetedSubscribers.map(sub => {
                          const isSelected = selected.some(c => c.id === sub.id);
                          return (
                            <tr
                              key={sub.id}
                              className={isSelected ? 'adm-mon-picker-table tr--selected' : ''}
                              onClick={() => toggleSelect(sub)}
                            >
                              <td style={{ width: 36 }}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelect(sub)}
                                  onClick={e => e.stopPropagation()}
                                  aria-label={`Select ${sub.name}`}
                                />
                              </td>
                              <td>
                                <div className="adm-client-cell">
                                  <span className="adm-client-name">{sub.name}</span>
                                  <span className="adm-client-email">{sub.email}</span>
                                </div>
                              </td>
                              <td>
                                {companyProfiles[sub.id]?.company_name ? (
                                  <span className="adm-badge adm-badge--approved" style={{ fontSize: 11.5 }}>
                                    {companyProfiles[sub.id]!.company_name}
                                  </span>
                                ) : (
                                  <span className="adm-badge adm-badge--pending-review" style={{ fontSize: 11 }}>
                                    {t('admin.monitoring.noCompanyProfile')}
                                  </span>
                                )}
                              </td>
                              <td>
                                <span className="adm-badge adm-badge--monitoring-info" style={{ fontSize: 11.5 }}>
                                  {statusLabel(sub)}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn--sm adm-btn--ghost"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setDetailClient(sub);
                                  }}
                                >
                                  {t('admin.monitoring.viewDetail')}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Step 2: Severity Selector & Content Editor */}
            <div className="adm-mon-card">
              <div className="adm-mon-card__header">
                <div className="adm-mon-card__title-group">
                  <SlidersHorizontal size={18} className="adm-mon-card__icon" aria-hidden="true" />
                  <h3 className="adm-mon-card__title">{t('admin.monitoring.severitySelect.label')}</h3>
                </div>
              </div>

              {/* Visual Radio Cards for Severity */}
              <div className="adm-mon-severity-grid" role="radiogroup" aria-label={t('admin.monitoring.severitySelect.label')}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={severity === 'high'}
                  className={`adm-mon-severity-card adm-mon-severity-card--high ${
                    severity === 'high' ? 'adm-mon-severity-card--active' : ''
                  }`}
                  onClick={() => setSeverity('high')}
                >
                  <div className="adm-mon-severity-card__header">
                    <div className="adm-mon-severity-card__icon-wrap">
                      <AlertTriangle size={15} aria-hidden="true" />
                    </div>
                    <span className="adm-mon-severity-card__title">{t('admin.monitoring.severitySelect.highTitle')}</span>
                  </div>
                  <span className="adm-mon-severity-card__desc">{t('admin.monitoring.severitySelect.highDesc')}</span>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={severity === 'monitor'}
                  className={`adm-mon-severity-card adm-mon-severity-card--monitor ${
                    severity === 'monitor' ? 'adm-mon-severity-card--active' : ''
                  }`}
                  onClick={() => setSeverity('monitor')}
                >
                  <div className="adm-mon-severity-card__header">
                    <div className="adm-mon-severity-card__icon-wrap">
                      <Eye size={15} aria-hidden="true" />
                    </div>
                    <span className="adm-mon-severity-card__title">{t('admin.monitoring.severitySelect.monitorTitle')}</span>
                  </div>
                  <span className="adm-mon-severity-card__desc">{t('admin.monitoring.severitySelect.monitorDesc')}</span>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={severity === 'info'}
                  className={`adm-mon-severity-card adm-mon-severity-card--info ${
                    severity === 'info' ? 'adm-mon-severity-card--active' : ''
                  }`}
                  onClick={() => setSeverity('info')}
                >
                  <div className="adm-mon-severity-card__header">
                    <div className="adm-mon-severity-card__icon-wrap">
                      <Info size={15} aria-hidden="true" />
                    </div>
                    <span className="adm-mon-severity-card__title">{t('admin.monitoring.severitySelect.infoTitle')}</span>
                  </div>
                  <span className="adm-mon-severity-card__desc">{t('admin.monitoring.severitySelect.infoDesc')}</span>
                </button>
              </div>

              {/* Alert Content Form */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 6 }}>
                <div className="adm-login-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label>{t('admin.monitoring.alertTitle')}</label>
                    <span className="adm-muted" style={{ fontSize: 11 }}>{title.length}/120</span>
                  </div>
                  <input
                    className="adm-login-input"
                    maxLength={120}
                    placeholder="e.g. EU AI Act Compliance Window Opening"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                  />
                </div>

                <div className="adm-login-field">
                  <label>{t('admin.monitoring.description')}</label>
                  <textarea
                    className="adm-login-input"
                    rows={4}
                    placeholder="Provide a clear, actionable summary of the legal change or statutory alert…"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                  />
                </div>

                {/* Conditional Impact & Recommended Action */}
                {(severity === 'high' || severity === 'monitor') && (
                  <>
                    <div className="adm-login-field">
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#f43f5e' }}>
                        <AlertTriangle size={13} aria-hidden="true" />
                        {t('admin.monitoring.impact')}
                      </label>
                      <textarea
                        className="adm-login-input"
                        rows={2}
                        placeholder="What is the direct risk or business consequence for the client?"
                        value={impact}
                        onChange={e => setImpact(e.target.value)}
                      />
                    </div>

                    <div className="adm-login-field">
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#22b388' }}>
                        <Check size={13} aria-hidden="true" />
                        {t('admin.monitoring.recommendedAction')}
                      </label>
                      <textarea
                        className="adm-login-input"
                        rows={2}
                        placeholder="What specific actions should the client execute to stay compliant?"
                        value={recommendedAction}
                        onChange={e => setRecommendedAction(e.target.value)}
                      />
                    </div>
                  </>
                )}

                {/* Feedback Alerts */}
                {publishError && <p className="adm-login-error" style={{ margin: 0 }}>{publishError}</p>}
                {publishSuccess && <p className="adm-login-success" style={{ margin: 0 }}>{publishSuccess}</p>}

                {/* Action Bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 }}>
                  <div style={{ fontSize: 12.5, color: 'var(--adm-text-2)' }}>
                    {selected.length === 0 ? (
                      <span style={{ color: '#eab308' }}>⚠️ {t('admin.monitoring.targeting.noRecipientsSelected')}</span>
                    ) : (
                      <span>
                        🎯 {t('admin.monitoring.publishSuccess', { count: selected.length })}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="adm-btn adm-btn--primary"
                    disabled={!canPublish}
                    onClick={() => void handlePublish()}
                  >
                    {publishing ? (
                      <Loader2 size={15} className="jw-btn-spinner" aria-hidden="true" />
                    ) : (
                      <>
                        <Send size={14} aria-hidden="true" />
                        <span>{t('admin.monitoring.publish')} ({selected.length})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Client Preview */}
          <div className="adm-mon-studio__preview">
            <div className="adm-mon-preview-container">
              <div className="adm-mon-preview-header">
                <h4 className="adm-mon-preview-header__title">
                  <Sparkles size={16} className="adm-mon-card__icon" aria-hidden="true" />
                  {t('admin.monitoring.preview.title')}
                </h4>
                <span className="adm-mon-preview-header__tag">
                  {t('admin.monitoring.preview.badge')}
                </span>
              </div>
              <p className="adm-muted" style={{ fontSize: 12, margin: 0 }}>
                {t('admin.monitoring.preview.hint')}
              </p>

              {/* The Rendered Preview Card — same classes as the real
                  client-side alert card (clt-alert-card family, dashboard/
                  monitoring.tsx's alert feed), not a bespoke admin-only
                  style, so this is a true preview of what the client will
                  actually see rather than an approximation of it. */}
              <div className="clt-alert-card">
                <div className="clt-alert-card__head">
                  <span className={`clt-status clt-status--monitoring-${severity}`}>
                    <MonitoringSeverityIcon severity={severity} size={12} />
                    <span>{t(`dashboard.monitoring.severity.${severity}`)}</span>
                  </span>
                  <span className="clt-alert-card__date">{new Date().toLocaleDateString()}</span>
                </div>

                <h3 className="clt-alert-card__title">
                  {title.trim() || 'Headline: Title of the Regulatory Alert'}
                </h3>

                <p className="clt-alert-card__desc">
                  {description.trim() ||
                    'Detailed description of the upcoming legislative update, deadline, or compliance requirement…'}
                </p>

                {(severity === 'high' || severity === 'monitor' || impact.trim() || recommendedAction.trim()) && (
                  <div className="clt-alert-card__extra">
                    {(impact.trim() || severity === 'high' || severity === 'monitor') && (
                      <div className="clt-alert-card__callout clt-alert-card__callout--impact">
                        <span className="clt-alert-card__callout-label">
                          <AlertTriangle size={13} aria-hidden="true" />
                          {t('dashboard.monitoring.impact')}
                        </span>
                        {impact.trim() || 'Business impact analysis and operational implications for your company.'}
                      </div>
                    )}
                    {(recommendedAction.trim() || severity === 'high' || severity === 'monitor') && (
                      <div className="clt-alert-card__callout clt-alert-card__callout--action">
                        <span className="clt-alert-card__callout-label">
                          <CheckCircle2 size={13} aria-hidden="true" />
                          {t('dashboard.monitoring.recommendedAction')}
                        </span>
                        {recommendedAction.trim() || 'Recommended steps and actions to take before the effective date.'}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 2: SUBSCRIBERS DIRECTORY
          ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'subscribers' && (
        <section className="adm-section">
          <div className="adm-section-header">
            <div>
              <h2>{t('admin.monitoring.subscribersTable.title')}</h2>
              <p className="adm-muted" style={{ margin: 0, fontSize: 13 }}>
                {t('admin.monitoring.subscribersTable.subtitle')}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <div className="clt-pref-search" style={{ minWidth: 260 }}>
                <Search size={15} className="clt-pref-search__icon" aria-hidden="true" />
                <input
                  type="text"
                  className="clt-pref-search__input"
                  placeholder={t('admin.monitoring.subscribersTable.searchPlaceholder')}
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                {search && (
                  <button type="button" className="clt-pref-search__clear" onClick={() => setSearch('')}>
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>

              <select
                className="adm-mon-topic-select"
                value={subscribersStatusFilter}
                onChange={e => setSubscribersStatusFilter(e.target.value as 'all' | 'active' | 'trialing')}
              >
                <option value="all">{t('admin.monitoring.subscribersTable.filterAll')}</option>
                <option value="active">{t('admin.monitoring.subscribersTable.filterActive')}</option>
                <option value="trialing">{t('admin.monitoring.subscribersTable.filterTrialing')}</option>
              </select>
            </div>
          </div>

          {subscribersLoading ? (
            <p className="adm-muted">{t('common.loading')}</p>
          ) : directorySubscribers.length === 0 ? (
            <p className="adm-muted">{t('admin.monitoring.subscribersTable.noSearchResults')}</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>{t('admin.monitoring.subscribersTable.clientCol')}</th>
                    <th>{t('admin.monitoring.subscribersTable.companyCol')}</th>
                    <th>{t('admin.monitoring.subscribersTable.statusCol')}</th>
                    <th>{t('admin.monitoring.subscribersTable.topicsCol')}</th>
                    <th>{t('admin.monitoring.subscribersTable.actionsCol')}</th>
                  </tr>
                </thead>
                <tbody>
                  {directorySubscribers.map(sub => {
                    const isSelected = selected.some(c => c.id === sub.id);
                    return (
                      <tr key={sub.id}>
                        <td>
                          <div className="adm-client-cell">
                            <span className="adm-client-name">{sub.name}</span>
                            <span className="adm-client-email">{sub.email}</span>
                          </div>
                        </td>
                        <td>
                          {companyProfiles[sub.id]?.company_name ? (
                            <span className="adm-badge adm-badge--approved">
                              {companyProfiles[sub.id]!.company_name}
                            </span>
                          ) : (
                            <span className="adm-badge adm-badge--pending-review">
                              <AlertTriangle size={11} aria-hidden="true" />
                              {t('admin.monitoring.noCompanyProfile')}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className="adm-badge adm-badge--monitoring-info">
                            {statusLabel(sub)}
                          </span>
                        </td>
                        <td>
                          <div className="adm-mon-topics-cell">
                            {sub.tracked_topics.slice(0, 3).map(top => (
                              <span
                                key={top}
                                className={`clt-pref-chip clt-pref-chip--${TOPIC_METADATA_MAP[top]?.category ?? 'corporate_tax'}`}
                                style={{ fontSize: 11, padding: '2px 8px' }}
                              >
                                <span className="clt-pref-chip__icon" style={{ width: 14, height: 14 }}>
                                  <MonitoringTopicIcon topic={top} size={9} />
                                </span>
                                <span>{t(`dashboard.monitoring.topics.${top}`)}</span>
                              </span>
                            ))}
                            {sub.tracked_topics.length > 3 && (
                              <span className="clt-pref-chip" style={{ fontSize: 11, padding: '2px 6px' }}>
                                +{sub.tracked_topics.length - 3}
                              </span>
                            )}
                            {sub.tracked_topics.length === 0 && (
                              <span className="adm-muted" style={{ fontSize: 12 }}>—</span>
                            )}
                          </div>
                        </td>
                        <td className="adm-table__actions-cell">
                          <button
                            type="button"
                            className="adm-btn adm-btn--sm adm-btn--ghost"
                            onClick={() => setDetailClient(sub)}
                          >
                            {t('admin.monitoring.viewDetail')}
                          </button>
                          <button
                            type="button"
                            className={`adm-btn adm-btn--sm ${isSelected ? 'adm-btn--primary' : 'adm-btn--ghost'}`}
                            onClick={() => handleTargetFromDirectory(sub)}
                          >
                            <Send size={12} aria-hidden="true" />
                            {isSelected ? t('admin.monitoring.remove') : t('admin.monitoring.subscribersTable.targetAction')}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 3: BROADCAST HISTORY LOG
          ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'history' && (
        <section className="adm-section">
          <div className="adm-section-header">
            <div>
              <h2>{t('admin.monitoring.historyTable.title')}</h2>
              <p className="adm-muted" style={{ margin: 0, fontSize: 13 }}>
                {t('admin.monitoring.historyTable.subtitle')}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <div className="clt-pref-search" style={{ minWidth: 260 }}>
                <Search size={15} className="clt-pref-search__icon" aria-hidden="true" />
                <input
                  type="text"
                  className="clt-pref-search__input"
                  placeholder={t('admin.monitoring.historyTable.searchPlaceholder')}
                  value={historySearch}
                  onChange={e => setHistorySearch(e.target.value)}
                />
                {historySearch && (
                  <button type="button" className="clt-pref-search__clear" onClick={() => setHistorySearch('')}>
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>

              <select
                className="adm-mon-topic-select"
                value={historySeverityFilter}
                onChange={e => setHistorySeverityFilter(e.target.value as 'all' | MonitoringSeverity)}
              >
                <option value="all">{t('admin.monitoring.historyTable.filterAll')}</option>
                <option value="high">🔴 {t('dashboard.monitoring.severity.high')}</option>
                <option value="monitor">🟡 {t('dashboard.monitoring.severity.monitor')}</option>
                <option value="info">🔵 {t('dashboard.monitoring.severity.info')}</option>
              </select>
            </div>
          </div>

          {historyLoading ? (
            <p className="adm-muted">{t('common.loading')}</p>
          ) : filteredHistory.length === 0 ? (
            <p className="adm-muted">{t('admin.monitoring.historyTable.noHistoryFound')}</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>{t('admin.monitoring.historyTable.dateCol')}</th>
                    <th>{t('admin.monitoring.historyTable.clientCol')}</th>
                    <th>{t('admin.monitoring.historyTable.severityCol')}</th>
                    <th>{t('admin.monitoring.historyTable.titleCol')}</th>
                    <th>{t('admin.monitoring.historyTable.actionsCol')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.map(row => (
                    <tr key={row.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {new Date(row.created_at).toLocaleDateString()}
                      </td>
                      <td>
                        <div className="adm-client-cell">
                          <span className="adm-client-name">{row.profiles?.name ?? '—'}</span>
                          <span className="adm-client-email">{row.profiles?.email ?? '—'}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`adm-badge adm-badge--monitoring-${row.severity}`}>
                          <MonitoringSeverityIcon severity={row.severity} size={11} />
                          {t(`dashboard.monitoring.severity.${row.severity}`)}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600 }}>{row.title}</td>
                      <td className="adm-table__actions-cell">
                        <button
                          type="button"
                          className="adm-btn adm-btn--sm adm-btn--ghost"
                          onClick={() => setDetailAlert(row)}
                        >
                          <Eye size={13} aria-hidden="true" />
                          {t('admin.monitoring.historyTable.viewDetail')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ── Client Detail Modal ── */}
      {detailClient && (
        <ClientDetailModal
          client={detailClient}
          companyProfile={companyProfiles[detailClient.id]}
          statusLabel={statusLabel(detailClient)}
          onTargetClient={handleTargetFromDirectory}
          onClose={() => setDetailClient(null)}
        />
      )}

      {/* ── Alert Inspection Modal ── */}
      {detailAlert && (
        <AlertDetailModal
          alert={detailAlert}
          onClose={() => setDetailAlert(null)}
        />
      )}
    </div>
  );
}
