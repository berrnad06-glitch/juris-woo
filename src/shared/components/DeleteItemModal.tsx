import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DeleteItemType, ItemDeletionSummary } from '../lib/adminItemDelete';

interface Props {
  itemType: DeleteItemType;
  itemLabel: string;
  itemKey: string; // used to reset the typed-confirmation field when the target changes
  summary: ItemDeletionSummary | null;
  summaryLoading: boolean;
  deleting: boolean;
  deleteError: string;
  onConfirm: () => void;
  onCancel: () => void;
}

const CONFIRM_WORD = 'DELETE';

// Admin's direct, one-click delete for a document or incorporation case —
// independent of the client/lawyer deletion-request flow (see
// admin/deletion-requests). Same confirmation-step pattern as
// DeleteAccountModal: always requires typing a fixed confirmation word
// (no natural unique string like an email exists for a document/case), and
// an extra acknowledgement checkbox when the summary flags real associated
// work (paid, signed, delivered).
export function DeleteItemModal({
  itemType,
  itemLabel,
  itemKey,
  summary,
  summaryLoading,
  deleting,
  deleteError,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  const [typedWord, setTypedWord] = useState('');
  const [ackImportant, setAckImportant] = useState(false);

  useEffect(() => {
    setTypedWord('');
    setAckImportant(false);
  }, [itemKey]);

  const wordMatches = typedWord.trim().toUpperCase() === CONFIRM_WORD;
  const important = summary?.important ?? false;
  const canConfirm = !!summary && wordMatches && (!important || ackImportant) && !deleting;

  return (
    <div className="adm-modal-overlay" onClick={onCancel}>
      <div className="adm-modal" onClick={e => e.stopPropagation()}>
        <h3 className="adm-modal__title">
          {t(itemType === 'document' ? 'admin.deleteItem.titleDocument' : 'admin.deleteItem.titleIncorporation')}
        </h3>

        {summaryLoading && <p className="adm-muted">{t('common.loading')}</p>}

        {summary && (
          <>
            <p className="adm-modal__body">{t('admin.deleteItem.intro', { label: itemLabel })}</p>
            <ul className="adm-delete-summary-list">
              <li>{t('admin.deleteItem.items.item')}</li>
              <li>{t('admin.deleteItem.items.partnerMandates', { count: summary.partnerMandatesCount })}</li>
            </ul>

            {important && (
              <div className="adm-delete-warning">
                <p className="adm-delete-warning__title">{t('admin.deleteItem.importantTitle')}</p>
                <ul>
                  {summary.reasons.map(reason => (
                    <li key={reason}>{t(`admin.deleteItem.reasons.${reason}`)}</li>
                  ))}
                </ul>
                <label className="adm-delete-warning__ack">
                  <input type="checkbox" checked={ackImportant} onChange={e => setAckImportant(e.target.checked)} />
                  {t('admin.deleteItem.importantAck')}
                </label>
              </div>
            )}

            <div className="adm-login-field">
              <label>{t('admin.deleteItem.typeWordLabel', { word: CONFIRM_WORD })}</label>
              <input
                className="adm-login-input"
                value={typedWord}
                onChange={e => setTypedWord(e.target.value)}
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
            {deleting ? t('admin.deleteItem.deleting') : t('admin.deleteItem.confirmButton')}
          </button>
        </div>
      </div>
    </div>
  );
}
