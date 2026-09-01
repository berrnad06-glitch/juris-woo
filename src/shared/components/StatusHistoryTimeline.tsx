import { useTranslation } from 'react-i18next';
import type { StatusHistoryEntry } from '../types/document';
import { StatusBadge } from './StatusBadge';

interface Props {
  history: StatusHistoryEntry[];
}

// Read-only in both admin and lawyer views — this is an audit trail, not an
// editable field.
export function StatusHistoryTimeline({ history }: Props) {
  const { t } = useTranslation();
  if (history.length === 0) return null;
  return (
    <div className="adm-action-card">
      <h3>{t('admin.history.title')}</h3>
      <div className="adm-history-list">
        {history.map((entry, i) => (
          <div className="adm-history-row" key={i}>
            <StatusBadge status={entry.status} />
            <div className="adm-history-row__meta">
              <span>
                {entry.by} <span className="adm-muted">({entry.by_role})</span>
              </span>
              <span className="adm-muted">{new Date(entry.at).toLocaleString()}</span>
              {entry.note && <span className="adm-history-row__note">{entry.note}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
