import { createFileRoute, Link } from '@tanstack/react-router';
import { useLawyer } from '../../lawyer/context/LawyerContext';
import { StatusBadge } from '../../admin/components/StatusBadge';
import { EmptyState } from '../../admin/components/EmptyState';

export const Route = createFileRoute('/lawyer/completed')({
  component: Completed,
});

function Completed() {
  const { myCompletedDocs } = useLawyer();

  return (
    <div className="adm-clients">
      <section className="adm-section">
        <div className="adm-section-header">
          <h2>Completed</h2>
        </div>

        {myCompletedDocs.length === 0 ? (
          <EmptyState icon="📋" title="No completed cases yet" />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Document type</th>
                  <th>Status</th>
                  <th>Reviewed</th>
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
                        View →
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
