import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../../../admin/context/AdminContext';
import { supabase } from '../../../lib/supabaseClient';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { ReviewTypeBadge } from '../../../shared/components/ReviewTypeBadge';
import { ClientInfoPanel } from '../../../shared/components/ClientInfoPanel';
import { StatusHistoryTimeline } from '../../../shared/components/StatusHistoryTimeline';
import { PartnerMandateSigningModal } from '../../../shared/components/PartnerMandateSigningModal';
import { PartnerMandateLanguagePrompt } from '../../../shared/components/PartnerMandateLanguagePrompt';
import { resolveStatusHistory, type StatusHistoryRow } from '../../../shared/lib/dbRows';
import { callCreatePartnerMandateRequest, type PartnerMandateLanguage } from '../../../shared/lib/partnerMandate';
import type { StatusHistoryEntry } from '../../../shared/types/document';

export const Route = createFileRoute('/admin/queue/$id')({
  component: DocumentReview,
});

// Phase 4: admin's document view is oversight + assignment only. Approve/
// reject/escalate/deliver are lawyer-only now, enforced server-side by the
// document-transition edge function — an admin "override" panel here
// would just 403, so it's gone rather than left as dead buttons.
function DocumentReview() {
  const { t } = useTranslation();
  const { id } = Route.useParams();
  const { documents, lawyers, assignDoc } = useAdmin();

  const doc = documents.find(d => d.id === id);
  const [selectedLawyer, setSelectedLawyer] = useState(doc?.assigned_to ?? '');
  const [assignError, setAssignError] = useState('');
  const [history, setHistory] = useState<StatusHistoryEntry[]>([]);
  const [mandateSigningUrl, setMandateSigningUrl] = useState<string | null>(null);
  const [mandateError, setMandateError] = useState('');
  const [awaitingMandateLanguage, setAwaitingMandateLanguage] = useState(false);
  const [mandatePending, setMandatePending] = useState(false);

  useEffect(() => {
    if (!id) return;
    void supabase
      .from('status_history')
      .select('to_status, changed_by, note, created_at')
      .eq('document_request_id', id)
      .order('created_at')
      .then(({ data }) => {
        setHistory(data ? resolveStatusHistory(data as StatusHistoryRow[], lawyers) : []);
      });
  }, [id, lawyers]);

  if (!doc) {
    return (
      <div className="adm-not-found">
        <p>{t('admin.queue.notFound')}</p>
        <Link to="/admin/queue" className="adm-link">{t('admin.queue.backToQueue')}</Link>
      </div>
    );
  }

  const assignedLawyer = lawyers.find(l => l.id === doc.assigned_to);
  // R3: review_requested documents get assigned exactly like submitted/
  // escalated ones — assignment sends them straight to 'in_review' (review
  // is included free, no lawyer-priced hand-off step to wait for), so the
  // existing approve/reject/escalate/deliver pipeline takes over
  // immediately, same as any other document.
  const canAssign =
    doc.status === 'submitted' ||
    doc.status === 'escalated' ||
    doc.status === 'in_review' ||
    doc.status === 'review_requested';
  const docId = doc.id;

  async function handleAssign() {
    if (!selectedLawyer) return;
    setAssignError('');
    const result = await assignDoc(docId, selectedLawyer);
    if (!result.ok) {
      setAssignError(result.message);
      return;
    }
    // Admin<->Partner Mandate: assignment now prompts for which language
    // to generate it in (a genuine per-generation choice, since lawyers
    // may be English-speaking) before creating the 2-signer SignWell
    // document — see handleMandateLanguageChosen below.
    setMandateError('');
    setAwaitingMandateLanguage(true);
  }

  async function handleMandateLanguageChosen(lang: PartnerMandateLanguage) {
    setAwaitingMandateLanguage(false);
    setMandatePending(true);
    // Immediately opens JurisWoo's (the admin's) own signing step — the
    // lawyer signs later from their own portal once this lands (mandate
    // flips to 'partner_pending' via signwell-webhook's document_signed
    // handling).
    const mandateResult = await callCreatePartnerMandateRequest('document_review', docId, lang);
    setMandatePending(false);
    if (!mandateResult.ok) {
      setMandateError(mandateResult.message);
      return;
    }
    setMandateSigningUrl(mandateResult.signingUrl);
  }

  return (
    <div className="adm-doc-review">
      <div className="adm-doc-review__nav">
        <Link to="/admin/queue" className="adm-link">{t('admin.queue.backShort')}</Link>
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
              <label>{t('lawyer.review.partiesLabel')}</label>
              <strong>{doc.parties.party_a}</strong>
              {doc.parties.party_b && (
                <span className="adm-muted">↔ {doc.parties.party_b} ({doc.parties.party_b_country})</span>
              )}
            </div>
            <div className="adm-meta-block">
              <label>{t('lawyer.review.termsLabel')}</label>
              <span>{t('lawyer.review.effectiveLabel')}: {doc.terms.effective_date}</span>
              {doc.terms.duration && <span>{t('lawyer.review.durationLabel')}: {doc.terms.duration}</span>}
              {doc.terms.amount && <span>{t('lawyer.review.amountLabel')}: {doc.terms.amount}</span>}
              {doc.terms.payment_terms && <span>{t('lawyer.review.paymentLabel')}: {doc.terms.payment_terms}</span>}
            </div>
            <div className="adm-meta-block">
              <label>{t('lawyer.review.clausesLabel')}</label>
              <div className="adm-tag-list">
                {doc.clauses.map(c => (
                  <span key={c} className="adm-tag">{c}</span>
                ))}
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
            <label>{t('admin.queue.draftReadOnlyLabel')}</label>
            {doc.generated_draft ? (
              <pre className="adm-draft">{doc.generated_draft}</pre>
            ) : (
              <p className="adm-muted">{t('admin.queue.noDraft')}</p>
            )}
          </div>

          {doc.review_notes && (
            <div className="adm-doc-review__notes-block">
              <label>{t('admin.queue.reviewerNotesLabel')}</label>
              <p>{doc.review_notes}</p>
            </div>
          )}
        </div>

        {/* RIGHT — assignment + status history */}
        <aside className="adm-doc-review__sidebar">
          <div className="adm-action-card">
            <h3>{t('admin.queue.assignmentTitle')}</h3>
            {assignedLawyer ? (
              <div className="adm-lawyer-pill">
                <span className="adm-lawyer-avatar-sm">{assignedLawyer.avatar_initials}</span>
                <div>
                  <strong>{assignedLawyer.name}</strong>
                  <span className="adm-muted">{assignedLawyer.specialization[0]}</span>
                </div>
              </div>
            ) : (
              <p className="adm-muted">{t('admin.queue.unassigned')}</p>
            )}

            {canAssign && (
              <div className="adm-assign-row">
                <select
                  className="adm-select"
                  value={selectedLawyer}
                  onChange={e => setSelectedLawyer(e.target.value)}
                >
                  <option value="">{t('admin.queue.selectLawyer')}</option>
                  {lawyers.filter(l => l.status === 'active').map(l => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.active_cases} {t('admin.queue.activeSuffix')})
                    </option>
                  ))}
                </select>
                <button
                  className="adm-btn adm-btn--primary adm-btn--sm"
                  disabled={!selectedLawyer || selectedLawyer === doc.assigned_to}
                  onClick={handleAssign}
                >
                  {doc.status === 'escalated' ? t('admin.queue.reassign') : assignedLawyer ? t('admin.queue.reassign') : t('admin.queue.assign')}
                </button>
              </div>
            )}
            {assignError && <p className="adm-login-error">{assignError}</p>}
            {mandateError && <p className="adm-login-error">{mandateError}</p>}
            {mandatePending && <p className="adm-muted">Generating the Partner Mandate…</p>}
          </div>

          {awaitingMandateLanguage && (
            <PartnerMandateLanguagePrompt
              onSelect={lang => void handleMandateLanguageChosen(lang)}
              onCancel={() => setAwaitingMandateLanguage(false)}
            />
          )}

          {mandateSigningUrl && (
            <PartnerMandateSigningModal
              signingUrl={mandateSigningUrl}
              title="Sign the Partner Mandate — JurisWoo (Mandant)"
              onClose={() => setMandateSigningUrl(null)}
              onCompleted={() => setMandateSigningUrl(null)}
            />
          )}

          <StatusHistoryTimeline history={history} />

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
    </div>
  );
}
