import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLawyer } from '../../../lawyer/context/LawyerContext';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { ConfirmModal } from '../../../shared/components/ConfirmModal';
import { ClientInfoPanel } from '../../../shared/components/ClientInfoPanel';
import { StatusHistoryTimeline } from '../../../shared/components/StatusHistoryTimeline';
import '../../../i18n';

export const Route = createFileRoute('/lawyer/queue/$id')({
  component: LawyerDocReview,
});

function LawyerDocReview() {
  const { t } = useTranslation();
  const { id } = Route.useParams();
  const { getMyDoc, approveDoc, rejectDoc, escalateDoc, updateReviewNotes, updateDraft } = useLawyer();
  const navigate = useNavigate();

  // Enforced at the route level, not just the action buttons: a lawyer can
  // only ever open a document assigned to them. No read-only fallback view
  // for other lawyers' documents (Locked Decision — see AUDIT.md Fix 1).
  const doc = getMyDoc(id);

  const [rejectReason, setRejectReason] = useState('');
  const [escalateNote, setEscalateNote] = useState('');
  const [localNotes, setLocalNotes] = useState(() => doc?.review_notes ?? '');
  const [draftText, setDraftText] = useState(() => doc?.generated_draft ?? '');
  const [modal, setModal] = useState<'approve' | 'reject' | 'escalate' | null>(null);

  useEffect(() => {
    if (id !== undefined && doc === undefined) {
      void navigate({ to: '/lawyer' });
    }
  }, [id, doc, navigate]);

  if (!doc) {
    return (
      <div className="adm-not-found">
        <p>{t('lawyer.review.notAssignedTitle')}</p>
        <Link to="/lawyer" className="adm-link">{t('lawyer.review.back')}</Link>
      </div>
    );
  }

  const isClosed = doc.status === 'approved' || doc.status === 'rejected' || doc.status === 'delivered';
  const canApprove = doc.status === 'in_review' || doc.status === 'escalated';
  const canReject = doc.status === 'in_review' || doc.status === 'escalated';
  const canEscalate = doc.status === 'in_review';
  const docId = doc.id;

  function handleNotesBlur() {
    updateReviewNotes(docId, localNotes);
  }

  function handleDraftBlur() {
    updateDraft(docId, draftText);
  }

  const backTo = doc.status === 'in_review' || doc.status === 'escalated' ? '/lawyer/my-cases' : '/lawyer/completed';

  return (
    <div className="adm-doc-review">
      <div className="adm-doc-review__nav">
        <Link to={backTo} className="adm-link">{t('lawyer.review.back')}</Link>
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
            {/* Lawyers never see billing/quota/plan data — name + email + document fields only. */}
            <ClientInfoPanel client={doc.client} showBilling={false} />
            <div className="adm-meta-block">
              <label>{t('lawyer.review.partiesLabel')}</label>
              <strong>{doc.parties.party_a}</strong>
              {doc.parties.party_b && (
                <span className="adm-muted">↔ {doc.parties.party_b} ({doc.parties.party_b_country})</span>
              )}
            </div>
            <div className="adm-meta-block">
              <label>{t('lawyer.review.termsLabel')}</label>
              <span>Effective: {doc.terms.effective_date}</span>
              {doc.terms.duration && <span>Duration: {doc.terms.duration}</span>}
              {doc.terms.amount && <span>Amount: {doc.terms.amount}</span>}
              {doc.terms.payment_terms && <span>Payment: {doc.terms.payment_terms}</span>}
            </div>
            <div className="adm-meta-block">
              <label>{t('lawyer.review.clausesLabel')}</label>
              <div className="adm-tag-list">
                {doc.clauses.map(c => <span key={c} className="adm-tag">{c}</span>)}
              </div>
            </div>
          </div>

          {doc.business_context && (
            <div className="adm-doc-review__context">
              <label>{t('lawyer.review.contextLabel')}</label>
              <p>{doc.business_context}</p>
            </div>
          )}

          {doc.notes && (
            <div className="adm-doc-review__notes-block">
              <label>{t('lawyer.review.notesLabel')}</label>
              <p>{doc.notes}</p>
            </div>
          )}

          <div className="adm-doc-review__draft-section">
            <label>{t('lawyer.review.draftLabel')} {isClosed ? t('lawyer.review.draftClosed') : t('lawyer.review.draftEditable')}</label>
            <textarea
              className="adm-textarea adm-draft-editable"
              rows={16}
              placeholder={t('lawyer.review.draftPlaceholder')}
              value={draftText}
              onChange={e => setDraftText(e.target.value)}
              onBlur={handleDraftBlur}
              readOnly={isClosed}
            />
          </div>
        </div>

        {/* RIGHT — actions panel */}
        <aside className="adm-doc-review__sidebar">
          <div className="adm-action-card">
            <h3>{t('lawyer.review.reviewNotesLabel')}</h3>
            <textarea
              className="adm-textarea"
              rows={4}
              placeholder={t('lawyer.review.reviewNotesPlaceholder')}
              value={localNotes}
              onChange={e => setLocalNotes(e.target.value)}
              onBlur={handleNotesBlur}
              readOnly={isClosed}
            />
          </div>

          {(canApprove || canReject || canEscalate) && (
            <div className="adm-action-card adm-action-card--actions">
              <h3>{t('lawyer.review.actionsLabel')}</h3>
              <div className="adm-actions-list">
                {canApprove && (
                  <button className="adm-btn adm-btn--primary" onClick={() => setModal('approve')}>
                    {t('lawyer.review.approve')}
                  </button>
                )}
                {canEscalate && (
                  <button className="adm-btn adm-btn--warning" onClick={() => setModal('escalate')}>
                    {t('lawyer.review.escalate')}
                  </button>
                )}
                {canReject && (
                  <button className="adm-btn adm-btn--danger" onClick={() => setModal('reject')}>
                    {t('lawyer.review.reject')}
                  </button>
                )}
              </div>
            </div>
          )}

          <StatusHistoryTimeline history={doc.status_history} />

          <div className="adm-action-card adm-action-card--meta">
            <div className="adm-meta-row">
              <span>{t('lawyer.review.submittedLabel')}</span>
              <strong>{new Date(doc.created_at).toLocaleDateString()}</strong>
            </div>
            {doc.reviewed_at && (
              <div className="adm-meta-row">
                <span>{t('lawyer.review.reviewedLabel')}</span>
                <strong>{new Date(doc.reviewed_at).toLocaleDateString()}</strong>
              </div>
            )}
            {doc.delivered_at && (
              <div className="adm-meta-row">
                <span>{t('lawyer.review.deliveredLabel')}</span>
                <strong>{new Date(doc.delivered_at).toLocaleDateString()}</strong>
              </div>
            )}
          </div>
        </aside>
      </div>

      {modal === 'approve' && (
        <ConfirmModal
          title={t('lawyer.review.approveModalTitle')}
          body={t('lawyer.review.approveModalBody')}
          confirmLabel={t('lawyer.review.approveConfirm')}
          cancelLabel={t('lawyer.review.cancel')}
          onConfirm={() => { approveDoc(doc.id); setModal(null); void navigate({ to: '/lawyer/completed' }); }}
          onCancel={() => setModal(null)}
        />
      )}

      {modal === 'reject' && (
        <div className="adm-modal-overlay" onClick={() => setModal(null)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">{t('lawyer.review.rejectModalTitle')}</h3>
            <p className="adm-modal__body">{t('lawyer.review.rejectModalBody')}</p>
            <textarea
              className="adm-textarea"
              rows={3}
              placeholder={t('lawyer.review.rejectPlaceholder')}
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
            />
            <div className="adm-modal__actions">
              <button className="adm-btn adm-btn--ghost" onClick={() => setModal(null)}>{t('lawyer.review.cancel')}</button>
              <button
                className="adm-btn adm-btn--danger"
                disabled={!rejectReason.trim()}
                onClick={() => { rejectDoc(doc.id, rejectReason); setModal(null); void navigate({ to: '/lawyer/completed' }); }}
              >
                {t('lawyer.review.rejectConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === 'escalate' && (
        <div className="adm-modal-overlay" onClick={() => setModal(null)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">{t('lawyer.review.escalateModalTitle')}</h3>
            <p className="adm-modal__body">{t('lawyer.review.escalateModalBody')}</p>
            <textarea
              className="adm-textarea"
              rows={3}
              placeholder={t('lawyer.review.escalatePlaceholder')}
              value={escalateNote}
              onChange={e => setEscalateNote(e.target.value)}
            />
            <div className="adm-modal__actions">
              <button className="adm-btn adm-btn--ghost" onClick={() => setModal(null)}>{t('lawyer.review.cancel')}</button>
              <button
                className="adm-btn adm-btn--warning"
                disabled={!escalateNote.trim()}
                onClick={() => { escalateDoc(doc.id, escalateNote); setModal(null); void navigate({ to: '/lawyer/my-cases' }); }}
              >
                {t('lawyer.review.escalateConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
