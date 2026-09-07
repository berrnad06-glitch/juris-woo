import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLawyer } from '../../lawyer/context/LawyerContext';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { EmptyState } from '../../shared/components/EmptyState';
import { PaginationControls } from '../../shared/components/PaginationControls';
import { TableSkeleton } from '../../shared/components/TableSkeleton';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import { requestQueueRemoval } from '../../shared/lib/deletionRequests';
import '../../i18n';

export const Route = createFileRoute('/lawyer/my-cases')({
  component: MyCases,
});

const PAGE_SIZE = 20;

// Paginated in-memory over LawyerContext's `myActiveDocs` rather than a
// separate range()/count() query: RLS already scopes this to just the
// signed-in lawyer's own active cases (a small set by nature), and the
// list carries a custom "approved cases float to the top" sort that
// isn't expressible as a single PostgREST `order()` column — doing it
// server-side would mean re-sorting/re-paginating around a status value
// that isn't alphabetically first, so a genuine range() query would
// actually lose that ordering. completed.tsx (no custom sort) follows
// the same in-memory approach for consistency between the two sibling
// lawyer views.
function MyCases() {
  const { t } = useTranslation();
  const { myActiveDocs, documentsLoading, refetchDocuments } = useLawyer();
  const [page, setPage] = useState(1);
  const pageStart = (page - 1) * PAGE_SIZE;
  const pageDocs = myActiveDocs.slice(pageStart, pageStart + PAGE_SIZE);
  const [confirmRemovalId, setConfirmRemovalId] = useState<string | null>(null);
  const [requestingId, setRequestingId] = useState<string | null>(null);
  const [requestedIds, setRequestedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');

  // LawyerContext fetches once at provider-mount (session-level), so
  // without this, navigating away and back to this page would keep
  // showing whatever was fetched at login — unlike the admin/client list
  // pages, which each own a per-page query that reruns on every mount.
  // Refetching here on mount keeps this list's staleness behavior
  // consistent with the rest of the app's list views.
  useEffect(() => {
    void refetchDocuments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleConfirmRemoval() {
    if (!confirmRemovalId) return;
    setRequestingId(confirmRemovalId);
    setError('');
    const result = await requestQueueRemoval(confirmRemovalId);
    setRequestingId(null);
    if (!result.ok) {
      setError(result.message);
      setConfirmRemovalId(null);
      return;
    }
    setRequestedIds(prev => new Set(prev).add(confirmRemovalId));
    setConfirmRemovalId(null);
  }

  return (
    <div className="adm-clients">
      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('lawyer.myCases.title')}</h2>
        </div>

        {error && <div className="jw-auth-error" style={{ marginBottom: 12 }}>{error}</div>}

        {!documentsLoading && myActiveDocs.length === 0 ? (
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
                {documentsLoading && myActiveDocs.length === 0 && (
                  <TableSkeleton columns={['stacked', 'text', 'text', 'badge', 'text', 'button']} />
                )}
                {pageDocs.map(doc => {
                  const removalPending = requestedIds.has(doc.id) || !!doc.removal_from_queue_requested_at;
                  return (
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
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <Link
                            to="/lawyer/queue/$id"
                            params={{ id: doc.id }}
                            className="adm-btn adm-btn--sm adm-btn--ghost"
                          >
                            {t('lawyer.table.review')}
                          </Link>
                          {removalPending ? (
                            <span className="adm-muted" style={{ fontSize: 12 }}>
                              {t('lawyer.myCases.removalPending')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="adm-btn adm-btn--sm adm-btn--ghost"
                              onClick={() => setConfirmRemovalId(doc.id)}
                              disabled={requestingId === doc.id}
                            >
                              {t('lawyer.myCases.requestRemoval')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <PaginationControls page={page} pageSize={PAGE_SIZE} total={myActiveDocs.length} onPageChange={setPage} />
          </div>
        )}
      </section>

      {confirmRemovalId && (
        <ConfirmModal
          title={t('lawyer.myCases.requestRemovalConfirmTitle')}
          body={t('lawyer.myCases.requestRemovalConfirmBody')}
          confirmLabel={t('lawyer.myCases.requestRemoval')}
          onConfirm={() => void handleConfirmRemoval()}
          onCancel={() => setConfirmRemovalId(null)}
        />
      )}
    </div>
  );
}
