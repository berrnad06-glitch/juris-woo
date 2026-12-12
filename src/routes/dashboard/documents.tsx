import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { Download, FileText, PlusCircle, ShieldCheck, Eye, Loader2, ExternalLink, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClient } from '../../client/context/ClientContext';
import { useClientAuth } from '../../shared/context/AuthContext';
import { supabase } from '../../lib/supabaseClient';
import { jurisDocumentFromRequestRow, type DocumentRequestRow } from '../../shared/lib/dbRows';
import type { DocStatus, DocumentClient, JurisDocument } from '../../shared/types/document';
import { downloadPDF, downloadDOCX } from '../../shared/utils/documentExport';
import { DocumentViewerModal } from '../../client/components/DocumentViewerModal';
import { GeneratingModal } from '../../client/components/GeneratingModal';
import { PaginationControls } from '../../shared/components/PaginationControls';
import { TableSkeleton } from '../../shared/components/TableSkeleton';
import { callCreateDocumentCheckout } from '../../shared/lib/documentCheckout';
import { requestDeletion } from '../../shared/lib/deletionRequests';
import {
  callListInvoices,
  formatInvoiceAmount,
  formatInvoiceDate,
  invoiceStatusClass,
  type Invoice,
} from '../../shared/lib/invoices';

const PAGE_SIZE = 20;

// Mirrors ClientContext's own REQUEST_COLUMNS — kept as a separate,
// page-owned query (with range()/count) rather than adding pagination
// params to ClientContext itself, since other consumers (dashboard home,
// the wizard, verification detail, GeneratingModal) still need this
// client's *entire* document set, not one page of it.
//
// Reads document_requests_client_view, not document_requests directly —
// see ClientContext.tsx's own copy of this comment (hide-document-until-
// delivered migration): the view nulls generated_draft while a document
// is anywhere in the review pipeline, and exposes
// professional_review_available as a flat column instead of the base
// table's document_catalog!catalog_id(...) embed.
const REQUEST_COLUMNS =
  'id, client_id, assigned_lawyer_id, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes, review_type, generated_draft, is_premium, status, created_at, updated_at, catalog_id, payment_status, review_requested_at, professional_review_available, price_paid_cents, stripe_payment_intent_id, delivered_at, vigilance_note, minor_revision_used, deletion_requested_at';

// R2: reads the `?checkout=success|cancelled&doc=<id>` query params
// create-document-checkout's success_url/cancel_url land on — same
// pattern as dashboard/billing.tsx's checkoutResultFromUrl.
function checkoutResultFromUrl(): 'success' | 'cancelled' | null {
  if (typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get('checkout');
  return v === 'success' || v === 'cancelled' ? v : null;
}

function checkoutDocIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('doc');
}

// Strips ?checkout=...&doc=... back to a clean /dashboard/documents URL —
// this is the "automatically navigate to My Documents" step once
// generation finishes (the redirect already lands here, so clearing the
// params is what closes out the post-payment flow).
function clearCheckoutParams() {
  window.history.replaceState({}, '', window.location.pathname);
}

export const Route = createFileRoute('/dashboard/documents')({
  component: DocumentsPage,
});

// Client-facing friendly labels for the unified DocStatus vocabulary — a
// display-layer mapping only, not a second status enum (see AUDIT.md Fix 5).
const STATUS_CONFIG: Record<DocStatus, { label: string; css: string; desc: string }> = {
  received: { label: 'dashboard.status.received', css: 'submitted', desc: 'Received, queued for generation.' },
  generating: { label: 'dashboard.status.generating', css: 'generating', desc: 'AI is drafting your document.' },
  generated: { label: 'dashboard.status.generated', css: 'generated', desc: 'Ready to view and download.' },
  // Phase 3: real document_requests rows start here regardless of
  // review_type — treated identically to pending_review below.
  submitted: { label: 'dashboard.status.submitted', css: 'submitted', desc: 'Received, queued for legal review.' },
  pending_review: { label: 'dashboard.status.pending_review', css: 'under-review', desc: 'Received, queued for legal review.' },
  in_review: { label: 'dashboard.status.in_review', css: 'under-review', desc: 'Our legal team is reviewing your document.' },
  escalated: { label: 'dashboard.status.escalated', css: 'specialist', desc: 'Escalated to a specialist lawyer.' },
  approved: { label: 'dashboard.status.approved', css: 'approved', desc: 'Approved — ready to download.' },
  rejected: { label: 'dashboard.status.rejected', css: 'rejected', desc: 'Could not be processed. See note.' },
  delivered: { label: 'dashboard.status.delivered', css: 'delivered', desc: 'Final document delivered.' },
  // R2: new payment-gated catalog flow.
  pending_payment: { label: 'dashboard.status.pending_payment', css: 'submitted', desc: 'Payment required to start generation.' },
  paid: { label: 'dashboard.status.paid', css: 'generating', desc: 'Payment confirmed — generating your document.' },
  // R3: professional-review entry path. Review is included free in the
  // document's price — requesting it just queues it for a lawyer.
  review_requested: { label: 'dashboard.status.review_requested', css: 'under-review', desc: 'Waiting for a lawyer to start the review.' },
};

export function StatusBadge({ status }: { status: DocStatus }) {
  const { t } = useTranslation();
  const cfg = STATUS_CONFIG[status];
  return (
    <span className={`clt-status clt-status--${cfg.css}`}>
      {t(cfg.label)}
    </span>
  );
}

type RowAction = 'open' | 'track' | 'resume_payment' | 'plain';

// Mirrors the prototype's own table: a document that has entered the
// review pipeline (requested review, or already under/past it — through
// approved/delivered) gets "Suivre"/Track for its *entire* remaining
// lifecycle, since /dashboard/verification/$id (VerificationDetail) is
// the only place the client can see who's reviewing it, the vigilance
// note once delivered, and request a minor revision — it used to switch
// to "Ouvrir" (view/download only, no Track link at all) the moment a
// document reached 'approved' or 'delivered', which silently made both
// the assigned-lawyer info and the minor-revision action unreachable
// (see the timeline-mapping fix prompt, points 3 and 5). review_type:
// 'none' docs that haven't been delivered yet, and any other unlisted
// status (e.g. rejected), fall back to the existing plain status text.
//
// R2: the new payment-gated catalog flow adds two more terminal-ish
// states outside that vocabulary — 'pending_payment' gets its own resume
// action (there's nothing to "track" until payment happens), and
// 'generated' (real, catalog-flow generation is complete, review not yet
// requested) opens/downloads. 'paid' has no review_type to key off of
// (new-flow documents leave it at its unused column default) so it falls
// through to the plain in-progress description below.
//
// R3 (simplified): 'review_requested' now tracks like the rest of the
// pipeline — review is included free, so there's no priced/accept/decline
// step to render here, just the same timeline every other in-review
// document gets.
function rowAction(doc: JurisDocument): RowAction {
  if (doc.status === 'pending_payment') return 'resume_payment';

  // review_type 'none' documents skip the lawyer pipeline entirely
  // (auto-delivered straight from 'submitted') — nothing to track, same
  // as before this fix.
  if (doc.review_type === 'none') {
    if (doc.status === 'approved' || doc.status === 'delivered' || doc.status === 'generated') return 'open';
    return 'plain';
  }

  if (doc.status === 'generated') return 'open';

  if (
    doc.status === 'review_requested' ||
    doc.status === 'in_review' ||
    doc.status === 'escalated' ||
    doc.status === 'approved' ||
    doc.status === 'delivered'
  ) {
    return 'track';
  }

  if (doc.status === 'paid') return 'plain';

  if (
    doc.status === 'received' ||
    doc.status === 'generating' ||
    doc.status === 'submitted' ||
    doc.status === 'pending_review' ||
    doc.review_type === 'extra_requested'
  ) {
    return 'track';
  }
  return 'plain';
}

// "Ouvrir" views the document (opens a read-only preview modal) — a
// separate action from the PDF/DOCX buttons next to it, which download a
// file rather than display one.
//
// The "Request professional review" button that used to live here is
// gone — review is now automatic (see the auto-review-submit logic in
// stripe-webhook's checkout.session.completed handler), so a document
// with professional review available never actually rests at 'generated'
// long enough for a client to see this row at all; it's already at
// 'review_requested' by the time the client's browser sees it.
function OpenAction({ doc }: { doc: JurisDocument }) {
  const { t } = useTranslation();
  const [viewing, setViewing] = useState(false);

  return (
    <div className="clt-doc-actions-group">
      <button
        type="button"
        className="jw-btn jw-btn-outline jw-btn-sm jw-btn-view clt-doc-action"
        onClick={() => setViewing(true)}
      >
        <Eye size={14} className="jw-btn-view__icon" aria-hidden="true" />
        <span>{t('dashboard.documents.open')}</span>
      </button>
      <DownloadButtons doc={doc} />
      {viewing && <DocumentViewerModal doc={doc} onClose={() => setViewing(false)} />}
    </div>
  );
}

// R2: lets a client resume/retry checkout for a document still sitting
// at 'pending_payment' — e.g. they abandoned the first Stripe Checkout
// session (closed the tab, hit cancel). Calls the same edge function the
// wizard calls right after submit.
export function ResumePaymentAction({
  doc,
  onDeleted,
}: {
  doc: JurisDocument;
  onDeleted?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { refetchDocuments } = useClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [promoCode, setPromoCode] = useState('');

  async function handleResume() {
    setPending(true);
    setError('');
    const result = await callCreateDocumentCheckout(doc.id, promoCode.trim());
    if (!result.ok) {
      setError(result.message);
      setPending(false);
      return;
    }
    window.location.href = result.url;
  }

  async function handleDelete() {
    setDeleting(true);
    setError('');
    const { error: dbError } = await supabase
      .from('document_requests')
      .delete()
      .eq('id', doc.id);

    if (dbError) {
      setError(dbError.message || t('dashboard.documents.deleteError'));
      setDeleting(false);
      return;
    }

    setConfirmOpen(false);
    setDeleting(false);
    onDeleted?.(doc.id);
    void refetchDocuments();
  }

  return (
    <div className="clt-doc-actions-group">
      <input
        type="text"
        className="jw-input"
        aria-label="Code promo"
        placeholder="Code promo"
        autoComplete="off"
        value={promoCode}
        onChange={(e) => setPromoCode(e.target.value)}
        disabled={pending || deleting}
        style={{ maxWidth: 130, padding: '4px 8px', fontSize: 13 }}
      />
      <button
        type="button"
        className="jw-btn jw-btn-primary jw-btn-sm"
        onClick={handleResume}
        disabled={pending || deleting}
      >
        {pending ? '…' : t('dashboard.documents.resumePayment')}
      </button>

      <button
        type="button"
        className="jw-btn jw-btn-outline jw-btn-sm clt-doc-action"
        onClick={() => setConfirmOpen(true)}
        disabled={pending || deleting}
        title={t('dashboard.documents.deletePending')}
        aria-label={t('dashboard.documents.deletePending')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          color: '#ef4444',
          borderColor: 'rgba(239, 68, 68, 0.35)',
        }}
      >
        <Trash2 size={13} aria-hidden="true" />
        <span>{t('dashboard.documents.deletePending')}</span>
      </button>

      {error && <div className="clt-status-desc" style={{ color: '#ef4444' }}>{error}</div>}

      {confirmOpen && (
        <div className="clt-modal-overlay" onClick={() => !deleting && setConfirmOpen(false)}>
          <div className="clt-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="clt-modal__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    background: 'rgba(239, 68, 68, 0.12)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ef4444',
                    flexShrink: 0,
                  }}
                >
                  <Trash2 size={17} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="clt-modal__title" style={{ fontSize: 16 }}>
                    {t('dashboard.documents.deleteConfirmTitle')}
                  </h3>
                  <span className="clt-modal__sub">{doc.document_type}</span>
                </div>
              </div>
              <button
                type="button"
                className="clt-modal__close"
                onClick={() => !deleting && setConfirmOpen(false)}
                aria-label={t('dashboard.documents.close')}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: 13.5, color: 'var(--jw-sub, #475569)', lineHeight: 1.55, margin: '14px 0 20px' }}>
              {t('dashboard.documents.deleteConfirmDesc')}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="jw-btn jw-btn-outline jw-btn-sm"
                onClick={() => setConfirmOpen(false)}
                disabled={deleting}
              >
                {t('dashboard.documents.cancel')}
              </button>
              <button
                type="button"
                className="jw-btn jw-btn-primary jw-btn-sm"
                onClick={handleDelete}
                disabled={deleting}
                style={{ background: '#ef4444', borderColor: '#ef4444', color: '#ffffff' }}
              >
                {deleting ? (
                  <>
                    <Loader2 size={13} className="jw-btn-spinner" aria-hidden="true" />
                    <span>{t('dashboard.documents.deleting')}</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={13} aria-hidden="true" />
                    <span>{t('dashboard.documents.deleteConfirmBtn')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Once a document has any real work on it (past pending_payment), the
// client can no longer delete it outright — they request it, and admin
// approves (real delete) or rejects (item returns to normal). Shown
// alongside whatever the row's normal action already is (Open/Track/
// plain status text), not replacing it.
function RequestDeletionAction({ doc, onRequested }: { doc: JurisDocument; onRequested: (id: string) => void }) {
  const { t } = useTranslation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');

  async function handleRequest() {
    setRequesting(true);
    setError('');
    const result = await requestDeletion('document', doc.id);
    setRequesting(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setConfirmOpen(false);
    onRequested(doc.id);
  }

  return (
    <>
      <button
        type="button"
        className="jw-btn jw-btn-outline jw-btn-sm clt-doc-action"
        onClick={() => setConfirmOpen(true)}
        title={t('dashboard.documents.requestDeletion')}
        aria-label={t('dashboard.documents.requestDeletion')}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.35)' }}
      >
        <Trash2 size={13} aria-hidden="true" />
        <span>{t('dashboard.documents.requestDeletion')}</span>
      </button>

      {confirmOpen && (
        <div className="clt-modal-overlay" onClick={() => !requesting && setConfirmOpen(false)}>
          <div className="clt-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="clt-modal__header">
              <div>
                <h3 className="clt-modal__title" style={{ fontSize: 16 }}>{t('dashboard.documents.requestDeletionConfirmTitle')}</h3>
                <span className="clt-modal__sub">{doc.document_type}</span>
              </div>
              <button
                type="button"
                className="clt-modal__close"
                onClick={() => !requesting && setConfirmOpen(false)}
                aria-label={t('dashboard.documents.close')}
              >
                ✕
              </button>
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--jw-sub, #475569)', lineHeight: 1.55, margin: '14px 0 20px' }}>
              {t('dashboard.documents.requestDeletionConfirmDesc')}
            </p>
            {error && <div className="clt-status-desc" style={{ color: '#ef4444', marginBottom: 12 }}>{error}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="jw-btn jw-btn-outline jw-btn-sm" onClick={() => setConfirmOpen(false)} disabled={requesting}>
                {t('dashboard.documents.cancel')}
              </button>
              <button
                type="button"
                className="jw-btn jw-btn-primary jw-btn-sm"
                onClick={handleRequest}
                disabled={requesting}
                style={{ background: '#ef4444', borderColor: '#ef4444', color: '#ffffff' }}
              >
                {requesting ? (
                  <>
                    <Loader2 size={13} className="jw-btn-spinner" aria-hidden="true" />
                    <span>{t('dashboard.documents.requesting')}</span>
                  </>
                ) : (
                  <span>{t('dashboard.documents.requestDeletionConfirmBtn')}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function DownloadButtons({ doc }: { doc: JurisDocument }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState<'pdf' | 'docx' | null>(null);

  function handlePDF() {
    setLoading('pdf');
    try {
      downloadPDF(doc);
    } finally {
      setLoading(null);
    }
  }

  async function handleDOCX() {
    setLoading('docx');
    try {
      await downloadDOCX(doc);
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="clt-doc-actions" aria-label="Download document">
      <button
        type="button"
        className="jw-btn jw-btn-primary jw-btn-sm jw-btn-download jw-btn-download--pdf clt-doc-action"
        aria-label={t('dashboard.documents.download')}
        onClick={handlePDF}
        disabled={loading !== null}
      >
        {loading === 'pdf' ? (
          <Loader2 size={14} className="jw-btn-spinner" aria-hidden="true" />
        ) : (
          <Download size={14} className="jw-btn-download__icon" aria-hidden="true" />
        )}
        <span>PDF</span>
      </button>
      <button
        type="button"
        className="jw-btn jw-btn-outline jw-btn-sm jw-btn-download jw-btn-download--docx clt-doc-action"
        aria-label="Download DOCX"
        onClick={handleDOCX}
        disabled={loading !== null}
      >
        {loading === 'docx' ? (
          <Loader2 size={14} className="jw-btn-spinner" aria-hidden="true" />
        ) : (
          <Download size={14} className="jw-btn-download__icon" aria-hidden="true" />
        )}
        <span>DOCX</span>
      </button>
    </div>
  );
}

// Relocated from the now-hidden Billing page — same real Stripe-backed
// `list-invoices` call, formatting, and Download/View buttons, just
// surfaced at the bottom of My Documents instead so the user doesn't lose
// access to their payment history.
function InvoiceHistory() {
  const { t } = useTranslation();
  const { user } = useClientAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!user?.id) {
        setLoading(false);
        return;
      }
      const res = await callListInvoices();
      if (!cancelled) {
        if (res.ok) setInvoices(res.invoices);
        setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [user?.id]);

  if (loading) {
    return (
      <section className="clt-section" style={{ marginTop: 40 }}>
        <h2 className="clt-section-title" style={{ marginBottom: 16 }}>{t('dashboard.billing.invoices')}</h2>
        <TableSkeleton columns={['text', 'text', 'text', 'badge', 'buttons']} />
      </section>
    );
  }

  if (invoices.length === 0) return null;

  return (
    <section className="clt-section" style={{ marginTop: 40 }}>
      <h2 className="clt-section-title" style={{ marginBottom: 16 }}>{t('dashboard.billing.invoices')}</h2>
      <div className="clt-table-wrap">
        <table className="clt-table clt-table--cards">
          <thead>
            <tr>
              <th>Invoice</th>
              <th>Date</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map(inv => (
              <tr key={inv.id}>
                <td data-label="Invoice">
                  <strong>{inv.number ?? inv.id.slice(0, 12)}</strong>
                </td>
                <td data-label="Date">{formatInvoiceDate(inv.created)}</td>
                <td data-label="Amount"><strong>{formatInvoiceAmount(inv.amountPaid, inv.currency)}</strong></td>
                <td data-label="Status">
                  <span className={`clt-status ${invoiceStatusClass(inv.status)}`}>
                    {inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
                  </span>
                </td>
                <td data-label="Actions" className="clt-table__actions-cell">
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {inv.invoicePdf && (
                      <button
                        type="button"
                        className="jw-btn jw-btn-outline jw-btn-sm jw-btn-download"
                        style={{ fontSize: 12 }}
                        onClick={() => window.open(inv.invoicePdf!, '_blank', 'noopener,noreferrer')}
                      >
                        <Download size={13} className="jw-btn-download__icon" aria-hidden="true" />
                        <span>Download</span>
                      </button>
                    )}
                    {inv.hostedInvoiceUrl && (
                      <button
                        type="button"
                        className="jw-btn jw-btn-outline jw-btn-sm jw-btn-view"
                        style={{ fontSize: 12 }}
                        onClick={() => window.open(inv.hostedInvoiceUrl!, '_blank', 'noopener,noreferrer')}
                      >
                        <ExternalLink size={13} className="jw-btn-view__icon" aria-hidden="true" />
                        <span>View</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DocumentsPage() {
  const { t } = useTranslation();
  const { user } = useClientAuth();
  const navigate = useNavigate();
  const [checkoutResult] = useState(checkoutResultFromUrl);
  const [checkoutDocId] = useState(checkoutDocIdFromUrl);
  const [showGenerating, setShowGenerating] = useState(checkoutResult === 'success' && !!checkoutDocId);

  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<JurisDocument[]>([]);
  const [total, setTotal] = useState(0);
  const [rowsLoading, setRowsLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setRows([]);
      setTotal(0);
      setRowsLoading(false);
      return;
    }
    let cancelled = false;
    setRowsLoading(true);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    supabase
      .from('document_requests_client_view')
      .select(REQUEST_COLUMNS, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to)
      .then(({ data, error, count }) => {
        if (cancelled) return;
        if (error || !data) {
          setRows([]);
        } else {
          const client: DocumentClient = {
            id: user.id,
            name: user.name,
            email: user.email,
            plan: user.plan,
            docs_used_standard: user.docs_used_standard,
            docs_quota_standard: user.docs_quota_standard,
            docs_used_premium: user.docs_used_premium,
            docs_quota_premium: user.docs_quota_premium,
          };
          setRows((data as unknown as DocumentRequestRow[]).map(row => jurisDocumentFromRequestRow(row, client)));
        }
        setTotal(count ?? 0);
        setRowsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, page]);

  return (
    <div className="clt-dashboard">
      {showGenerating && checkoutDocId && (
        <GeneratingModal
          documentId={checkoutDocId}
          onGenerated={() => {
            // Straight to the Track page, not "My Documents" — the client
            // should immediately see the document has entered verification
            // (or, for a document with no review available, that it's
            // ready) without navigating there themselves.
            setShowGenerating(false);
            void navigate({ to: '/dashboard/verification/$id', params: { id: checkoutDocId } });
          }}
          onDismiss={() => {
            setShowGenerating(false);
            clearCheckoutParams();
          }}
        />
      )}

      <section className="clt-section">
        <div className="clt-section-header">
          <h2 className="clt-section-title">
            <FileText size={18} className="clt-section-title-icon" aria-hidden="true" />
            <span>{t('dashboard.documents.title')}</span>
          </h2>
          <Link to="/dashboard/new" className="jw-btn jw-btn-primary jw-btn-sm">
            <PlusCircle size={15} aria-hidden="true" />
            <span>{t('dashboard.documents.newRequest')}</span>
          </Link>
        </div>

        {checkoutResult === 'cancelled' && (
          <div className="clt-status-desc" style={{ marginBottom: 16 }}>
            {t('dashboard.documents.checkoutCancelled')}
          </div>
        )}

        {!rowsLoading && rows.length === 0 ? (
          <div className="clt-empty">
            <div className="clt-empty__icon">
              <FileText size={28} aria-hidden="true" />
            </div>
            <p className="clt-empty__title">{t('dashboard.documents.empty')}</p>
            <p className="clt-empty__sub">{t('dashboard.documents.emptySubtitle')}</p>
            <Link to="/dashboard/new" className="jw-btn jw-btn-primary jw-btn-sm" style={{ marginTop: 18 }}>
              <PlusCircle size={15} aria-hidden="true" />
              <span>{t('dashboard.documents.newRequest')}</span>
            </Link>
          </div>
        ) : (
          <div className="clt-table-wrap">
            <table className="clt-table clt-table--cards">
              <thead>
                <tr>
                  <th>{t('dashboard.documents.type')}</th>
                  <th>{t('dashboard.documents.jurisdiction')}</th>
                  <th>{t('dashboard.documents.language')}</th>
                  <th>{t('dashboard.documents.submitted')}</th>
                  <th>{t('dashboard.documents.status')}</th>
                  <th>{t('dashboard.documents.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {rowsLoading && rows.length === 0 && (
                  <TableSkeleton columns={['stacked', 'text', 'text', 'text', 'badge', 'buttons']} />
                )}
                {rows.map(doc => {
                  return (
                    <tr key={doc.id}>
                      <td data-label={t('dashboard.documents.type')}>
                        <div className="clt-doc-type-wrap">
                          <div className="clt-doc-icon">
                            <FileText size={16} aria-hidden="true" />
                          </div>
                          <div className="clt-doc-type">
                            <strong>{doc.document_type}</strong>
                            <span className="clt-doc-parties">
                              {doc.parties.party_a}
                              {doc.parties.party_b ? ` · ${doc.parties.party_b}` : ''}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td data-label={t('dashboard.documents.jurisdiction')}>{doc.jurisdiction}</td>
                      <td data-label={t('dashboard.documents.language')}>{doc.language}</td>
                      <td data-label={t('dashboard.documents.submitted')}>{new Date(doc.created_at).toLocaleDateString()}</td>
                      <td data-label={t('dashboard.documents.status')}>
                        <div className="clt-status-cell">
                          <StatusBadge status={doc.status} />
                        </div>
                      </td>
                      <td data-label={t('dashboard.documents.actions')} className="clt-table__actions-cell">
                        {doc.deletion_requested_at ? (
                          <span className="clt-status-desc" style={{ color: '#b45309' }}>
                            {t('dashboard.documents.deletionPending')}
                          </span>
                        ) : (
                          <div className="clt-doc-actions-group">
                            {(() => {
                              switch (rowAction(doc)) {
                                case 'open':
                                  return <OpenAction doc={doc} />;
                                case 'resume_payment':
                                  return (
                                    <ResumePaymentAction
                                      doc={doc}
                                      onDeleted={(deletedId) => {
                                        setRows((prev) => prev.filter((r) => r.id !== deletedId));
                                        setTotal((prev) => Math.max(0, prev - 1));
                                      }}
                                    />
                                  );
                                case 'track':
                                  return (
                                    <div className="clt-doc-actions-group">
                                      <Link
                                        to="/dashboard/verification/$id"
                                        params={{ id: doc.id }}
                                        className="clt-track-btn"
                                      >
                                        <ShieldCheck size={14} aria-hidden="true" />
                                        <span>{t('dashboard.documents.track')}</span>
                                      </Link>
                                      {/* Same downloadable gate VerificationDetail itself uses
                                          (isDelivered) — 'delivered' is the only status among the
                                          'track' set where the file is actually final. Lets the
                                          client grab PDF/DOCX straight from this row instead of
                                          being forced to open Track first just for the file. */}
                                      {doc.status === 'delivered' && doc.generated_draft && (
                                        <DownloadButtons doc={doc} />
                                      )}
                                    </div>
                                  );
                                default:
                                  return <span className="clt-status-desc">{STATUS_CONFIG[doc.status].desc}</span>;
                              }
                            })()}
                            {doc.status !== 'pending_payment' && (
                              <RequestDeletionAction
                                doc={doc}
                                onRequested={(id) => {
                                  setRows((prev) => prev.map((r) => (r.id === id ? { ...r, deletion_requested_at: new Date().toISOString() } : r)));
                                }}
                              />
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <PaginationControls page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} variant="client" />
          </div>
        )}
      </section>

      <InvoiceHistory />
    </div>
  );
}
