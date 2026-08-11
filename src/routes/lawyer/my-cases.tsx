import { createFileRoute, Link } from '@tanstack/react-router';
import { useLawyer } from '../../lawyer/context/LawyerContext';
import { StatusBadge } from '../../admin/components/StatusBadge';
import { EmptyState } from '../../admin/components/EmptyState';

export const Route = createFileRoute('/lawyer/my-cases')({
  component: MyCases,
});

function MyCases() {
  const { myActiveDocs } = useLawyer();
  const mine = myActiveDocs.filter(d => d.status === 'in_review' || d.status === 'escalated');

  return (
    <div className="adm-clients">
      <section className="adm-section">
        <div className="adm-section-header">
          <h2>My cases</h2>
        </div>

        {mine.length === 0 ? (
          <EmptyState icon="📂" title="No active cases" body="Pick one up from the Unassigned queue." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Document type</th>
                  <th>Jurisdiction</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {mine.map(doc => (
                  <tr key={doc.id}>
                    <td>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{doc.client.name}</span>
                        <span className="adm-client-email">{doc.client.email}</span>
                      </div>
                    </td>
                    <td>{doc.document_type}</td>
                    <td>{doc.jurisdiction}</td>
                    <td><StatusBadge status={doc.status} /></td>
                    <td>{new Date(doc.created_at).toLocaleDateString()}</td>
                    <td>
                      <Link
                        to="/lawyer/queue/$id"
                        params={{ id: doc.id }}
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                      >
                        Review →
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
