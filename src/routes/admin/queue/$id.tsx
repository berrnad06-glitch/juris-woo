import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useAdmin } from '../../../admin/context/AdminContext';
import { StatusBadge } from '../../../admin/components/StatusBadge';
import { ConfirmModal } from '../../../admin/components/ConfirmModal';

export const Route = createFileRoute('/admin/queue/$id')({
  component: DocumentReview,
});

function DocumentReview() {
  const { id } = Route.useParams();
  const { documents, lawyers, startReview, approveDoc, rejectDoc, escalateDoc, deliverDoc, updateReviewNotes } =
    useAdmin();
  const navigate = useNavigate();

  const doc = documents.find(d => d.id === id);

  const [rejectReason, setRejectReason] = useState('');
  const [escalateNote, setEscalateNote] = useState('');
  const [localNotes, setLocalNotes] = useState(doc?.review_notes ?? '');
  const [selectedLawyer, setSelectedLawyer] = useState(doc?.assigned_to ?? '');
  const [modal, setModal] = useState<'approve' | 'reject' | 'escalate' | 'deliver' | null>(null);

  if (!doc) {
    return (
      <div className="adm-not-found">
        <p>Document not found.</p>
        <Link to="/admin/queue" className="adm-link">← Back to queue</Link>
      </div>
    );
  }

  const assignedLawyer = lawyers.find(l => l.id === doc.assigned_to);
  const canApprove = doc.status === 'in_review' || doc.status === 'escalated';
  const canReject = doc.status === 'pending_review' || doc.status === 'in_review' || doc.status === 'escalated';
  const canEscalate = doc.status === 'pending_review' || doc.status === 'in_review';
  const canDeliver = doc.status === 'approved';
  const canStartReview = doc.status === 'pending_review';

  function handleStartReview() {
    if (!selectedLawyer) return;
    startReview(doc.id, selectedLawyer);
  }

  function handleNotesBlur() {
    updateReviewNotes(doc.id, localNotes);
  }

  return (
    <div className="adm-doc-review">
      <div className="adm-doc-review__nav">
        <Link to="/admin/queue" className="adm-link">← Queue</Link>
      </div>

      <div className="adm-doc-review__layout">
        {/* LEFT — document info */}
        <div className="adm-doc-review__main">
          <div className="adm-doc-review__header">
            <div>
              <h2>{doc.document_type}</h2>
              <p className="adm-muted">{doc.jurisdiction} · {doc.language}</p>
            </div>
            <StatusBadge status={doc.status} />
          </div>

          <div className="adm-doc-review__meta-grid">
            <div className="adm-meta-block">
              <label>Client</label>
              <strong>{doc.client.name}</strong>
              <span className="adm-muted">{doc.client.email}</span>
              <span className="adm-badge-plan">{doc.client.plan}</span>
            </div>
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
            <label>AI-generated draft</label>
            {doc.generated_draft ? (
              <pre className="adm-draft">{doc.generated_draft}</pre>
            ) : (
              <p className="adm-muted">No draft generated.</p>
            )}
          </div>
        </div>

        {/* RIGHT — actions panel */}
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

            {canStartReview && (
              <div className="adm-assign-row">
                <select
                  className="adm-select"
                  value={selectedLawyer}
                  onChange={e => setSelectedLawyer(e.target.value)}
                >
                  <option value="">Select lawyer…</option>
                  {lawyers.map(l => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.active_cases} active)
                    </option>
                  ))}
                </select>
                <button
                  className="adm-btn adm-btn--primary adm-btn--sm"
                  disabled={!selectedLawyer}
                  onClick={handleStartReview}
                >
                  Start review
                </button>
              </div>
            )}
          </div>

          <div className="adm-action-card">
            <h3>Review notes</h3>
            <textarea
              className="adm-textarea"
              rows={4}
              placeholder="Internal notes…"
              value={localNotes}
              onChange={e => setLocalNotes(e.target.value)}
              onBlur={handleNotesBlur}
            />
          </div>

          <div className="adm-action-card adm-action-card--actions">
            <h3>Actions</h3>
            <div className="adm-actions-list">
              {canApprove && (
                <button className="adm-btn adm-btn--primary" onClick={() => setModal('approve')}>
                  ✓ Approve document
                </button>
              )}
              {canDeliver && (
                <button className="adm-btn adm-btn--primary" onClick={() => setModal('deliver')}>
                  ✉ Deliver to client
                </button>
              )}
              {canEscalate && (
                <button className="adm-btn adm-btn--warning" onClick={() => setModal('escalate')}>
                  ⚠ Escalate to partner
                </button>
              )}
              {canReject && (
                <button className="adm-btn adm-btn--danger" onClick={() => setModal('reject')}>
                  ✕ Reject
                </button>
              )}
            </div>
          </div>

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

      {/* Modals */}
      {modal === 'approve' && (
        <ConfirmModal
          title="Approve this document?"
          body="Once approved, the document can be delivered to the client."
          confirmLabel="Approve"
          onConfirm={() => { approveDoc(doc.id); setModal(null); }}
          onCancel={() => setModal(null)}
        />
      )}

      {modal === 'deliver' && (
        <ConfirmModal
          title="Deliver document to client?"
          body="This will mark the document as delivered and notify the client."
          confirmLabel="Deliver"
          onConfirm={() => { deliverDoc(doc.id); setModal(null); void navigate({ to: '/admin/queue' }); }}
          onCancel={() => setModal(null)}
        />
      )}

      {modal === 'reject' && (
        <div className="adm-modal-overlay" onClick={() => setModal(null)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">Reject document</h3>
            <p className="adm-modal__body">Please provide a reason for the client.</p>
            <textarea
              className="adm-textarea"
              rows={3}
              placeholder="Rejection reason…"
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
            />
            <div className="adm-modal__actions">
              <button className="adm-btn adm-btn--ghost" onClick={() => setModal(null)}>Cancel</button>
              <button
                className="adm-btn adm-btn--danger"
                disabled={!rejectReason.trim()}
                onClick={() => { rejectDoc(doc.id, rejectReason); setModal(null); }}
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
            <h3 className="adm-modal__title">Escalate to partner</h3>
            <p className="adm-modal__body">Add a note explaining why this case needs specialist review.</p>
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
                onClick={() => { escalateDoc(doc.id, escalateNote); setModal(null); }}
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
