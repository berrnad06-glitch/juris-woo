import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../shared/components/EmptyState';
import { TableSkeleton } from '../../../shared/components/TableSkeleton';
import { ConfirmModal } from '../../../shared/components/ConfirmModal';
import {
  fetchPendingRequests,
  approveDeletion,
  rejectDeletion,
  approveQueueRemoval,
  rejectQueueRemoval,
  type PendingRequest,
} from '../../../shared/lib/deletionRequests';

export const Route = createFileRoute('/admin/deletion-requests/')({
  component: AdminDeletionRequests,
});

// Every pending deletion (documents + incorporation cases) and every
// pending lawyer queue-removal request, in one place — approving a
// deletion request executes the real delete (reuses deletion-requests'
// admin_delete-adjacent logic), approving a queue-removal request just
// clears the document's assigned_lawyer_id. Admin's own independent
// direct-delete capability (wherever it lives per item type) is
// completely separate from this screen and this queue.
function AdminDeletionRequests() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<PendingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmApprove, setConfirmApprove] = useState<PendingRequest | null>(null);

  async function refetch() {
    setLoading(true);
    setRows(await fetchPendingRequests());
    setLoading(false);
  }

  useEffect(() => {
    void refetch();
  }, []);

  function keyOf(row: PendingRequest): string {
    return row.kind === 'queue_removal' ? `${row.kind}:${row.documentId}` : `${row.kind}:${row.itemId}`;
  }

  function labelFor(row: PendingRequest): string {
    if (row.kind === 'document_deletion') return t('admin.deletionRequests.kind.documentDeletion');
    if (row.kind === 'incorporation_deletion') return t('admin.deletionRequests.kind.incorporationDeletion');
    return t('admin.deletionRequests.kind.queueRemoval');
  }

  async function handleApprove(row: PendingRequest) {
    const key = keyOf(row);
    setBusyKey(key);
    setActionError('');
    const result =
      row.kind === 'queue_removal' ? await approveQueueRemoval(row.documentId) : await approveDeletion(row.itemType, row.itemId);
    setBusyKey(null);
    setConfirmApprove(null);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    setRows(prev => prev.filter(r => keyOf(r) !== key));
  }

  async function handleReject(row: PendingRequest) {
    const key = keyOf(row);
    setBusyKey(key);
    setActionError('');
    const result =
      row.kind === 'queue_removal' ? await rejectQueueRemoval(row.documentId) : await rejectDeletion(row.itemType, row.itemId);
    setBusyKey(null);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    setRows(prev => prev.filter(r => keyOf(r) !== key));
  }

  return (
    <div className="adm-queue">
      {actionError && <div className="jw-auth-error" style={{ marginBottom: 16 }}>{actionError}</div>}

      {!loading && rows.length === 0 ? (
        <EmptyState icon="🗑" title={t('admin.deletionRequests.emptyTitle')} body={t('admin.deletionRequests.emptyBody')} />
      ) : (
        <div className="adm-table-wrap adm-table-wrap--panel">
          <table className="adm-table adm-table--cards">
            <thead>
              <tr>
                <th>{t('admin.deletionRequests.table.type')}</th>
                <th>{t('admin.deletionRequests.table.requester')}</th>
                <th>{t('admin.deletionRequests.table.detail')}</th>
                <th>{t('admin.deletionRequests.table.requestedAt')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 && (
                <TableSkeleton columns={['badge', 'stacked', 'text', 'text', 'buttons']} />
              )}
              {rows.map(row => {
                const key = keyOf(row);
                const busy = busyKey === key;
                return (
                  <tr key={key}>
                    <td data-label={t('admin.deletionRequests.table.type')}>
                      <span className={`adm-badge ${row.kind === 'queue_removal' ? 'adm-badge--pending-review' : 'adm-badge--rejected'}`}>
                        {labelFor(row)}
                      </span>
                    </td>
                    <td data-label={t('admin.deletionRequests.table.requester')}>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{row.requesterName}</span>
                        <span className="adm-client-email">{row.requesterEmail}</span>
                      </div>
                    </td>
                    <td data-label={t('admin.deletionRequests.table.detail')}>{row.detail}</td>
                    <td className="adm-review-date" data-label={t('admin.deletionRequests.table.requestedAt')}>
                      {new Date(row.requestedAt).toLocaleDateString()}
                    </td>
                    <td className="adm-table__actions-cell">
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="adm-btn adm-btn--sm adm-btn--ghost"
                          onClick={() => void handleReject(row)}
                          disabled={busy}
                        >
                          {t('admin.deletionRequests.reject')}
                        </button>
                        <button
                          type="button"
                          className={`adm-btn adm-btn--sm ${row.kind === 'queue_removal' ? 'adm-btn--primary' : 'adm-btn--danger'}`}
                          onClick={() => (row.kind === 'queue_removal' ? void handleApprove(row) : setConfirmApprove(row))}
                          disabled={busy}
                        >
                          {t('admin.deletionRequests.approve')}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {confirmApprove && (
        <ConfirmModal
          title={t('admin.deletionRequests.approveConfirmTitle')}
          body={t('admin.deletionRequests.approveConfirmBody', { detail: confirmApprove.detail })}
          confirmLabel={t('admin.deletionRequests.approve')}
          danger
          onConfirm={() => void handleApprove(confirmApprove)}
          onCancel={() => setConfirmApprove(null)}
        />
      )}
    </div>
  );
}
