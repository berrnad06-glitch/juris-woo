import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useAdmin } from '../../../admin/context/AdminContext';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { ReviewTypeBadge } from '../../../shared/components/ReviewTypeBadge';
import { EmptyState } from '../../../shared/components/EmptyState';
import type { DocStatus } from '../../../shared/types/document';

export const Route = createFileRoute('/admin/queue/')({
  component: ReviewQueue,
});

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
  const { documents } = useAdmin();
  const [filter, setFilter] = useState<DocStatus | 'all'>('all');

  const filtered =
    filter === 'all' ? documents : documents.filter(d => d.status === filter);

  const sorted = [...filtered].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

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

      {sorted.length === 0 ? (
        <EmptyState icon="📭" title="No documents in this category" />
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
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
              {sorted.map(doc => (
                <tr key={doc.id}>
                  <td>
                    <div className="adm-client-cell">
                      <span className="adm-client-name">{doc.client.name}</span>
                      <span className="adm-client-email">{doc.client.email}</span>
                    </div>
                  </td>
                  <td>{doc.document_type}</td>
                  <td>{doc.language}</td>
                  <td>{doc.jurisdiction}</td>
                  <td>
                    <StatusBadge status={doc.status} />
                    <ReviewTypeBadge reviewType={doc.review_type} />
                  </td>
                  <td>{new Date(doc.created_at).toLocaleDateString()}</td>
                  <td>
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
        </div>
      )}
    </div>
  );
}
