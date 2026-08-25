import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useClient } from '../../../client/context/ClientContext';
import { StatusBadge } from '../documents';

export const Route = createFileRoute('/dashboard/verification/')({
  component: VerificationListPage,
});

const IN_VERIFICATION: readonly string[] = ['submitted', 'pending_review', 'in_review', 'escalated'];

// Sidebar entry point — has no document context, so (unlike the "Suivre"/
// Track button on a specific My Documents row) it must ask which document
// first. This is just another door into the same VerificationDetail view at
// /dashboard/verification/$id — not a separate flow.
function VerificationListPage() {
  const { t } = useTranslation();
  const { documents } = useClient();
  const inVerification = documents.filter(d => IN_VERIFICATION.includes(d.status));

  return (
    <div className="clt-dashboard">
      <div className="clt-overview-head">
        <h1 className="jw-h2">{t('dashboard.verification.pageTitle')}</h1>
        <p className="jw-h2-sub">{t('dashboard.verification.pageSubtitle')}</p>
      </div>

      {inVerification.length === 0 ? (
        <div className="clt-empty">
          <div className="clt-empty__icon">✓</div>
          <p className="clt-empty__title">{t('dashboard.verification.emptyTitle')}</p>
          <p className="clt-empty__sub">{t('dashboard.verification.emptySubtitle')}</p>
        </div>
      ) : (
        <div className="clt-verification-list">
          {inVerification.map(doc => (
            <Link
              key={doc.id}
              to="/dashboard/verification/$id"
              params={{ id: doc.id }}
              className="clt-verification-list__item"
            >
              <div className="clt-doc-type">
                <strong>{doc.document_type}</strong>
                <span className="clt-doc-parties">{doc.jurisdiction}</span>
              </div>
              <StatusBadge status={doc.status} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
