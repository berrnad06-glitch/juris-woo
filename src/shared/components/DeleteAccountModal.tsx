import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AccountDeletionSummary, DeleteAccountType } from '../lib/adminDeleteAccount';

interface Props {
  accountType: DeleteAccountType;
  accountEmail: string;
  summary: AccountDeletionSummary | null;
  summaryLoading: boolean;
  summaryError: string;
  deleting: boolean;
  deleteError: string;
  onConfirm: () => void;
  onCancel: () => void;
}

// Confirmation step for the real hard-delete action (see
// supabase/functions/admin-delete-account). Distinct from ConfirmModal —
// this always requires typing the account's exact email to enable the
// delete button, and adds a second explicit acknowledgement checkbox when
// the summary flags the account as having real associated work (an active
// subscription, a signed mandate, a paid/delivered case, etc.).
export function DeleteAccountModal({
  accountType,
  accountEmail,
  summary,
  summaryLoading,
  summaryError,
  deleting,
  deleteError,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  const [typedEmail, setTypedEmail] = useState('');
  const [ackImportant, setAckImportant] = useState(false);

  useEffect(() => {
    setTypedEmail('');
    setAckImportant(false);
  }, [accountEmail]);

  const emailMatches = typedEmail.trim().toLowerCase() === accountEmail.trim().toLowerCase();
  const important = summary?.important ?? false;
  const canConfirm = !!summary && emailMatches && (!important || ackImportant) && !deleting;

  return (
    <div className="adm-modal-overlay" onClick={onCancel}>
      <div className="adm-modal" onClick={e => e.stopPropagation()}>
        <h3 className="adm-modal__title">
          {t(accountType === 'client' ? 'admin.deleteAccount.titleClient' : 'admin.deleteAccount.titleLawyer')}
        </h3>

        {summaryLoading && <p className="adm-muted">{t('common.loading')}</p>}
        {summaryError && <p className="adm-login-error">{summaryError}</p>}

        {summary && (
          <>
            <p className="adm-modal__body">
              {t('admin.deleteAccount.intro', { name: summary.name, email: summary.email })}
            </p>
            <ul className="adm-delete-summary-list">
              {accountType === 'client' ? (
                <>
                  <li>{t('admin.deleteAccount.items.documents', { count: summary.documentsCount })}</li>
                  <li>{t('admin.deleteAccount.items.incorporations', { count: summary.incorporationCount })}</li>
                  <li>
                    {summary.monitoringSubscriptionStatus
                      ? t('admin.deleteAccount.items.monitoringWithStatus', {
                          status: t(`dashboard.monitoring.status.${summary.monitoringSubscriptionStatus}`),
                        })
                      : t('admin.deleteAccount.items.monitoringNone')}
                  </li>
                  <li>{t('admin.deleteAccount.items.partnerMandates', { count: summary.partnerMandatesCount })}</li>
                </>
              ) : (
                <>
                  <li>{t('admin.deleteAccount.items.assignedDocuments', { count: summary.documentsCount })}</li>
                  <li>{t('admin.deleteAccount.items.assignedIncorporations', { count: summary.incorporationCount })}</li>
                  <li>{t('admin.deleteAccount.items.partnerMandates', { count: summary.partnerMandatesCount })}</li>
                </>
              )}
            </ul>

            {important && (
              <div className="adm-delete-warning">
                <p className="adm-delete-warning__title">{t('admin.deleteAccount.importantTitle')}</p>
                <ul>
                  {summary.reasons.map(reason => (
                    <li key={reason}>{t(`admin.deleteAccount.reasons.${reason}`)}</li>
                  ))}
                </ul>
                <label className="adm-delete-warning__ack">
                  <input type="checkbox" checked={ackImportant} onChange={e => setAckImportant(e.target.checked)} />
                  {t('admin.deleteAccount.importantAck')}
                </label>
              </div>
            )}

            <div className="adm-login-field">
              <label>{t('admin.deleteAccount.typeEmailLabel', { email: summary.email })}</label>
              <input
                className="adm-login-input"
                value={typedEmail}
                onChange={e => setTypedEmail(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </>
        )}

        {deleteError && <p className="adm-login-error">{deleteError}</p>}

        <div className="adm-modal__actions">
          <button className="adm-btn adm-btn--ghost" onClick={onCancel} disabled={deleting}>
            {t('common.cancel')}
          </button>
          <button className="adm-btn adm-btn--danger" onClick={onConfirm} disabled={!canConfirm}>
            {deleting ? t('admin.deleteAccount.deleting') : t('admin.deleteAccount.confirmButton')}
          </button>
        </div>
      </div>
    </div>
  );
}
