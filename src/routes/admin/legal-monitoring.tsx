import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { callPublishMonitoringAlert, type MonitoringSeverity } from '../../shared/lib/monitoring';

export const Route = createFileRoute('/admin/legal-monitoring')({
  component: AdminLegalMonitoring,
});

interface ClientOption {
  id: string;
  name: string;
  email: string;
}

interface AlertHistoryRow {
  id: string;
  severity: MonitoringSeverity;
  title: string;
  description: string;
  created_at: string;
  profiles: { name: string; email: string } | null;
}

function AdminLegalMonitoring() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [searchResults, setSearchResults] = useState<ClientOption[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selected, setSelected] = useState<ClientOption[]>([]);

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

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!debouncedSearch.trim()) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    const term = debouncedSearch.trim().replace(/[%,]/g, '');
    supabase
      .from('profiles')
      .select('id, name, email')
      .or(`name.ilike.%${term}%,email.ilike.%${term}%`)
      .limit(10)
      .then(({ data }) => {
        if (cancelled) return;
        setSearchResults((data as ClientOption[] | null) ?? []);
        setSearchLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedSearch]);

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

  function toggleSelect(client: ClientOption) {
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

        <div className="adm-login-field">
          <label>{t('admin.monitoring.recipients')}</label>
          <input
            className="adm-input"
            type="search"
            placeholder={t('admin.clients.searchPlaceholder')}
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {searchLoading && <p className="adm-muted">{t('common.loading')}</p>}
          {searchResults.length > 0 && (
            <div className="adm-table-wrap" style={{ marginTop: 8 }}>
              <table className="adm-table">
                <tbody>
                  {searchResults.map(client => {
                    const isSelected = selected.some(c => c.id === client.id);
                    return (
                      <tr key={client.id}>
                        <td>
                          <div className="adm-client-cell">
                            <span className="adm-client-name">{client.name}</span>
                            <span className="adm-client-email">{client.email}</span>
                          </div>
                        </td>
                        <td className="adm-table__actions-cell">
                          <button
                            type="button"
                            className="adm-btn adm-btn--sm adm-btn--ghost"
                            onClick={() => toggleSelect(client)}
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

          {selected.length > 0 && (
            <div className="adm-chip-row" style={{ marginTop: 10 }}>
              {selected.map(client => (
                <span key={client.id} className="adm-chip">
                  {client.name}
                  <button type="button" onClick={() => removeSelected(client.id)} aria-label={t('admin.monitoring.remove')}>
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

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
        {publishSuccess && <p className="adm-muted">{publishSuccess}</p>}

        <button
          type="button"
          className="adm-btn adm-btn--primary"
          disabled={!canPublish}
          onClick={() => void handlePublish()}
        >
          {publishing ? <Loader2 size={15} className="jw-btn-spinner" aria-hidden="true" /> : t('admin.monitoring.publish')}
        </button>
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
    </div>
  );
}
