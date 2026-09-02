import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, ChevronRight, CheckCircle2 } from 'lucide-react';
import { useClient } from '../../../client/context/ClientContext';
import { StatusBadge } from '../documents';

export const Route = createFileRoute('/dashboard/verification/')({
  component: VerificationListPage,
});

const IN_VERIFICATION: readonly string[] = ['submitted', 'pending_review', 'in_review', 'escalated'];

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
          <div className="clt-empty__icon">
            <CheckCircle2 size={28} aria-hidden="true" />
          </div>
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
              <div className="clt-verification-list__left">
                <div className="clt-verification-list__icon">
                  <ShieldCheck size={20} aria-hidden="true" />
                </div>
                <div className="clt-doc-type">
                  <strong>{doc.document_type}</strong>
                  <span className="clt-doc-parties">
                    {doc.jurisdiction} {doc.parties.party_a ? `· ${doc.parties.party_a}` : ''}
                  </span>
                </div>
              </div>
              <div className="clt-verification-list__right">
                <StatusBadge status={doc.status} />
                <ChevronRight size={18} className="clt-verification-list__arrow" aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

