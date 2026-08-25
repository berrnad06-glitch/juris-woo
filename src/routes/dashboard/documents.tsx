import { createFileRoute, Link } from '@tanstack/react-router';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClient } from '../../client/context/ClientContext';
import type { DocStatus, JurisDocument } from '../../shared/types/document';
import { downloadPDF, downloadDOCX } from '../../shared/utils/documentExport';
import { DocumentViewerModal } from '../../client/components/DocumentViewerModal';

export const Route = createFileRoute('/dashboard/documents')({
  component: DocumentsPage,
});

// Client-facing friendly labels for the unified DocStatus vocabulary — a
// display-layer mapping only, not a second status enum (see AUDIT.md Fix 5).
const STATUS_CONFIG: Record<DocStatus, { label: string; css: string; desc: string }> = {
  received:       { label: 'dashboard.status.received',       css: 'submitted',     desc: 'Received, queued for generation.' },
  generating:     { label: 'dashboard.status.generating',      css: 'generating',    desc: 'AI is drafting your document.' },
  generated:      { label: 'dashboard.status.generated',       css: 'generated',     desc: 'Technical generation complete.' },
  // Phase 3: real document_requests rows start here regardless of
  // review_type — treated identically to pending_review below.
  submitted:      { label: 'dashboard.status.submitted',       css: 'submitted',     desc: 'Received, queued for legal review.' },
  pending_review: { label: 'dashboard.status.pending_review',  css: 'under-review',  desc: 'Received, queued for legal review.' },
  in_review:      { label: 'dashboard.status.in_review',       css: 'under-review',  desc: 'Our legal team is reviewing your document.' },
  escalated:      { label: 'dashboard.status.escalated',       css: 'specialist',    desc: 'Escalated to a specialist lawyer.' },
  approved:       { label: 'dashboard.status.approved',        css: 'approved',      desc: 'Approved — ready to download.' },
  rejected:       { label: 'dashboard.status.rejected',        css: 'rejected',      desc: 'Could not be processed. See note.' },
  delivered:      { label: 'dashboard.status.delivered',       css: 'delivered',     desc: 'Final document delivered.' },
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

type RowAction = 'open' | 'track' | 'plain';

// Mirrors the prototype's own table: approved/delivered rows get "Ouvrir",
// documents still moving through generation/review (or flagged
// extra_requested) get "Suivre", and review_type:'none' docs that haven't
// been delivered yet have nothing to track (see AUDIT_3.md's superseding
// note) — those, and any other unlisted status (e.g. rejected), fall back
// to the existing plain status text.
function rowAction(doc: JurisDocument): RowAction {
  if (doc.status === 'approved' || doc.status === 'delivered') return 'open';
  if (doc.review_type === 'none') return 'plain';
  if (
    doc.status === 'received' ||
    doc.status === 'generating' ||
    doc.status === 'submitted' ||
    doc.status === 'pending_review' ||
    doc.status === 'in_review' ||
    doc.status === 'escalated' ||
    doc.review_type === 'extra_requested'
  ) {
    return 'track';
  }
  return 'plain';
}

// "Ouvrir" views the document (opens a read-only preview modal) — a
// separate action from the PDF/DOCX buttons next to it, which download a
// file rather than display one.
function OpenAction({ doc }: { doc: JurisDocument }) {
  const { t } = useTranslation();
  const [viewing, setViewing] = useState(false);

  return (
    <div className="clt-doc-actions-group">
      <button type="button" className="jw-btn jw-btn-outline jw-btn-sm" onClick={() => setViewing(true)}>
        {t('dashboard.documents.open')}
      </button>
      <DownloadButtons doc={doc} />
      {viewing && <DocumentViewerModal doc={doc} onClose={() => setViewing(false)} />}
    </div>
  );
}

function DownloadButtons({ doc }: { doc: JurisDocument }) {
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
        className="jw-btn jw-btn-primary jw-btn-sm jw-btn-download clt-doc-action"
        aria-label={t('dashboard.documents.download')}
        onClick={handlePDF}
        disabled={loading !== null}
      >
        <Download size={14} aria-hidden="true" />
        <span>{loading === 'pdf' ? '…' : 'PDF'}</span>
      </button>
      <button
        type="button"
        className="jw-btn jw-btn-outline jw-btn-sm jw-btn-download clt-doc-action"
        aria-label="Download DOCX"
        onClick={handleDOCX}
        disabled={loading !== null}
      >
        <Download size={14} aria-hidden="true" />
        <span>{loading === 'docx' ? '…' : 'DOCX'}</span>
      </button>
    </div>
  );
}

function DocumentsPage() {
  const { t } = useTranslation();
  const { documents } = useClient();

  return (
    <div className="clt-dashboard">
      <section className="clt-section">
        <div className="clt-section-header">
          <h2 className="clt-section-title">{t('dashboard.documents.title')}</h2>
          <Link to="/dashboard/new" className="jw-btn jw-btn-primary jw-btn-sm">
            + {t('dashboard.documents.newRequest')}
          </Link>
        </div>

        {documents.length === 0 ? (
          <div className="clt-empty">
            <div className="clt-empty__icon">📄</div>
            <p className="clt-empty__title">{t('dashboard.documents.empty')}</p>
            <p className="clt-empty__sub">{t('dashboard.documents.emptySubtitle')}</p>
            <Link to="/dashboard/new" className="jw-btn jw-btn-primary jw-btn-sm" style={{ marginTop: 16 }}>
              {t('dashboard.documents.newRequest')}
            </Link>
          </div>
        ) : (
          <div className="clt-table-wrap">
            <table className="clt-table">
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
                {documents.map(doc => {
                  return (
                    <tr key={doc.id}>
                      <td>
                        <div className="clt-doc-type">
                          <strong>{doc.document_type}</strong>
                          <span className="clt-doc-parties">
                            {doc.parties.party_a}
                            {doc.parties.party_b ? ` · ${doc.parties.party_b}` : ''}
                          </span>
                        </div>
                      </td>
                      <td>{doc.jurisdiction}</td>
                      <td>{doc.language}</td>
                      <td>{new Date(doc.created_at).toLocaleDateString()}</td>
                      <td>
                        <div className="clt-status-cell">
                          <StatusBadge status={doc.status} />
                        </div>
                      </td>
                      <td>
                        {(() => {
                          switch (rowAction(doc)) {
                            case 'open':
                              return <OpenAction doc={doc} />;
                            case 'track':
                              return (
                                <Link
                                  to="/dashboard/verification/$id"
                                  params={{ id: doc.id }}
                                  className="clt-track-btn"
                                >
                                  {t('dashboard.documents.track')}
                                </Link>
                              );
                            default:
                              return <span className="clt-status-desc">{STATUS_CONFIG[doc.status].desc}</span>;
                          }
                        })()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
