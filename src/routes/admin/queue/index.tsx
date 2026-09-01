import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useAdmin } from '../../../admin/context/AdminContext';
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
import type { DocStatus, JurisDocument } from '../../../shared/types/document';

export const Route = createFileRoute('/admin/queue/')({
  component: ReviewQueue,
});

const PAGE_SIZE = 20;

const REQUEST_COLUMNS_WITH_CLIENT =
  'id, client_id, assigned_lawyer_id, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes, review_type, generated_draft, review_notes, is_premium, status, created_at, updated_at, profiles!client_id(name, email, plan, docs_used_standard, docs_quota_standard, docs_used_premium, docs_quota_premium)';

const STATUS_FILTERS: { label: string; value: DocStatus | 'all' }[] = [
  { label: 'All', value: 'all' },
  { label: 'Pending review', value: 'pending_review' },
  { label: 'In review', value: 'in_review' },
  { label: 'Generated', value: 'generated' },
  { label: 'Review requested', value: 'review_requested' },
  { label: 'Escalated', value: 'escalated' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Delivered', value: 'delivered' },
];

function ReviewQueue() {
  // Full unbounded `documents` stays only for the filter badge counts
  // below (and is already fetched for other consumers — admin dashboard,
  // escalations, doc detail) — the table itself is now its own paginated,
  // filter-scoped query so no more than one page loads per request.
  const { documents } = useAdmin();
  const [filter, setFilter] = useState<DocStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<JurisDocument[]>([]);
  const [total, setTotal] = useState(0);
  const [rowsLoading, setRowsLoading] = useState(true);

  // Changing the status filter should land back on page 1 rather than
  // leaving the client stuck on, say, page 3 of a filter that only has
  // one page of results.
  useEffect(() => {
    setPage(1);
  }, [filter]);

  useEffect(() => {
    let cancelled = false;
    setRowsLoading(true);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    let query = supabase.from('document_requests').select(REQUEST_COLUMNS_WITH_CLIENT, { count: 'exact' });
    if (filter !== 'all') query = query.eq('status', filter);
    query
      .order('created_at', { ascending: false })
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
  }, [page, filter]);

  return (
    <div className="adm-queue">
      <div className="adm-filter-bar">
        {STATUS_FILTERS.map(f => (
          <button
            key={f.value}
            className={`adm-filter-btn${filter === f.value ? ' adm-filter-btn--active' : ''}`}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
            {f.value !== 'all' && (
              <span className="adm-filter-count">
                {documents.filter(d => d.status === f.value).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {!rowsLoading && rows.length === 0 ? (
        <EmptyState icon="📭" title="No documents in this category" />
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table adm-table--cards">
            <thead>
              <tr>
                <th>Client</th>
                <th>Type</th>
                <th>Language</th>
                <th>Jurisdiction</th>
                <th>Status</th>
                <th>Submitted</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rowsLoading && rows.length === 0 && (
                <TableSkeleton columns={['stacked', 'text', 'text', 'text', 'badge', 'text', 'button']} />
              )}
              {rows.map(doc => (
                <tr key={doc.id}>
                  <td data-label="Client">
                    <div className="adm-client-cell">
                      <span className="adm-client-name">{doc.client.name}</span>
                      <span className="adm-client-email">{doc.client.email}</span>
                    </div>
                  </td>
                  <td data-label="Type">{doc.document_type}</td>
                  <td data-label="Language">{doc.language}</td>
                  <td data-label="Jurisdiction">{doc.jurisdiction}</td>
                  <td data-label="Status">
                    <StatusBadge status={doc.status} />
                    <ReviewTypeBadge reviewType={doc.review_type} />
                  </td>
                  <td data-label="Submitted">{new Date(doc.created_at).toLocaleDateString()}</td>
                  <td className="adm-table__actions-cell">
                    <Link
                      to="/admin/queue/$id"
                      params={{ id: doc.id }}
                      className="adm-btn adm-btn--sm adm-btn--ghost"
                    >
                      Open →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginationControls page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
