import { createFileRoute, useRouter } from '@tanstack/react-router';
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
  const router = useRouter();

  // Real history-based back, not a hardcoded destination — this page is
  // reached from more than one place (a My Documents row, the sidebar's
  // /dashboard/verification list, straight after "Request professional
  // review"), and always landing on the fixed list regardless of origin
  // was the bug. Falls back to My Documents only if there's genuinely no
  // in-app history to go back to (e.g. a bookmarked/direct page load).
  function handleBack() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.history.back();
    } else {
      void router.navigate({ to: '/dashboard/documents' });
    }
  }

  return (
    <div className="clt-dashboard">
      <div className="clt-overview-head">
        <h1 className="jw-h2">{t('dashboard.verification.pageTitle')}</h1>
        <p className="jw-h2-sub">{t('dashboard.verification.pageSubtitle')}</p>
      </div>

      <button type="button" className="jw-btn-text" onClick={handleBack}>
        {t('dashboard.verification.backToList')}
      </button>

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
