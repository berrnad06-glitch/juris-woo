import { useTranslation } from 'react-i18next';
import { Download, X } from 'lucide-react';

interface Props {
  fileName: string;
  previewUrl: string;
  downloadUrl: string;
  downloadLabel: string;
  unsupportedMessage: string;
  onClose: () => void;
}

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg']);

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx === -1 ? '' : fileName.slice(idx + 1).toLowerCase();
}

// Generic inline document preview — PDF via the browser's native viewer in
// an iframe, images via <img>, anything else falls back to a message (the
// Download action in the footer still works for unsupported types). Reused
// wherever an app screen needs to preview a private-bucket file without a
// download detour; keep it presentation-only, no fetching/signing logic —
// callers pass already-resolved signed URLs.
export function DocumentPreviewModal({
  fileName,
  previewUrl,
  downloadUrl,
  downloadLabel,
  unsupportedMessage,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const ext = getExtension(fileName);
  const isPdf = ext === 'pdf';
  const isImage = IMAGE_EXTENSIONS.has(ext);

  return (
    <div className="adm-modal-overlay" onClick={onClose}>
      <div className="adm-modal adm-modal--doc-preview" onClick={e => e.stopPropagation()}>
        <div className="adm-doc-preview__header">
          <span className="adm-doc-preview__filename">{fileName}</span>
          <button type="button" className="adm-modal__close" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="adm-doc-preview__body">
          {isPdf ? (
            <iframe src={previewUrl} title={fileName} className="adm-doc-preview__frame" />
          ) : isImage ? (
            <img src={previewUrl} alt={fileName} className="adm-doc-preview__image" />
          ) : (
            <div className="adm-doc-preview__unsupported">
              <p>{unsupportedMessage}</p>
            </div>
          )}
        </div>

        <div className="adm-modal__actions">
          <a className="adm-btn adm-btn--primary" href={downloadUrl}>
            <Download size={14} aria-hidden="true" />
            <span>{downloadLabel}</span>
          </a>
        </div>
      </div>
    </div>
  );
}
