import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useAdmin } from '../../../admin/context/AdminContext';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { ReviewTypeBadge } from '../../../shared/components/ReviewTypeBadge';
import { ClientInfoPanel } from '../../../shared/components/ClientInfoPanel';
import { StatusHistoryTimeline } from '../../../shared/components/StatusHistoryTimeline';
import { ConfirmModal } from '../../../shared/components/ConfirmModal';

export const Route = createFileRoute('/admin/queue/$id')({
  component: DocumentReview,
});

// Admin's document view is primarily oversight + assignment, but Admin can
// also step in on approve/reject/escalate as an override, and is the one
// who closes a case out (deliver) once a lawyer has finished reviewing it —
// draft editing stays the lawyer's job (src/routes/lawyer/queue/$id.tsx).
function DocumentReview() {
  const { id } = Route.useParams();
  const { documents, lawyers, assignDoc, approveDoc, rejectDoc, escalateDoc, deliverDoc } = useAdmin();

  const doc = documents.find(d => d.id === id);
  const [selectedLawyer, setSelectedLawyer] = useState(doc?.assigned_to ?? '');
  const [rejectReason, setRejectReason] = useState('');
  const [escalateNote, setEscalateNote] = useState('');
  const [modal, setModal] = useState<'approve' | 'reject' | 'escalate' | 'close' | null>(null);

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
  const canApprove = doc.status === 'in_review' || doc.status === 'escalated';
  const canReject = doc.status === 'in_review' || doc.status === 'escalated';
  const canEscalate = doc.status === 'in_review';
  // 'generated' means review_type: 'none' — the doc skipped the lawyer queue
  // entirely; Admin closes it out directly, same action as approved/rejected.
  const canClose = doc.status === 'approved' || doc.status === 'rejected' || doc.status === 'generated';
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
            <div>
              <StatusBadge status={doc.status} />
              <ReviewTypeBadge reviewType={doc.review_type} />
            </div>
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

          {(canApprove || canReject || canEscalate || canClose) && (
            <div className="adm-action-card adm-action-card--actions">
              <h3>Status override</h3>
              <p className="adm-muted">Normally handled by the assigned lawyer — use only when stepping in.</p>
              <div className="adm-actions-list">
                {canApprove && (
                  <button className="adm-btn adm-btn--primary" onClick={() => setModal('approve')}>
                    Approve
                  </button>
                )}
                {canEscalate && (
                  <button className="adm-btn adm-btn--warning" onClick={() => setModal('escalate')}>
                    Escalate
                  </button>
                )}
                {canReject && (
                  <button className="adm-btn adm-btn--danger" onClick={() => setModal('reject')}>
                    Reject
                  </button>
                )}
                {canClose && (
                  <button className="adm-btn adm-btn--primary" onClick={() => setModal('close')}>
                    Close case
                  </button>
                )}
              </div>
            </div>
          )}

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

      {modal === 'approve' && (
        <ConfirmModal
          title="Approve this document?"
          body="The client will see this document as approved."
          confirmLabel="Approve"
          cancelLabel="Cancel"
          onConfirm={() => { approveDoc(docId); setModal(null); }}
          onCancel={() => setModal(null)}
        />
      )}

      {modal === 'close' && (
        <ConfirmModal
          title="Close this case?"
          body="Marks the document as delivered to the client. This cannot be undone."
          confirmLabel="Close case"
          cancelLabel="Cancel"
          onConfirm={() => { deliverDoc(docId); setModal(null); }}
          onCancel={() => setModal(null)}
        />
      )}

      {modal === 'reject' && (
        <div className="adm-modal-overlay" onClick={() => setModal(null)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">Reject this document?</h3>
            <p className="adm-modal__body">Explain why so the client knows what to fix.</p>
            <textarea
              className="adm-textarea"
              rows={3}
              placeholder="Reason for rejection…"
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
            />
            <div className="adm-modal__actions">
              <button className="adm-btn adm-btn--ghost" onClick={() => setModal(null)}>Cancel</button>
              <button
                className="adm-btn adm-btn--danger"
                disabled={!rejectReason.trim()}
                onClick={() => { rejectDoc(docId, rejectReason); setModal(null); }}
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === 'escalate' && (
        <div className="adm-modal-overlay" onClick={() => setModal(null)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">Escalate this document?</h3>
            <p className="adm-modal__body">Note what needs partner-level review.</p>
            <textarea
              className="adm-textarea"
              rows={3}
              placeholder="Escalation note…"
              value={escalateNote}
              onChange={e => setEscalateNote(e.target.value)}
            />
            <div className="adm-modal__actions">
              <button className="adm-btn adm-btn--ghost" onClick={() => setModal(null)}>Cancel</button>
              <button
                className="adm-btn adm-btn--warning"
                disabled={!escalateNote.trim()}
                onClick={() => { escalateDoc(docId, escalateNote); setModal(null); }}
              >
                Escalate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
