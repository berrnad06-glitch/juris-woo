import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useClient } from '../../../client/context/ClientContext';
import { VerificationDetail } from '../../../client/components/VerificationDetail';

export const Route = createFileRoute('/dashboard/verification/$id')({
  component: VerificationDetailPage,
});

// Direct-entry route — reached via "Suivre"/Track on a specific My Documents
// row, which already knows the document id, so it goes straight here with
// no picker/list step in between (that's what the sidebar's list route at
// /dashboard/verification is for).
function VerificationDetailPage() {
  const { t } = useTranslation();
  const { id } = Route.useParams();
  const { documents } = useClient();
  const doc = documents.find(d => d.id === id);

  return (
    <div className="clt-dashboard">
      <div className="clt-overview-head">
        <h1 className="jw-h2">{t('dashboard.verification.pageTitle')}</h1>
        <p className="jw-h2-sub">{t('dashboard.verification.pageSubtitle')}</p>
      </div>

      <Link to="/dashboard/verification" className="jw-btn-text">
        {t('dashboard.verification.backToList')}
      </Link>

      {doc ? (
        <VerificationDetail doc={doc} />
      ) : (
        <div className="clt-empty">
          <div className="clt-empty__icon">✓</div>
          <p className="clt-empty__title">{t('dashboard.verification.notFound')}</p>
        </div>
      )}
    </div>
  );
}
