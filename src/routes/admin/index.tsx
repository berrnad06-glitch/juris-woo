import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../../admin/context/AdminContext';
import { StatCard } from '../../shared/components/StatCard';
import { StatusBadge } from '../../shared/components/StatusBadge';

export const Route = createFileRoute('/admin/')({
  component: Dashboard,
});

function Dashboard() {
  const { t } = useTranslation();
  const { documents, lawyers } = useAdmin();

  const pending = documents.filter(d => d.status === 'pending_review').length;
  const inReview = documents.filter(d => d.status === 'in_review').length;
  const escalated = documents.filter(d => d.status === 'escalated').length;
  const delivered = documents.filter(d => d.status === 'delivered').length;

  const recent = [...documents]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);

  return (
    <div className="adm-dashboard">
      <div className="adm-stats-grid">
        <StatCard label={t('dashboard.status.pending_review')} value={pending} icon="⏳" variant="pending" />
        <StatCard label={t('dashboard.status.in_review')} value={inReview} icon="🔍" variant="review" />
        <StatCard label={t('dashboard.status.escalated')} value={escalated} icon="⚠" variant="escalated" />
        <StatCard label={t('dashboard.status.delivered')} value={delivered} icon="✅" variant="delivered" />
      </div>

      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('admin.dashboard.recentRequests')}</h2>
          <Link to="/admin/queue" className="adm-link">{t('admin.dashboard.viewAll')}</Link>
        </div>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>{t('lawyer.table.client')}</th>
                <th>{t('lawyer.table.documentType')}</th>
                <th>{t('lawyer.table.jurisdiction')}</th>
                <th>{t('lawyer.table.status')}</th>
                <th>{t('lawyer.table.submitted')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {recent.map(doc => (
                <tr key={doc.id}>
                  <td>
                    <div className="adm-client-cell">
                      <span className="adm-client-name">{doc.client.name}</span>
                      <span className="adm-client-email">{doc.client.email}</span>
                    </div>
                  </td>
                  <td>{doc.document_type}</td>
                  <td>{doc.jurisdiction}</td>
                  <td><StatusBadge status={doc.status} /></td>
                  <td>{new Date(doc.created_at).toLocaleDateString()}</td>
                  <td>
                    <Link to="/admin/queue/$id" params={{ id: doc.id }} className="adm-link">
                      {t('lawyer.table.review')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('admin.dashboard.legalTeam')}</h2>
          <Link to="/admin/lawyers" className="adm-link">{t('admin.dashboard.manageLawyers')}</Link>
        </div>
        <div className="adm-lawyers-grid">
          {lawyers.filter(l => l.status === 'active').map(l => (
            <div key={l.id} className="adm-lawyer-card">
              <div className="adm-lawyer-avatar">{l.avatar_initials}</div>
              <div className="adm-lawyer-info">
                <strong>{l.name}</strong>
                <span>{l.specialization.join(', ')}</span>
                <span className="adm-muted">{l.active_cases} {t('admin.dashboard.activeSuffix')}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
