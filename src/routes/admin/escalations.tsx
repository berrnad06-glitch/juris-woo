import { createFileRoute, Link } from '@tanstack/react-router';
import { useAdmin } from '../../admin/context/AdminContext';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { EmptyState } from '../../shared/components/EmptyState';

export const Route = createFileRoute('/admin/escalations')({
  component: Escalations,
});

function Escalations() {
  const { documents, lawyers } = useAdmin();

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
        <EmptyState icon="✅" title="No escalated documents" body="All cases are handled within the standard review flow." />
      ) : (
        <>
          <p className="adm-escalations__count">
            {escalated.length} case{escalated.length !== 1 ? 's' : ''} awaiting partner review
          </p>
          <div className="adm-table-wrap">
            <table className="adm-table adm-table--cards">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Document type</th>
                  <th>Jurisdiction</th>
                  <th>Assigned to</th>
                  <th>Note</th>
                  <th>Submitted</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {escalated.map(doc => (
                  <tr key={doc.id}>
                    <td data-label="Client">
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{doc.client.name}</span>
                        <span className="adm-client-email">{doc.client.email}</span>
                      </div>
                    </td>
                    <td data-label="Document type">{doc.document_type}</td>
                    <td data-label="Jurisdiction">{doc.jurisdiction}</td>
                    <td data-label="Assigned to">{lawyerName(doc.assigned_to)}</td>
                    <td data-label="Note">
                      <span className="adm-escalation-note" title={doc.review_notes}>
                        {doc.review_notes.length > 60
                          ? doc.review_notes.slice(0, 60) + '…'
                          : doc.review_notes || '—'}
                      </span>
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
          </div>
        </>
      )}
    </div>
  );
}
