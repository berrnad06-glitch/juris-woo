import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../../../admin/context/AdminContext';
import { useAdminAuth } from '../../../shared/context/AuthContext';
import { markSectionViewed } from '../../../shared/lib/adminNotifications';
import { supabase } from '../../../lib/supabaseClient';
import {
  jurisDocumentFromRequestRowWithClient,
  type DocumentRequestRowWithClient,
} from '../../../shared/lib/dbRows';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { ReviewTypeBadge } from '../../../shared/components/ReviewTypeBadge';
import { EmptyState } from '../../../shared/components/EmptyState';
import { PaginationControls } from '../../../shared/components/PaginationControls';
import { TableSkeleton } from '../../../shared/components/TableSkeleton';
import { DeleteItemModal } from '../../../shared/components/DeleteItemModal';
import { fetchItemDeletionSummary, type ItemDeletionSummary } from '../../../shared/lib/adminItemDelete';
import { adminDeleteItem } from '../../../shared/lib/deletionRequests';
import type { DocStatus, JurisDocument } from '../../../shared/types/document';

export const Route = createFileRoute('/admin/queue/')({
  component: ReviewQueue,
});

const PAGE_SIZE = 20;

const REQUEST_COLUMNS_WITH_CLIENT =
  'id, client_id, assigned_lawyer_id, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes, review_type, generated_draft, review_notes, is_premium, status, created_at, updated_at, profiles!client_id(name, email, plan, docs_used_standard, docs_quota_standard, docs_used_premium, docs_quota_premium)';

const STATUS_FILTERS: { labelKey: string; value: DocStatus | 'all' }[] = [
  { labelKey: 'admin.queue.allFilter', value: 'all' },
  { labelKey: 'dashboard.status.pending_review', value: 'pending_review' },
  { labelKey: 'dashboard.status.in_review', value: 'in_review' },
  { labelKey: 'dashboard.status.generated', value: 'generated' },
  { labelKey: 'dashboard.status.review_requested', value: 'review_requested' },
  { labelKey: 'dashboard.status.escalated', value: 'escalated' },
  { labelKey: 'dashboard.status.approved', value: 'approved' },
  { labelKey: 'dashboard.status.rejected', value: 'rejected' },
  { labelKey: 'dashboard.status.delivered', value: 'delivered' },
];

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function ReviewQueue() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Full unbounded `documents` stays only for the filter badge counts
  // below (and is already fetched for other consumers — admin dashboard,
  // escalations, doc detail) — the table itself is now its own paginated,
  // filter-scoped query so no more than one page loads per request.
  const { documents, documentsLoading, refetchDocuments } = useAdmin();
  const { adminId } = useAdminAuth();
  // Notification bell: entering this section resets its unread count.
  useEffect(() => {
    if (adminId) void markSectionViewed(adminId, 'review_queue');
  }, [adminId]);
  const [filter, setFilter] = useState<DocStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<JurisDocument[]>([]);
  const [total, setTotal] = useState(0);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<JurisDocument | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<ItemDeletionSummary | null>(null);
  const [deleteSummaryLoading, setDeleteSummaryLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Every discovery-control change returns to the start of its result set.
  useEffect(() => {
    setPage(1);
  }, [filter, debouncedSearch, sort]);

  const searchedDocuments = useMemo(() => {
    const term = debouncedSearch.trim().toLocaleLowerCase();
    if (!term) return null;

    return documents
      .filter(doc => {
        if (filter !== 'all' && doc.status !== filter) return false;
        return [doc.client.name, doc.client.email, doc.document_type, doc.jurisdiction, doc.language].some(value =>
          value.toLocaleLowerCase().includes(term),
        );
      })
      .sort((a, b) => {
        const delta = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        return sort === 'newest' ? delta : -delta;
      });
  }, [debouncedSearch, documents, filter, sort]);

  useEffect(() => {
    let cancelled = false;
    setRowsLoading(true);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    // The admin context already holds the complete queue for navigation
    // badges. Reuse it for cross-field search so client names/emails can be
    // searched without a new database view or RPC.
    if (searchedDocuments) {
      setRows(searchedDocuments.slice(from, to + 1));
      setTotal(searchedDocuments.length);
      setRowsLoading(documentsLoading);
      return () => {
        cancelled = true;
      };
    }

    let query = supabase.from('document_requests').select(REQUEST_COLUMNS_WITH_CLIENT, { count: 'exact' });
    if (filter !== 'all') query = query.eq('status', filter);
    query
      .order('created_at', { ascending: sort === 'oldest' })
      .range(from, to)
      .then(({ data, error, count }) => {
        if (cancelled) return;
        setRows(
          !error && data
            ? (data as unknown as DocumentRequestRowWithClient[]).map(row => jurisDocumentFromRequestRowWithClient(row))
            : [],
        );
        setTotal(count ?? 0);
        setRowsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, filter, sort, searchedDocuments, documentsLoading]);

  function openDocument(id: string) {
    void navigate({ to: '/admin/queue/$id', params: { id } });
  }

  function openDeleteTarget(doc: JurisDocument) {
    setDeleteTarget(doc);
    setDeleteSummary(null);
    setDeleteError('');
    setDeleteSummaryLoading(true);
    void fetchItemDeletionSummary('document', doc.id, { status: doc.status }).then(summary => {
      setDeleteSummaryLoading(false);
      setDeleteSummary(summary);
    });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    const result = await adminDeleteItem('document', deleteTarget.id);
    setDeleting(false);
    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }
    setDeleteTarget(null);
    setDeleteSummary(null);
    setRows(prev => prev.filter(r => r.id !== deleteTarget.id));
    setTotal(t => Math.max(0, t - 1));
    void refetchDocuments();
  }

  return (
    <div className="adm-queue">
      <div className="adm-queue-toolbar">
        <div className="adm-queue-search">
          <Search size={16} aria-hidden="true" />
          <input
            className="adm-input"
            type="search"
            value={search}
            placeholder={t('admin.queue.searchPlaceholder')}
            aria-label={t('admin.queue.searchLabel')}
            onChange={event => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              className="adm-queue-search__clear"
              aria-label={t('admin.queue.clearSearch')}
              onClick={() => setSearch('')}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        <label className="adm-queue-sort">
          <span>{t('admin.queue.sortLabel')}</span>
          <select
            className="adm-select"
            value={sort}
            onChange={event => setSort(event.target.value as 'newest' | 'oldest')}
          >
            <option value="newest">{t('admin.queue.sortNewest')}</option>
            <option value="oldest">{t('admin.queue.sortOldest')}</option>
          </select>
        </label>
      </div>

      <div className="adm-filter-bar" role="group" aria-label={t('admin.queue.statusFilterLabel')}>
        {STATUS_FILTERS.map(f => (
          <button
            type="button"
            key={f.value}
            className={`adm-filter-btn${filter === f.value ? ' adm-filter-btn--active' : ''}`}
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
          >
            {t(f.labelKey)}
            <span className="adm-filter-count">
              {f.value === 'all' ? documents.length : documents.filter(d => d.status === f.value).length}
            </span>
          </button>
        ))}
      </div>

      {!rowsLoading && rows.length === 0 ? (
        <EmptyState
          icon="📭"
          title={debouncedSearch ? t('admin.queue.emptySearchTitle') : t('admin.queue.emptyTitle')}
          body={debouncedSearch ? t('admin.queue.emptySearchBody') : undefined}
        />
      ) : (
        <div className="adm-table-wrap adm-table-wrap--panel adm-review-table-wrap">
          <table className="adm-table adm-table--cards adm-review-table">
            <thead>
              <tr>
                <th>{t('lawyer.table.client')}</th>
                <th>{t('dashboard.documents.type')}</th>
                <th>{t('dashboard.documents.language')}</th>
                <th>{t('lawyer.table.jurisdiction')}</th>
                <th>{t('lawyer.table.status')}</th>
                <th>{t('admin.queue.reviewLevel')}</th>
                <th>{t('lawyer.table.submitted')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rowsLoading && rows.length === 0 && (
                <TableSkeleton columns={['stacked', 'text', 'text', 'text', 'badge', 'badge', 'text', 'button']} />
              )}
              {rows.map(doc => (
                <tr
                  key={doc.id}
                  className={`adm-review-row adm-review-row--${doc.status.replace('_', '-')}`}
                  tabIndex={0}
                  aria-label={t('admin.queue.openDocumentLabel', {
                    document: doc.document_type,
                    client: doc.client.name,
                  })}
                  onClick={() => openDocument(doc.id)}
                  onKeyDown={event => {
                    if (event.key === 'Enter') openDocument(doc.id);
                  }}
                >
                  <td data-label={t('lawyer.table.client')}>
                    <div className="adm-review-client">
                      <span className="adm-review-client__avatar" aria-hidden="true">
                        {initials(doc.client.name)}
                      </span>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{doc.client.name}</span>
                        <span className="adm-client-email">{doc.client.email}</span>
                      </div>
                    </div>
                  </td>
                  <td className="adm-review-document" data-label={t('dashboard.documents.type')}>{doc.document_type}</td>
                  <td data-label={t('dashboard.documents.language')}>
                    <span className="adm-data-chip">{doc.language}</span>
                  </td>
                  <td data-label={t('lawyer.table.jurisdiction')}>
                    <span className="adm-data-chip adm-data-chip--neutral">{doc.jurisdiction}</span>
                  </td>
                  <td data-label={t('lawyer.table.status')}>
                    <StatusBadge status={doc.status} />
                  </td>
                  <td className="adm-review-level-cell" data-label={t('admin.queue.reviewLevel')}>
                    {doc.review_type === 'included' ? (
                      <span className="adm-muted">{t('admin.queue.includedReview')}</span>
                    ) : (
                      <ReviewTypeBadge reviewType={doc.review_type} />
                    )}
                  </td>
                  <td className="adm-review-date" data-label={t('lawyer.table.submitted')}>
                    {new Date(doc.created_at).toLocaleDateString()}
                  </td>
                  <td className="adm-table__actions-cell">
                    <div className="adm-row-actions">
                      <Link
                        to="/admin/queue/$id"
                        params={{ id: doc.id }}
                        className="adm-btn adm-btn--sm adm-btn--soft adm-review-open"
                        onClick={event => event.stopPropagation()}
                      >
                        {t('admin.queue.open')}
                      </Link>
                      <button
                        type="button"
                        className="adm-btn adm-btn--sm adm-btn--danger-ghost"
                        onClick={event => {
                          event.stopPropagation();
                          openDeleteTarget(doc);
                        }}
                      >
                        {t('admin.deleteItem.deleteAction')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginationControls page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
        </div>
      )}

      {deleteTarget && (
        <DeleteItemModal
          itemType="document"
          itemKey={deleteTarget.id}
          itemLabel={`${deleteTarget.document_type} — ${deleteTarget.client.name}`}
          summary={deleteSummary}
          summaryLoading={deleteSummaryLoading}
          deleting={deleting}
          deleteError={deleteError}
          onConfirm={() => void confirmDelete()}
          onCancel={() => {
            setDeleteTarget(null);
            setDeleteSummary(null);
          }}
        />
      )}
    </div>
  );
}
