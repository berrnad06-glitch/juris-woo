import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useAdmin } from '../../../admin/context/AdminContext';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { ClientInfoPanel } from '../../../shared/components/ClientInfoPanel';
import { StatusHistoryTimeline } from '../../../shared/components/StatusHistoryTimeline';

export const Route = createFileRoute('/admin/queue/$id')({
  component: DocumentReview,
});

// Admin's document view is read-only oversight + assignment only.
// Approve/reject/escalate/deliver and draft editing are the lawyer's job —
// see src/routes/lawyer/queue/$id.tsx (AUDIT.md Fix 3).
function DocumentReview() {
  const { id } = Route.useParams();
  const { documents, lawyers, assignDoc } = useAdmin();

  const doc = documents.find(d => d.id === id);
  const [selectedLawyer, setSelectedLawyer] = useState(doc?.assigned_to ?? '');

  if (!doc) {
    return (
      <div className="adm-not-found">
        <p>Document not found.</p>
        <Link to="/admin/queue" className="adm-link">← Back to queue</Link>
      </div>
    );
  }

  const assignedLawyer = lawyers.find(l => l.id === doc.assigned_to);
  const canAssign = doc.status === 'pending_review' || doc.status === 'escalated' || doc.status === 'in_review';
  const docId = doc.id;

  function handleAssign() {
    if (!selectedLawyer) return;
    assignDoc(docId, selectedLawyer);
  }

  return (
    <div className="adm-doc-review">
      <div className="adm-doc-review__nav">
        <Link to="/admin/queue" className="adm-link">← Queue</Link>
      </div>

      <div className="adm-doc-review__layout">
        {/* LEFT — document info (read-only) */}
        <div className="adm-doc-review__main">
          <div className="adm-doc-review__header">
            <div>
              <h2>{doc.document_type}</h2>
              <p className="adm-muted">{doc.jurisdiction} · {doc.language}</p>
            </div>
            <StatusBadge status={doc.status} />
          </div>

          <div className="adm-doc-review__meta-grid">
            <ClientInfoPanel client={doc.client} showBilling />
            <div className="adm-meta-block">
              <label>Parties</label>
              <strong>{doc.parties.party_a}</strong>
              {doc.parties.party_b && (
                <span className="adm-muted">↔ {doc.parties.party_b} ({doc.parties.party_b_country})</span>
              )}
            </div>
            <div className="adm-meta-block">
              <label>Terms</label>
              <span>Effective: {doc.terms.effective_date}</span>
              {doc.terms.duration && <span>Duration: {doc.terms.duration}</span>}
              {doc.terms.amount && <span>Amount: {doc.terms.amount}</span>}
              {doc.terms.payment_terms && <span>Payment: {doc.terms.payment_terms}</span>}
            </div>
            <div className="adm-meta-block">
              <label>Clauses requested</label>
              <div className="adm-tag-list">
                {doc.clauses.map(c => (
                  <span key={c} className="adm-tag">{c}</span>
                ))}
              </div>
            </div>
          </div>

          {doc.business_context && (
            <div className="adm-doc-review__context">
              <label>Business context</label>
              <p>{doc.business_context}</p>
            </div>
          )}

          {doc.notes && (
            <div className="adm-doc-review__notes-block">
              <label>Client notes</label>
              <p>{doc.notes}</p>
            </div>
          )}

          <div className="adm-doc-review__draft-section">
            <label>AI-generated draft (read-only — lawyer edits this)</label>
            {doc.generated_draft ? (
              <pre className="adm-draft">{doc.generated_draft}</pre>
            ) : (
              <p className="adm-muted">No draft generated.</p>
            )}
          </div>

          {doc.review_notes && (
            <div className="adm-doc-review__notes-block">
              <label>Reviewer notes</label>
              <p>{doc.review_notes}</p>
            </div>
          )}
        </div>

        {/* RIGHT — assignment + status history (no approve/reject/escalate/deliver here) */}
        <aside className="adm-doc-review__sidebar">
          <div className="adm-action-card">
            <h3>Assignment</h3>
            {assignedLawyer ? (
              <div className="adm-lawyer-pill">
                <span className="adm-lawyer-avatar-sm">{assignedLawyer.avatar_initials}</span>
                <div>
                  <strong>{assignedLawyer.name}</strong>
                  <span className="adm-muted">{assignedLawyer.specialization[0]}</span>
                </div>
              </div>
            ) : (
              <p className="adm-muted">Unassigned</p>
            )}

            {canAssign && (
              <div className="adm-assign-row">
                <select
                  className="adm-select"
                  value={selectedLawyer}
                  onChange={e => setSelectedLawyer(e.target.value)}
                >
                  <option value="">Select lawyer…</option>
                  {lawyers.filter(l => l.status === 'active').map(l => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.active_cases} active)
                    </option>
                  ))}
                </select>
                <button
                  className="adm-btn adm-btn--primary adm-btn--sm"
                  disabled={!selectedLawyer || selectedLawyer === doc.assigned_to}
                  onClick={handleAssign}
                >
                  {doc.status === 'escalated' ? 'Reassign' : assignedLawyer ? 'Reassign' : 'Assign'}
                </button>
              </div>
            )}
          </div>

          <StatusHistoryTimeline history={doc.status_history} />

          <div className="adm-action-card adm-action-card--meta">
            <div className="adm-meta-row">
              <span>Submitted</span>
              <strong>{new Date(doc.created_at).toLocaleDateString()}</strong>
            </div>
            {doc.reviewed_at && (
              <div className="adm-meta-row">
                <span>Reviewed</span>
                <strong>{new Date(doc.reviewed_at).toLocaleDateString()}</strong>
              </div>
            )}
            {doc.delivered_at && (
              <div className="adm-meta-row">
                <span>Delivered</span>
                <strong>{new Date(doc.delivered_at).toLocaleDateString()}</strong>
              </div>
            )}
            <div className="adm-meta-row">
              <span>Quota used</span>
              <strong>
                {doc.client.docs_used_standard}/{doc.client.docs_quota_standard} std ·{' '}
                {doc.client.docs_used_premium}/{doc.client.docs_quota_premium} prem
              </strong>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
