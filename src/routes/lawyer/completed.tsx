import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLawyer } from '../../lawyer/context/LawyerContext';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { EmptyState } from '../../shared/components/EmptyState';
import { PaginationControls } from '../../shared/components/PaginationControls';
import { TableSkeleton } from '../../shared/components/TableSkeleton';
import '../../i18n';

export const Route = createFileRoute('/lawyer/completed')({
  component: Completed,
});

const PAGE_SIZE = 20;

// In-memory pagination over LawyerContext's `myCompletedDocs` — see the
// comment on my-cases.tsx (its sibling list) for why: RLS already scopes
// this to just the signed-in lawyer's own completed documents.
function Completed() {
  const { t } = useTranslation();
  const { myCompletedDocs, documentsLoading, refetchDocuments } = useLawyer();
  const [page, setPage] = useState(1);
  const pageStart = (page - 1) * PAGE_SIZE;
  const pageDocs = myCompletedDocs.slice(pageStart, pageStart + PAGE_SIZE);

  // See my-cases.tsx (its sibling list) for why this refetches on mount:
  // LawyerContext only fetches once at provider-mount, so without this,
  // revisiting this page would keep showing stale, login-time data.
  useEffect(() => {
    void refetchDocuments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="adm-clients">
      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('lawyer.completed.title')}</h2>
        </div>

        {!documentsLoading && myCompletedDocs.length === 0 ? (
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
                {documentsLoading && myCompletedDocs.length === 0 && (
                  <TableSkeleton columns={['stacked', 'text', 'badge', 'text', 'button']} />
                )}
                {pageDocs.map(doc => (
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
            <PaginationControls page={page} pageSize={PAGE_SIZE} total={myCompletedDocs.length} onPageChange={setPage} />
          </div>
        )}
      </section>
    </div>
  );
}
