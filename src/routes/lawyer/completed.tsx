import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useLawyer } from '../../lawyer/context/LawyerContext';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { EmptyState } from '../../shared/components/EmptyState';
import '../../i18n';

export const Route = createFileRoute('/lawyer/completed')({
  component: Completed,
});

function Completed() {
  const { t } = useTranslation();
  const { myCompletedDocs } = useLawyer();

  return (
    <div className="adm-clients">
      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('lawyer.completed.title')}</h2>
        </div>

        {myCompletedDocs.length === 0 ? (
          <EmptyState icon="📋" title={t('lawyer.completed.emptyTitle')} />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>{t('lawyer.table.client')}</th>
                  <th>{t('lawyer.table.documentType')}</th>
                  <th>{t('lawyer.table.status')}</th>
                  <th>{t('lawyer.table.reviewed')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {myCompletedDocs.map(doc => (
                  <tr key={doc.id}>
                    <td>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{doc.client.name}</span>
                        <span className="adm-client-email">{doc.client.email}</span>
                      </div>
                    </td>
                    <td>{doc.document_type}</td>
                    <td><StatusBadge status={doc.status} /></td>
                    <td>{doc.reviewed_at ? new Date(doc.reviewed_at).toLocaleDateString() : '—'}</td>
                    <td>
                      <Link
                        to="/lawyer/queue/$id"
                        params={{ id: doc.id }}
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                      >
                        {t('lawyer.table.view')}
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
