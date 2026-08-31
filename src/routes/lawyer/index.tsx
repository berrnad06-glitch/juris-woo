import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useLawyer } from '../../lawyer/context/LawyerContext';
import { useLawyerAuth } from '../../shared/context/AuthContext';
import { StatCard } from '../../shared/components/StatCard';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { EmptyState } from '../../shared/components/EmptyState';
import '../../i18n';

export const Route = createFileRoute('/lawyer/')({
  component: LawyerOverview,
});

// Repurposed from an "unassigned queue to claim from" into the lawyer's own
// overview — no unassigned documents appear anywhere in this route
// (Locked Decision: a document only becomes visible to a lawyer once Admin
// explicitly assigns it — see AUDIT.md Fix 1).
function LawyerOverview() {
  const { t } = useTranslation();
  const { lawyer } = useLawyerAuth();
  const { myActiveDocs, myCompletedDocs } = useLawyer();

  const now = Date.now();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const completedThisWeek = myCompletedDocs.filter(d => {
    const at = d.reviewed_at ?? d.delivered_at;
    return at ? now - new Date(at).getTime() <= weekMs : false;
  });

  // Approved-but-undelivered documents sort first — same reminder intent
  // as my-cases.tsx's row highlight below, so this overview (likely the
  // first thing a lawyer sees after login) can't bury one in a long list.
  const sortedActive = [...myActiveDocs].sort((a, b) => {
    const aWaiting = a.status === 'approved' ? 0 : 1;
    const bWaiting = b.status === 'approved' ? 0 : 1;
    if (aWaiting !== bWaiting) return aWaiting - bWaiting;
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });

  return (
    <div className="adm-dashboard">
      <div className="adm-stats-grid">
        <StatCard label={t('lawyer.overview.activeCases')} value={myActiveDocs.length} icon="⏳" variant="review" />
        <StatCard label={t('lawyer.overview.completedThisWeek')} value={completedThisWeek.length} icon="✅" variant="delivered" />
        <StatCard label={t('lawyer.overview.totalCompleted')} value={myCompletedDocs.length} icon="📋" variant="pending" />
        <StatCard label={t('lawyer.overview.specialization')} value={lawyer?.specialization[0] ?? '—'} icon="⚖" variant="accent" />
      </div>

      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('lawyer.overview.myAssignedCases')}</h2>
        </div>

        {sortedActive.length === 0 ? (
          <EmptyState icon="✓" title={t('lawyer.overview.emptyTitle')} body={t('lawyer.overview.emptyBody')} />
        ) : (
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
                {sortedActive.map(doc => (
                  <tr key={doc.id} className={doc.status === 'approved' ? 'adm-row--attention' : undefined}>
                    <td>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{doc.client.name}</span>
                        <span className="adm-client-email">{doc.client.email}</span>
                      </div>
                    </td>
                    <td>{doc.document_type}</td>
                    <td>{doc.jurisdiction}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <StatusBadge status={doc.status} />
                        {doc.status === 'approved' && (
                          <span className="adm-tag adm-tag--warning">
                            ⏰ {t('lawyer.myCases.awaitingDelivery')}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{new Date(doc.created_at).toLocaleDateString()}</td>
                    <td>
                      <Link
                        to="/lawyer/queue/$id"
                        params={{ id: doc.id }}
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                      >
                        {t('lawyer.table.review')}
                      </Link>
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
