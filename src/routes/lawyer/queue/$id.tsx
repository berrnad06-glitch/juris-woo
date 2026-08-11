import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useLawyer } from '../../../lawyer/context/LawyerContext';
import { useLawyerAuth } from '../../../lawyer/context/LawyerAuthContext';
import { StatusBadge } from '../../../admin/components/StatusBadge';
import { ConfirmModal } from '../../../admin/components/ConfirmModal';

export const Route = createFileRoute('/lawyer/queue/$id')({
  component: LawyerDocReview,
});

function LawyerDocReview() {
  const { id } = Route.useParams();
  const { lawyer } = useLawyerAuth();
  const { allDocs, takeCase, approveDoc, rejectDoc, escalateDoc, updateReviewNotes } = useLawyer();
  const navigate = useNavigate();

  const doc = allDocs.find(d => d.id === id);

  const [rejectReason, setRejectReason] = useState('');
  const [escalateNote, setEscalateNote] = useState('');
  const [localNotes, setLocalNotes] = useState(() => doc?.review_notes ?? '');
  const [modal, setModal] = useState<'approve' | 'reject' | 'escalate' | null>(null);

  if (!doc) {
    return (
      <div className="adm-not-found">
        <p>Document not found.</p>
        <Link to="/lawyer" className="adm-link">← Back to queue</Link>
      </div>
    );
  }

  const isMyDoc = doc.assigned_to === lawyer?.id;
  const isPending = doc.status === 'pending_review';
  const canTake = isPending;
  const canApprove = isMyDoc && (doc.status === 'in_review' || doc.status === 'escalated');
  const canReject = isMyDoc && (doc.status === 'in_review' || doc.status === 'escalated');
  const canEscalate = isMyDoc && doc.status === 'in_review';
  const isReadOnly = !isMyDoc && !isPending;

  function handleNotesBlur() {
    if (isMyDoc) updateReviewNotes(id, localNotes);
  }

  const backTo = isMyDoc && (doc.status === 'in_review' || doc.status === 'escalated')
    ? '/lawyer/my-cases'
    : doc.status === 'approved' || doc.status === 'rejected' || doc.status === 'delivered'
      ? '/lawyer/completed'
      : '/lawyer';

  return (
    <div className="adm-doc-review">
      <div className="adm-doc-review__nav">
        <Link to={backTo} className="adm-link">← Back</Link>
      </div>

      <div className="adm-doc-review__layout">
        {/* LEFT — document content */}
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
                {doc.clauses.map(c => <span key={c} className="adm-tag">{c}</span>)}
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
              <p className="adm-muted">No draft available.</p>
            )}
          </div>
        </div>

        {/* RIGHT — actions panel */}
        <aside className="adm-doc-review__sidebar">

          {/* Take case (pending, unassigned) */}
          {canTake && (
            <div className="adm-action-card lwr-take-card">
              <h3>Unassigned</h3>
              <p className="adm-muted" style={{ fontSize: 13 }}>
                This document is waiting for a reviewer. Take it to add it to your active cases.
              </p>
              <button
                className="adm-btn adm-btn--primary"
                style={{ width: '100%' }}
                onClick={() => { takeCase(doc.id); void navigate({ to: '/lawyer/my-cases' }); }}
              >
                Take this case
              </button>
            </div>
          )}

          {/* Read-only notice */}
          {isReadOnly && (
            <div className="adm-action-card">
              <p className="adm-muted" style={{ fontSize: 13 }}>
                This document is assigned to another reviewer or has been closed.
              </p>
            </div>
          )}

          {/* Review notes (editable only for assigned reviewer) */}
          <div className="adm-action-card">
            <h3>Review notes</h3>
            <textarea
              className="adm-textarea"
              rows={4}
              placeholder="Your internal notes…"
              value={localNotes}
              onChange={e => setLocalNotes(e.target.value)}
              onBlur={handleNotesBlur}
              readOnly={!isMyDoc}
            />
          </div>

          {/* Actions */}
          {(canApprove || canReject || canEscalate) && (
            <div className="adm-action-card adm-action-card--actions">
              <h3>Actions</h3>
              <div className="adm-actions-list">
                {canApprove && (
                  <button className="adm-btn adm-btn--primary" onClick={() => setModal('approve')}>
                    ✓ Approve document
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
          )}

          {/* Timeline */}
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
              <span>Quota</span>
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
          body="Once approved, it can be delivered to the client."
          confirmLabel="Approve"
          onConfirm={() => { approveDoc(doc.id); setModal(null); void navigate({ to: '/lawyer/completed' }); }}
          onCancel={() => setModal(null)}
        />
      )}

      {modal === 'reject' && (
        <div className="adm-modal-overlay" onClick={() => setModal(null)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">Reject document</h3>
            <p className="adm-modal__body">Provide a reason for the client.</p>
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
                onClick={() => { rejectDoc(doc.id, rejectReason); setModal(null); void navigate({ to: '/lawyer/completed' }); }}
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
            <p className="adm-modal__body">Add a note explaining why specialist review is needed.</p>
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
                onClick={() => { escalateDoc(doc.id, escalateNote); setModal(null); void navigate({ to: '/lawyer/my-cases' }); }}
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
