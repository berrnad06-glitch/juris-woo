import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useLawyer } from '../../lawyer/context/LawyerContext';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { EmptyState } from '../../shared/components/EmptyState';
import '../../i18n';

export const Route = createFileRoute('/lawyer/my-cases')({
  component: MyCases,
});

function MyCases() {
  const { t } = useTranslation();
  const { myActiveDocs } = useLawyer();

  return (
    <div className="adm-clients">
      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('lawyer.myCases.title')}</h2>
        </div>

        {myActiveDocs.length === 0 ? (
          <EmptyState icon="📂" title={t('lawyer.myCases.emptyTitle')} body={t('lawyer.myCases.emptyBody')} />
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
                {myActiveDocs.map(doc => (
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
