import { useTranslation } from 'react-i18next';
import type { JurisDocument } from '../../shared/types/document';

interface Props {
  doc: JurisDocument;
}

// Percentage matches the prototype's hardcoded step widths (JurisWoo_
// plateforme_prototype.html's `.progress div{width:68%}`) rather than a
// literal 1/3, 2/3 fraction.
function progressPct(doc: JurisDocument): number {
  if (doc.status === 'approved' || doc.status === 'rejected' || doc.status === 'delivered') return 100;
  return 68;
}

// Shared by the direct-entry route (/dashboard/verification/$id, reached via
// "Suivre"/Track on a My Documents row) and the sidebar's list route
// (/dashboard/verification), so both entry points render the exact same
// prototype-matching detail card.
export function VerificationDetail({ doc }: Props) {
  const { t } = useTranslation();
  const stepThreeDone = doc.status === 'approved' || doc.status === 'rejected' || doc.status === 'delivered';

  return (
    <div className="clt-verification-card">
      <h2>{doc.document_type} · {doc.jurisdiction}</h2>

      <div className="clt-verification-progress-track">
        <div className="clt-verification-progress-fill" style={{ width: `${progressPct(doc)}%` }} />
      </div>

      <div className="clt-verification-steps">
        <div>
          <span className="clt-verification-steps__label">{t('dashboard.verification.step1')}</span>
          <b>{t('dashboard.verification.completed')}</b>
        </div>
        <div>
          <span className="clt-verification-steps__label">{t('dashboard.verification.step2')}</span>
          <b>{t('dashboard.verification.completed')}</b>
        </div>
        <div>
          <span className="clt-verification-steps__label">{t('dashboard.verification.step3')}</span>
          <b>{stepThreeDone ? t('dashboard.verification.completed') : t('dashboard.verification.inProgress')}</b>
        </div>
      </div>

      <div className="jw-notice">
        <b>{t('dashboard.verification.nextStepTitle')}</b>
        {t('dashboard.verification.nextStepBody')}
      </div>

      <div className="clt-verification-actions">
        <button
          type="button"
          className="jw-btn jw-btn-outline"
          onClick={() => window.alert(t('dashboard.verification.messagingStub'))}
        >
          {t('dashboard.verification.viewExchanges')}
        </button>
        <button
          type="button"
          className="jw-btn jw-btn-primary"
          onClick={() => window.alert(t('dashboard.verification.previewStub'))}
        >
          {t('dashboard.verification.preview')}
        </button>
      </div>
    </div>
  );
}
