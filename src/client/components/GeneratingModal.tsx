import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClient } from '../context/ClientContext';

const POLL_MS = 2500;
const TIMEOUT_MS = 90_000;

interface Props {
  documentId: string;
  // Called once the document reaches 'generated' — the caller drops the
  // ?checkout=success&doc= params so the wizard's post-payment redirect
  // resolves onto a clean "My Documents" URL, not a manual click.
  onGenerated: () => void;
  onDismiss: () => void;
}

// R2/R4: generation runs async off the stripe-webhook, so a client landing
// back from Stripe Checkout may see 'paid' for a few seconds before the
// document flips to 'generated'. This polls ClientContext's own
// refetchDocuments (no separate query path) until that happens, or gives
// up after TIMEOUT_MS with a retry/continue state rather than spinning
// forever — generateDraft() always resolves to a status (real draft or
// template fallback), so a timeout here means something is genuinely
// slow, not that it will never finish.
//
// Auto-review reversal: a document whose catalog entry offers
// professional review no longer rests at 'generated' at all — the same
// stripe-webhook call that generates it immediately auto-submits it to
// 'review_requested' too, so this component's own poll may never observe
// a literal 'generated' status for such a document. The completion check
// below fires once the document has left the pre-generation statuses
// (pending_payment/paid) entirely, not on 'generated' specifically —
// covers both a non-review-eligible document (settles at 'generated')
// and a review-eligible one (settles at 'review_requested').
export function GeneratingModal({ documentId, onGenerated, onDismiss }: Props) {
  const { t } = useTranslation();
  const { documents, refetchDocuments } = useClient();
  const [timedOut, setTimedOut] = useState(false);
  const elapsedRef = useRef(0);

  useEffect(() => {
    elapsedRef.current = 0;
    setTimedOut(false);
    const interval = window.setInterval(() => {
      elapsedRef.current += POLL_MS;
      void refetchDocuments();
      if (elapsedRef.current >= TIMEOUT_MS) setTimedOut(true);
    }, POLL_MS);
    return () => window.clearInterval(interval);
    // Only re-arm the poll loop when the caller explicitly retries
    // (key-remounted), not on every refetchDocuments identity change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doc = documents.find(d => d.id === documentId);
  useEffect(() => {
    if (doc && doc.status !== 'pending_payment' && doc.status !== 'paid') onGenerated();
  }, [doc, onGenerated]);

  function handleRetry() {
    elapsedRef.current = 0;
    setTimedOut(false);
    void refetchDocuments();
  }

  return (
    <div className="clt-modal-overlay">
      <div className="clt-modal" style={{ textAlign: 'center' }}>
        {!timedOut ? (
          <>
            <span
              className="jw-spinner jw-spinner--dark"
              style={{ width: 32, height: 32, borderWidth: 3, marginBottom: 16 }}
            />
            <h3 className="clt-modal__title">{t('dashboard.documents.generatingTitle')}</h3>
            <p className="clt-modal__sub">{t('dashboard.documents.generatingBody')}</p>
          </>
        ) : (
          <>
            <h3 className="clt-modal__title">{t('dashboard.documents.generatingErrorTitle')}</h3>
            <p className="clt-modal__sub">{t('dashboard.documents.generatingErrorBody')}</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
              <button type="button" className="jw-btn jw-btn-outline jw-btn-sm" onClick={onDismiss}>
                {t('dashboard.documents.generatingContinue')}
              </button>
              <button type="button" className="jw-btn jw-btn-primary jw-btn-sm" onClick={handleRetry}>
                {t('dashboard.documents.generatingRetry')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
