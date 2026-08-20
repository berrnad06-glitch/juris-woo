import { useTranslation } from 'react-i18next';
import type { JurisDocument } from '../../shared/types/document';

interface Props {
  doc: JurisDocument;
  onClose: () => void;
}

// "Ouvrir"/Open — views the document's content. Distinct from the PDF/DOCX
// buttons next to it, which download a file rather than display one.
export function DocumentViewerModal({ doc, onClose }: Props) {
  const { t } = useTranslation();

  return (
    <div className="clt-modal-overlay" onClick={onClose}>
      <div className="clt-modal clt-modal--wide" onClick={(e) => e.stopPropagation()}>
        <div className="clt-modal__header">
          <div>
            <h3 className="clt-modal__title">{doc.document_type}</h3>
            <span className="clt-modal__sub">
              {doc.jurisdiction} · {new Date(doc.created_at).toLocaleDateString()}
            </span>
          </div>
          <button
            type="button"
            className="clt-modal__close"
            onClick={onClose}
            aria-label={t('dashboard.documents.close')}
          >
            ✕
          </button>
        </div>

        <pre className="clt-doc-preview">
          {doc.generated_draft || t('dashboard.documents.noDraft')}
        </pre>
      </div>
    </div>
  );
}
