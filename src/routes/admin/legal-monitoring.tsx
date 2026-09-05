import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { useAdminAuth } from '../../shared/context/AuthContext';
import { markSectionViewed } from '../../shared/lib/adminNotifications';
import {
  callPublishMonitoringAlert,
  MONITORING_TOPICS,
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
  created_at: string;
  profiles: { name: string; email: string } | null;
}

// Standalone "View detail" panel — reachable straight from the subscriber
// list, independent of the alert-composing flow below (adding a client to
// `selected` there is a separate action; this modal doesn't touch that
// state at all). Deliberately its own render rather than sharing markup
// with the "Recipient details" card in the publish form, so a future edit
// to either one can't accidentally affect the other.
function ClientDetailModal({
  client,
  companyProfile,
  statusLabel,
  onClose,
}: {
  client: SubscriberOption;
  companyProfile: CompanyProfile | undefined;
  statusLabel: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="clt-modal-overlay" onClick={onClose}>
      <div className="clt-modal" onClick={e => e.stopPropagation()}>
        <div className="clt-modal__header">
          <h3 className="clt-modal__title">{t('admin.monitoring.detailModalTitle')}</h3>
          <button className="clt-modal__close" onClick={onClose} aria-label={t('common.close')}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="adm-client-cell" style={{ marginBottom: 12 }}>
          <span className="adm-client-name">{client.name}</span>
          <span className="adm-client-email">{client.email}</span>
        </div>

        <span
          className="adm-badge adm-badge--monitoring-info"
          style={{ alignSelf: 'flex-start', display: 'inline-flex', marginBottom: 14 }}
        >
          {statusLabel}
        </span>

        <div className="adm-meta-block">
          <label>{t('admin.monitoring.companyProfile')}</label>
          {companyProfile?.company_name ? (
            <span>
              {companyProfile.company_name}
              {companyProfile.activity ? ` — ${companyProfile.activity}` : ''}
              {companyProfile.country ? ` (${companyProfile.country})` : ''}
            </span>
          ) : (
            <>
              <span className="adm-badge adm-badge--pending-review" style={{ alignSelf: 'flex-start' }}>
                <AlertTriangle size={11} aria-hidden="true" />
                {t('admin.monitoring.noCompanyProfile')}
              </span>
              <p className="adm-muted" style={{ margin: '6px 0 0' }}>{t('admin.monitoring.noCompanyProfileHint')}</p>
            </>
          )}
        </div>

        <div className="adm-meta-block">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <label style={{ margin: 0 }}>{t('admin.monitoring.trackedTopics')}</label>
            {client.tracked_topics.length > 0 && (
              <span className="clt-pref-panel__status-badge" style={{ fontSize: 11, padding: '2px 8px' }}>
                {client.tracked_topics.length} / {MONITORING_TOPICS.length}
              </span>
            )}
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
            <span>{t('admin.monitoring.noTrackedTopics')}</span>
          )}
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
  const [search, setSearch] = useState('');
  const [subscribers, setSubscribers] = useState<SubscriberOption[]>([]);
  const [subscribersLoading, setSubscribersLoading] = useState(true);
  const [selected, setSelected] = useState<SubscriberOption[]>([]);
  const [detailClient, setDetailClient] = useState<SubscriberOption | null>(null);
  // Audit finding (this fix round): this panel was built before "My
  // Company" (Phase 3) existed and never queried `client_company_profiles`
  // at all — every subscriber unconditionally showed the "no company
  // profile yet" placeholder via a hardcoded HAS_COMPANY_PROFILES_TABLE =
  // false constant, real profile or not. Replaced with a real bulk fetch,
  // keyed by client_id — empty/missing entries are the only genuine
  // "no profile" case now.
  const [companyProfiles, setCompanyProfiles] = useState<Record<string, CompanyProfile>>({});

  const [severity, setSeverity] = useState<MonitoringSeverity>('info');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [impact, setImpact] = useState('');
  const [recommendedAction, setRecommendedAction] = useState('');

  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [publishSuccess, setPublishSuccess] = useState('');

  const [history, setHistory] = useState<AlertHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyReload, setHistoryReload] = useState(0);

  // Fix round: the recipient list used to be a generic client search — it
  // now only ever shows real Legal Monitoring subscribers (trialing or
  // active), fetched once rather than per-keystroke since this list is
  // naturally small (a paid add-on's subscriber base, not the whole client
  // table). `search` below just filters this fetched set client-side.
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

  const filteredSubscribers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter(s => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q));
  }, [subscribers, search]);

  useEffect(() => {
    let cancelled = false;
    setHistoryLoading(true);
    supabase
      .from('monitoring_alerts')
      .select('id, severity, title, description, created_at, profiles!client_id(name, email)')
      .order('created_at', { ascending: false })
      .limit(30)
      .then(({ data }) => {
        if (cancelled) return;
        setHistory((data as unknown as AlertHistoryRow[] | null) ?? []);
        setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [historyReload]);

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

  const canPublish = selected.length > 0 && title.trim() && description.trim() && !publishing;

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
    <div className="adm-clients">
      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('admin.monitoring.publishTitle')}</h2>
        </div>

        {/* Fix round: every field below used to sit directly in the
            section with no shared vertical rhythm — `.adm-login-field`
            only supplies its own internal label/input gap, not spacing
            between fields. Wrapping in `.adm-login-form` (the same
            container admin/clients.tsx uses around this exact field
            pattern) gives the standard 16px gap between fields. */}
        <div className="adm-login-form">
          <div className="adm-login-field">
            <label>{t('admin.monitoring.recipients')}</label>
            <input
              className="adm-login-input"
              type="search"
              placeholder={t('admin.monitoring.searchSubscribers')}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <p className="adm-muted" style={{ margin: 0 }}>{t('admin.monitoring.recipientsHint')}</p>

            {subscribersLoading ? (
              <p className="adm-muted">{t('common.loading')}</p>
            ) : filteredSubscribers.length === 0 ? (
              <p className="adm-muted">{t('admin.monitoring.noSubscribers')}</p>
            ) : (
              <div className="adm-table-wrap" style={{ marginTop: 8 }}>
                <table className="adm-table">
                  <tbody>
                    {filteredSubscribers.map(sub => {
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
                            <span className="adm-badge adm-badge--monitoring-info">{statusLabel(sub)}</span>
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
                              className="adm-btn adm-btn--sm adm-btn--ghost"
                              onClick={() => toggleSelect(sub)}
                            >
                              {isSelected ? t('admin.monitoring.remove') : t('admin.monitoring.add')}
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

          {selected.length > 0 && (
            <div className="adm-login-field">
              <label>{t('admin.monitoring.recipientDetails')}</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {selected.map(client => (
                  <div key={client.id} className="adm-action-card" style={{ padding: '14px 16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{client.name}</span>
                        <span className="adm-client-email">{client.email}</span>
                      </div>
                      <button
                        type="button"
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                        onClick={() => removeSelected(client.id)}
                        aria-label={t('admin.monitoring.remove')}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </div>
                    <span className="adm-badge adm-badge--monitoring-info" style={{ alignSelf: 'flex-start' }}>
                      {statusLabel(client)}
                    </span>
                    {companyProfiles[client.id]?.company_name && (
                      <div className="adm-meta-block">
                        <label>{t('admin.monitoring.companyProfile')}</label>
                        <span>
                          {companyProfiles[client.id]!.company_name}
                          {companyProfiles[client.id]!.activity ? ` — ${companyProfiles[client.id]!.activity}` : ''}
                          {companyProfiles[client.id]!.country ? ` (${companyProfiles[client.id]!.country})` : ''}
                        </span>
                      </div>
                    )}
                    {!companyProfiles[client.id]?.company_name && (
                      <>
                        <span className="adm-badge adm-badge--pending-review" style={{ alignSelf: 'flex-start' }}>
                          <AlertTriangle size={11} aria-hidden="true" />
                          {t('admin.monitoring.noCompanyProfile')}
                        </span>
                        <p className="adm-muted" style={{ margin: 0 }}>{t('admin.monitoring.noCompanyProfileHint')}</p>
                      </>
                    )}
                    <div className="adm-meta-block">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                        <label style={{ margin: 0 }}>{t('admin.monitoring.trackedTopics')}</label>
                        {client.tracked_topics.length > 0 && (
                          <span className="clt-pref-panel__status-badge" style={{ fontSize: 11, padding: '2px 8px' }}>
                            {client.tracked_topics.length} / {17}
                          </span>
                        )}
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
                        <span>{t('admin.monitoring.noTrackedTopics')}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="adm-login-field">
            <label>{t('admin.monitoring.severity')}</label>
            <select className="adm-input" value={severity} onChange={e => setSeverity(e.target.value as MonitoringSeverity)}>
              <option value="high">{t('dashboard.monitoring.severity.high')}</option>
              <option value="monitor">{t('dashboard.monitoring.severity.monitor')}</option>
              <option value="info">{t('dashboard.monitoring.severity.info')}</option>
            </select>
          </div>

          <div className="adm-login-field">
            <label>{t('admin.monitoring.alertTitle')}</label>
            <input className="adm-login-input" value={title} onChange={e => setTitle(e.target.value)} />
          </div>

          <div className="adm-login-field">
            <label>{t('admin.monitoring.description')}</label>
            <textarea
              className="adm-login-input"
              rows={4}
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>

          {(severity === 'high' || severity === 'monitor') && (
            <>
              <div className="adm-login-field">
                <label>{t('admin.monitoring.impact')}</label>
                <textarea className="adm-login-input" rows={2} value={impact} onChange={e => setImpact(e.target.value)} />
              </div>
              <div className="adm-login-field">
                <label>{t('admin.monitoring.recommendedAction')}</label>
                <textarea
                  className="adm-login-input"
                  rows={2}
                  value={recommendedAction}
                  onChange={e => setRecommendedAction(e.target.value)}
                />
              </div>
            </>
          )}

          {publishError && <p className="adm-login-error">{publishError}</p>}
          {publishSuccess && <p className="adm-login-success">{publishSuccess}</p>}

          {/* Fix round: `.adm-login-form` is a column flex container with no
              max-width here (unlike the narrower forms — e.g.
              admin/settings.tsx's `.adm-settings-form` — that reuse this
              same button pattern), so the button was stretching to the
              flex item's default `align-self: stretch` across the whole
              wide panel. align-self: flex-start keeps it a normal-sized,
              left-aligned button instead. */}
          <button
            type="button"
            className="adm-btn adm-btn--primary"
            style={{ alignSelf: 'flex-start' }}
            disabled={!canPublish}
            onClick={() => void handlePublish()}
          >
            {publishing ? <Loader2 size={15} className="jw-btn-spinner" aria-hidden="true" /> : t('admin.monitoring.publish')}
          </button>
        </div>
      </section>

      <section className="adm-section" style={{ marginTop: 20 }}>
        <div className="adm-section-header">
          <h2>{t('admin.monitoring.historyTitle')}</h2>
        </div>
        {!historyLoading && history.length === 0 ? (
          <p className="adm-muted">{t('admin.monitoring.historyEmpty')}</p>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>{t('admin.clients.table.name')}</th>
                  <th>{t('admin.monitoring.severity')}</th>
                  <th>{t('admin.monitoring.alertTitle')}</th>
                  <th>{t('admin.clients.invoiceTable.date')}</th>
                </tr>
              </thead>
              <tbody>
                {history.map(row => (
                  <tr key={row.id}>
                    <td data-label={t('admin.clients.table.name')}>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{row.profiles?.name ?? '—'}</span>
                        <span className="adm-client-email">{row.profiles?.email ?? '—'}</span>
                      </div>
                    </td>
                    <td data-label={t('admin.monitoring.severity')}>
                      <span className={`adm-badge adm-badge--monitoring-${row.severity}`}>
                        {t(`dashboard.monitoring.severity.${row.severity}`)}
                      </span>
                    </td>
                    <td data-label={t('admin.monitoring.alertTitle')}>{row.title}</td>
                    <td data-label={t('admin.clients.invoiceTable.date')}>
                      {new Date(row.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detailClient && (
        <ClientDetailModal
          client={detailClient}
          companyProfile={companyProfiles[detailClient.id]}
          statusLabel={statusLabel(detailClient)}
          onClose={() => setDetailClient(null)}
        />
      )}
    </div>
  );
}
