import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../../admin/context/AdminContext';
import { useAdminAuth } from '../../shared/context/AuthContext';
import { markSectionViewed } from '../../shared/lib/adminNotifications';
import { EmptyState } from '../../shared/components/EmptyState';

export const Route = createFileRoute('/admin/escalations')({
  component: Escalations,
});

function Escalations() {
  const { t } = useTranslation();
  const { documents, lawyers } = useAdmin();
  const { adminId } = useAdminAuth();
  // Notification bell: entering this section resets its unread count.
  useEffect(() => {
    if (adminId) void markSectionViewed(adminId, 'escalations');
  }, [adminId]);

  const escalated = documents
    .filter(d => d.status === 'escalated')
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  function lawyerName(id: string | null) {
    if (!id) return '—';
    return lawyers.find(l => l.id === id)?.name ?? id;
  }

  return (
    <div className="adm-escalations">
      {escalated.length === 0 ? (
        <EmptyState icon="✅" title={t('admin.escalationsPage.emptyTitle')} body={t('admin.escalationsPage.emptyBody')} />
      ) : (
        <>
          <p className="adm-escalations__count">
            {escalated.length} {t('admin.escalationsPage.countSuffix', { count: escalated.length })}
          </p>
          <div className="adm-table-wrap">
            <table className="adm-table adm-table--cards">
              <thead>
                <tr>
                  <th>{t('lawyer.table.client')}</th>
                  <th>{t('dashboard.documents.type')}</th>
                  <th>{t('lawyer.table.jurisdiction')}</th>
                  <th>{t('admin.escalationsPage.table.assignedTo')}</th>
                  <th>{t('admin.escalationsPage.table.note')}</th>
                  <th>{t('lawyer.table.submitted')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {escalated.map(doc => (
                  <tr key={doc.id}>
                    <td data-label={t('lawyer.table.client')}>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{doc.client.name}</span>
                        <span className="adm-client-email">{doc.client.email}</span>
                      </div>
                    </td>
                    <td data-label={t('dashboard.documents.type')}>{doc.document_type}</td>
                    <td data-label={t('lawyer.table.jurisdiction')}>{doc.jurisdiction}</td>
                    <td data-label={t('admin.escalationsPage.table.assignedTo')}>{lawyerName(doc.assigned_to)}</td>
                    <td data-label={t('admin.escalationsPage.table.note')}>
                      <span className="adm-escalation-note" title={doc.review_notes}>
                        {doc.review_notes.length > 60
                          ? doc.review_notes.slice(0, 60) + '…'
                          : doc.review_notes || '—'}
                      </span>
                    </td>
                    <td data-label={t('lawyer.table.submitted')}>{new Date(doc.created_at).toLocaleDateString()}</td>
                    <td className="adm-table__actions-cell">
                      <Link
                        to="/admin/queue/$id"
                        params={{ id: doc.id }}
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                      >
                        {t('admin.queue.open')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
