import { createFileRoute, Link } from '@tanstack/react-router';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClient } from '../../client/context/ClientContext';
import { useClientAuth } from '../../client/context/ClientAuthContext';
import type { DocStatus, JurisDocument } from '../../shared/types/document';
import { downloadPDF, downloadDOCX } from '../../shared/utils/documentExport';

export const Route = createFileRoute('/dashboard/')({
  component: DashboardIndex,
});

// Client-facing friendly labels for the unified DocStatus vocabulary — a
// display-layer mapping only, not a second status enum (see AUDIT.md Fix 5).
const STATUS_CONFIG: Record<DocStatus, { label: string; css: string; desc: string }> = {
  received:       { label: 'dashboard.status.received',       css: 'submitted',     desc: 'Received, queued for generation.' },
  generating:     { label: 'dashboard.status.generating',      css: 'generating',    desc: 'AI is drafting your document.' },
  pending_review: { label: 'dashboard.status.pending_review',  css: 'under-review',  desc: 'Received, queued for legal review.' },
  in_review:      { label: 'dashboard.status.in_review',       css: 'under-review',  desc: 'Our legal team is reviewing your document.' },
  escalated:      { label: 'dashboard.status.escalated',       css: 'specialist',    desc: 'Escalated to a specialist lawyer.' },
  approved:       { label: 'dashboard.status.approved',        css: 'approved',      desc: 'Approved — ready to download.' },
  rejected:       { label: 'dashboard.status.rejected',        css: 'rejected',      desc: 'Could not be processed. See note.' },
  delivered:      { label: 'dashboard.status.delivered',       css: 'delivered',     desc: 'Final document delivered.' },
};

function StatusBadge({ status }: { status: DocStatus }) {
  const { t } = useTranslation();
  const cfg = STATUS_CONFIG[status];
  return (
    <span className={`clt-status clt-status--${cfg.css}`}>
      {t(cfg.label)}
    </span>
  );
}

function QuotaBar({ used, total }: { used: number; total: number }) {
  const pct = total > 0 ? Math.min((used / total) * 100, 100) : 0;
  const isHigh = pct >= 80;
  return (
    <div className="clt-quota-bar-track">
      <div
        className={`clt-quota-bar-fill${isHigh ? ' high' : ''}`}
        style={{ width: `${pct}%` }}
      />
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

function DashboardIndex() {
  const { t } = useTranslation();
  const { documents } = useClient();
  const { user } = useClientAuth();

  const underReview = documents.filter(d =>
    d.status === 'pending_review' || d.status === 'in_review' || d.status === 'escalated' || d.status === 'generating' || d.status === 'received'
  ).length;
  const approved = documents.filter(d => d.status === 'approved' || d.status === 'delivered').length;
  const rejected = documents.filter(d => d.status === 'rejected').length;

  const canDownload = (status: DocStatus) =>
    status === 'approved' || status === 'delivered';

  return (
    <div className="clt-dashboard">
      {/* Quota */}
      {user && (
        <section className="clt-quota-section">
          <h2 className="clt-section-title">{t('dashboard.quota.title')}</h2>
          <div className="clt-quota-grid">
            <div className="clt-quota-card">
              <div className="clt-quota-card__header">
                <span className="clt-quota-card__label">{t('dashboard.quota.standard')}</span>
                <span className="clt-quota-card__count">
                  {user.docs_used_standard} {t('dashboard.quota.of')} {user.docs_quota_standard}
                </span>
              </div>
              <QuotaBar used={user.docs_used_standard} total={user.docs_quota_standard} />
              <span className="clt-quota-card__sub">
                {user.docs_quota_standard - user.docs_used_standard} remaining
              </span>
            </div>

            <div className="clt-quota-card">
              <div className="clt-quota-card__header">
                <span className="clt-quota-card__label">{t('dashboard.quota.premium')}</span>
                <span className="clt-quota-card__count">
                  {user.docs_used_premium} {t('dashboard.quota.of')} {user.docs_quota_premium}
                </span>
              </div>
              <QuotaBar used={user.docs_used_premium} total={user.docs_quota_premium} />
              <span className="clt-quota-card__sub">
                {user.docs_quota_premium - user.docs_used_premium} remaining
              </span>
            </div>

            <div className="clt-quota-card clt-quota-card--plan">
              <span className="clt-quota-card__plan-tag">{user.plan}</span>
              <span className="clt-quota-card__plan-label">Current plan</span>
              <Link to="/pricing" className="clt-quota-card__plan-link">
                Upgrade →
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Stats */}
      <div className="clt-stats-grid">
        <div className="clt-stat-card">
          <span className="clt-stat-card__value">{documents.length}</span>
          <span className="clt-stat-card__label">{t('dashboard.stats.total')}</span>
        </div>
        <div className="clt-stat-card clt-stat-card--review">
          <span className="clt-stat-card__value">{underReview}</span>
          <span className="clt-stat-card__label">{t('dashboard.stats.underReview')}</span>
        </div>
        <div className="clt-stat-card clt-stat-card--approved">
          <span className="clt-stat-card__value">{approved}</span>
          <span className="clt-stat-card__label">{t('dashboard.stats.approved')}</span>
        </div>
        <div className="clt-stat-card clt-stat-card--rejected">
          <span className="clt-stat-card__value">{rejected}</span>
          <span className="clt-stat-card__label">{t('dashboard.stats.rejected')}</span>
        </div>
      </div>

      {/* Documents table */}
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
                  const cfg = STATUS_CONFIG[doc.status];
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
                          {doc.review_notes && (doc.status === 'rejected' || doc.status === 'escalated') && (
                            <span className="clt-status-note" title={doc.review_notes}>ⓘ</span>
                          )}
                        </div>
                      </td>
                      <td>
                        {canDownload(doc.status)
                          ? <DownloadButtons doc={doc} />
                          : <span className="clt-status-desc">{cfg.desc}</span>
                        }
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
