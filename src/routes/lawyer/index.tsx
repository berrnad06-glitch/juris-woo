import { createFileRoute, Link } from '@tanstack/react-router';
import { useLawyer } from '../../lawyer/context/LawyerContext';
import { useLawyerAuth } from '../../lawyer/context/LawyerAuthContext';
import { StatCard } from '../../admin/components/StatCard';
import { StatusBadge } from '../../admin/components/StatusBadge';
import { EmptyState } from '../../admin/components/EmptyState';

export const Route = createFileRoute('/lawyer/')({
  component: UnassignedQueue,
});

function UnassignedQueue() {
  const { lawyer } = useLawyerAuth();
  const { myActiveDocs, myCompletedDocs, takeCase } = useLawyer();
  const pending = myActiveDocs.filter(d => d.status === 'pending_review');
  const mine = myActiveDocs.filter(d => d.status === 'in_review' || d.status === 'escalated');

  return (
    <div className="adm-dashboard">
      <div className="adm-stats-grid">
        <StatCard label="Unassigned" value={pending.length} icon="📥" variant="pending" />
        <StatCard label="My active cases" value={mine.length} icon="⏳" variant="review" />
        <StatCard label="Completed" value={myCompletedDocs.length} icon="✅" variant="delivered" />
        <StatCard label="Specialization" value={lawyer?.specialization[0] ?? '—'} icon="⚖" variant="accent" />
      </div>

      <section className="adm-section">
        <div className="adm-section-header">
          <h2>Unassigned queue</h2>
        </div>

        {pending.length === 0 ? (
          <EmptyState icon="✓" title="Queue is clear" body="No documents waiting for review." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Document type</th>
                  <th>Jurisdiction</th>
                  <th>Plan</th>
                  <th>Submitted</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {pending.map(doc => (
                  <tr key={doc.id}>
                    <td>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{doc.client.name}</span>
                        <span className="adm-client-email">{doc.client.email}</span>
                      </div>
                    </td>
                    <td>{doc.document_type}</td>
                    <td>{doc.jurisdiction}</td>
                    <td><span className="adm-badge-plan">{doc.client.plan}</span></td>
                    <td>{new Date(doc.created_at).toLocaleDateString()}</td>
                    <td>
                      <div className="lwr-row-actions">
                        <button
                          className="adm-btn adm-btn--primary adm-btn--sm"
                          onClick={() => takeCase(doc.id)}
                        >
                          Take case
                        </button>
                        <Link
                          to="/lawyer/queue/$id"
                          params={{ id: doc.id }}
                          className="adm-link"
                        >
                          Preview →
                        </Link>
                      </div>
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
