import { withDocumentCurrency } from '../../shared/lib/documentPricing';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabaseClient';
import type { JurisDocument } from '../../shared/types/document';
import { callDocumentTransition } from '../../shared/lib/documentTransition';
import { useClient } from '../context/ClientContext';
import { DownloadButtons } from '../../routes/dashboard/documents';

interface Props {
  doc: JurisDocument;
}

type StageState = 'done' | 'current' | 'upcoming';

interface LawyerInfo {
  name: string;
  jurisdictions: string[];
  specialization: string[];
}

interface HistoryTimestamps {
  generatedAt: string | null;
  assignedAt: string | null;
  rejectedNote: string | null;
}

// Display estimate only, not a tracked SLA — matches the catalog's stated
// 48-72h delivery promise (document_catalog has no dedicated turnaround
// column to read this from, per Audit 11/the timeline prompt's own note).
const ESTIMATED_TURNAROUND_HOURS = 60;
const MINOR_REVISION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

// Shared by the direct-entry route (/dashboard/verification/$id, reached via
// "Suivre"/Track on a My Documents row, or straight after "Request
// professional review") and the sidebar's list route
// (/dashboard/verification). Builds the real 5-stage timeline from
// status_history + the document's own real columns (price_paid_cents,
// generated_draft, assigned_lawyer_id, delivered_at) rather than a
// hardcoded 3-step progress bar — see the document-detail-timeline prompt.
export function VerificationDetail({ doc }: Props) {
  const { t } = useTranslation();
  const { refetchDocuments } = useClient();
  const [history, setHistory] = useState<HistoryTimestamps>({
    generatedAt: null,
    assignedAt: null,
    rejectedNote: null,
  });
  const [lawyerInfo, setLawyerInfo] = useState<LawyerInfo | null>(null);
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [revisionReason, setRevisionReason] = useState('');
  const [revisionSending, setRevisionSending] = useState(false);
  const [revisionError, setRevisionError] = useState('');
  const [revisionSent, setRevisionSent] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void supabase
      .from('status_history')
      .select('to_status, note, created_at')
      .eq('document_request_id', doc.id)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (cancelled || !data) return;
        const rows = data as { to_status: string; note: string | null; created_at: string }[];
        setHistory({
          generatedAt: rows.find(r => r.to_status === 'generated')?.created_at ?? null,
          // First 'in_review' entry — the original assignment timestamp,
          // even if the document was later escalated/reassigned.
          assignedAt: rows.find(r => r.to_status === 'in_review')?.created_at ?? null,
          rejectedNote: rows.find(r => r.to_status === 'rejected')?.note ?? null,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [doc.id]);

  useEffect(() => {
    let cancelled = false;
    if (!doc.assigned_to) {
      setLawyerInfo(null);
      return;
    }
    void supabase
      .from('lawyers')
      .select('name, jurisdictions, specialization')
      .eq('id', doc.assigned_to)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setLawyerInfo((data as LawyerInfo | null) ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [doc.assigned_to]);

  // Robust across both the payment-gated catalog flow (real
  // price_paid_cents) and any pre-cutover subscription-flow document (no
  // catalog payment at all) — either way, a document only ever reaches
  // this page once it's past 'pending_payment' (see rowAction in
  // documents.tsx, which routes unpaid documents to a resume-payment
  // action instead of "Track").
  const isPaid = doc.status !== 'pending_payment';
  // Not `!!doc.generated_draft` — the client-facing view nulls that
  // column out while a document is anywhere in the review pipeline (see
  // the hide-document-until-delivered migration), so its mere presence no
  // longer means "has generation happened," only "is the content visible
  // right now." Status is the real signal: 'paid' is the only real state
  // besides 'pending_payment' where generation genuinely hasn't run yet.
  const isGenerated = doc.status !== 'pending_payment' && doc.status !== 'paid';
  const isAssigned = !!doc.assigned_to;
  const isApproved = doc.status === 'approved';
  const isRejected = doc.status === 'rejected';
  const isDelivered = doc.status === 'delivered';
  // 'review_requested' -> 'in_review' (the `assign` transition) is a
  // single atomic write — there is no distinct real status for "just
  // assigned" versus "lawyer actively verifying", so this used to be two
  // separate stage nodes (3 "Assigned" / 4 "Verification in progress")
  // that flipped done/current independently and looked out of sync. They
  // now collapse into one node (stage3) that's 'current' for the whole
  // in_review window and 'done' once the review concludes (approved,
  // rejected, or delivered) — freeing stage4 to show the real, distinct
  // 'approved' status instead, which previously had no visible moment of
  // its own between "verifying" and "delivered".
  const reviewConcluded = isApproved || isRejected || isDelivered;

  const stage1: StageState = isPaid ? 'done' : 'upcoming';
  const stage2: StageState = !isPaid ? 'upcoming' : isGenerated ? 'done' : 'current';
  const stage3: StageState = !isGenerated ? 'upcoming' : !isAssigned ? 'upcoming' : reviewConcluded ? 'done' : 'current';
  const stage4: StageState = !isAssigned || isRejected ? 'upcoming' : isDelivered ? 'done' : isApproved ? 'current' : 'upcoming';
  const stage5: StageState = isDelivered ? 'done' : 'upcoming';

  const estimatedDelivery = history.assignedAt
    ? new Date(new Date(history.assignedAt).getTime() + ESTIMATED_TURNAROUND_HOURS * 60 * 60 * 1000)
    : null;

  const revisionWindowOpen =
    isDelivered &&
    !doc.minor_revision_used &&
    !!doc.delivered_at &&
    Date.now() - new Date(doc.delivered_at).getTime() <= MINOR_REVISION_WINDOW_MS;
  const revisionWindowClosed = isDelivered && !revisionWindowOpen;

  async function handleRequestRevision() {
    if (!revisionReason.trim()) return;
    setRevisionSending(true);
    setRevisionError('');
    const result = await callDocumentTransition(doc.id, 'requestMinorRevision', { note: revisionReason.trim() });
    setRevisionSending(false);
    if (!result.ok) {
      setRevisionError(result.message);
      return;
    }
    setRevisionModalOpen(false);
    setRevisionSent(true);
    await refetchDocuments();
  }

  return (
    <div className="clt-verification-card">
      <h2>{doc.document_type} · {doc.jurisdiction}</h2>

      <div className="jw-timeline" style={{ marginTop: 20 }}>
        <div className={`jw-timeline-node ${stage1}`}>
          <span className="jw-timeline-dot" aria-hidden="true" />
          <div>
            <b>{t('dashboard.verification.timeline.stage1Title')}</b>
            {isPaid && doc.price_paid_cents !== null && (
              <span style={{ display: 'block' }}>
                {t('dashboard.verification.timeline.stage1Amount', {
                  amount: withDocumentCurrency((doc.price_paid_cents / 100).toFixed(2), doc.jurisdiction, 'en'),
                })}
              </span>
            )}
            {isPaid && doc.stripe_payment_intent_id && (
              <span style={{ display: 'block' }}>
                {t('dashboard.verification.timeline.stage1Reference', {
                  reference: doc.stripe_payment_intent_id,
                })}
              </span>
            )}
            {isPaid && (
              // The order-confirmation email fires in the same
              // stripe-webhook call that sets payment_status: 'paid' —
              // there's no separate delivery-tracking column for it, so
              // "payment confirmed" is the honest signal to key this off
              // of (see the timeline-mapping fix prompt, point 4).
              <span className="clt-status-desc" style={{ display: 'block' }}>
                ✓ {t('dashboard.verification.timeline.stage1EmailSent')}
              </span>
            )}
          </div>
        </div>

        <div className={`jw-timeline-node ${stage2}`}>
          <span className="jw-timeline-dot" aria-hidden="true" />
          <div>
            <b>{t('dashboard.verification.timeline.stage2Title')}</b>
            {history.generatedAt && <span style={{ display: 'block' }}>{formatDateTime(history.generatedAt)}</span>}
          </div>
        </div>

        <div className={`jw-timeline-node ${stage3}`}>
          <span className="jw-timeline-dot" aria-hidden="true" />
          <div>
            <b>{t('dashboard.verification.timeline.stage3Title')}</b>
            {isAssigned && lawyerInfo ? (
              <>
                <span style={{ display: 'block' }}>
                  <strong>{lawyerInfo.name}</strong>
                </span>
                {lawyerInfo.jurisdictions.length > 0 && (
                  <span style={{ display: 'block' }}>
                    {t('dashboard.verification.timeline.stage3Jurisdictions', {
                      list: lawyerInfo.jurisdictions.join(', '),
                    })}
                  </span>
                )}
                {lawyerInfo.specialization.length > 0 && (
                  <div className="adm-tag-list" style={{ marginTop: 4 }}>
                    {lawyerInfo.specialization.map(s => (
                      <span key={s} className="adm-tag">{s}</span>
                    ))}
                  </div>
                )}
                {history.assignedAt && <span style={{ display: 'block' }}>{formatDateTime(history.assignedAt)}</span>}
                {stage3 === 'current' && (
                  <span className="clt-status-desc" style={{ display: 'block', marginTop: 4 }}>
                    {t('dashboard.verification.timeline.stage3VerifyingCaption')}
                  </span>
                )}
                {stage3 === 'current' && estimatedDelivery && (
                  <>
                    <span style={{ display: 'block' }}>
                      {t('dashboard.verification.timeline.stage4Estimate', {
                        date: formatDateTime(estimatedDelivery.toISOString()),
                      })}
                    </span>
                    <span className="clt-status-desc" style={{ display: 'block' }}>
                      {t('dashboard.verification.timeline.stage4EstimateCaption')}
                    </span>
                  </>
                )}
              </>
            ) : (
              <span style={{ display: 'block' }}>{t('dashboard.verification.timeline.stage3Pending')}</span>
            )}
          </div>
        </div>

        <div className={`jw-timeline-node ${stage4}`}>
          <span className="jw-timeline-dot" aria-hidden="true" />
          <div>
            <b>{t('dashboard.verification.timeline.stage4Title')}</b>
          </div>
        </div>

        <div className={`jw-timeline-node ${stage5}`}>
          <span className="jw-timeline-dot" aria-hidden="true" />
          <div>
            <b>{t('dashboard.verification.timeline.stage5Title')}</b>
            {isDelivered ? (
              <>
                {doc.delivered_at && <span style={{ display: 'block' }}>{formatDateTime(doc.delivered_at)}</span>}
                <div style={{ marginTop: 8 }}>
                  <span className="clt-status-desc" style={{ display: 'block', marginBottom: 6 }}>
                    {t('dashboard.verification.timeline.stage5Formats')}
                  </span>
                  <DownloadButtons doc={doc} />
                </div>
              </>
            ) : (
              !isRejected && <span style={{ display: 'block' }}>{t('dashboard.verification.timeline.stage5Pending')}</span>
            )}
          </div>
        </div>
      </div>

      {isRejected && (
        <div className="jw-notice" style={{ marginTop: 16 }}>
          <b>{t('dashboard.verification.timeline.stage4Rejected')}</b>
          {history.rejectedNote || ''}
        </div>
      )}

      {isDelivered && doc.vigilance_note && (
        <div className="jw-notice" style={{ marginTop: 16 }}>
          <b>{t('dashboard.verification.timeline.vigilanceNoteTitle')}</b>
          {doc.vigilance_note}
        </div>
      )}

      {isDelivered && !revisionSent && (revisionWindowOpen || revisionWindowClosed) && (
        <div className="clt-verification-actions">
          {revisionWindowOpen ? (
            <button type="button" className="jw-btn jw-btn-outline" onClick={() => setRevisionModalOpen(true)}>
              {t('dashboard.verification.timeline.minorRevisionCta')}
            </button>
          ) : (
            <span className="clt-status-desc">
              {doc.minor_revision_used
                ? t('dashboard.verification.timeline.minorRevisionClosedUsed')
                : t('dashboard.verification.timeline.minorRevisionClosedExpired')}
            </span>
          )}
        </div>
      )}

      {revisionSent && (
        <div className="jw-success" style={{ marginTop: 16 }}>
          {t('dashboard.verification.timeline.minorRevisionSuccess')}
        </div>
      )}

      {revisionModalOpen && (
        <div className="clt-modal-overlay" onClick={() => !revisionSending && setRevisionModalOpen(false)}>
          <div className="clt-modal" onClick={e => e.stopPropagation()}>
            <h3 className="clt-modal__title">{t('dashboard.verification.timeline.minorRevisionModalTitle')}</h3>
            <p className="clt-modal__sub">{t('dashboard.verification.timeline.minorRevisionModalBody')}</p>
            <label className="jw-label" style={{ display: 'block', marginTop: 14 }}>
              {t('dashboard.verification.timeline.minorRevisionNoteLabel')} *
            </label>
            <textarea
              className="jw-textarea"
              rows={4}
              style={{ marginTop: 6, width: '100%' }}
              placeholder={t('dashboard.verification.timeline.minorRevisionPlaceholder')}
              value={revisionReason}
              onChange={e => setRevisionReason(e.target.value)}
              required
            />
            {revisionError && (
              <div className="jw-auth-error" style={{ marginTop: 10 }}>
                {revisionError}
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14 }}>
              <button
                type="button"
                className="jw-btn jw-btn-outline jw-btn-sm"
                onClick={() => setRevisionModalOpen(false)}
                disabled={revisionSending}
              >
                {t('dashboard.verification.timeline.minorRevisionCancel')}
              </button>
              <button
                type="button"
                className="jw-btn jw-btn-primary jw-btn-sm"
                onClick={handleRequestRevision}
                disabled={revisionSending || !revisionReason.trim()}
              >
                {revisionSending ? '…' : t('dashboard.verification.timeline.minorRevisionConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
