import { useEffect, useState } from 'react';
import { loadSignWellSdk } from '../lib/signwellEmbed';

const CONTAINER_ID = 'partner-mandate-signwell-iframe';

const SDK_LOAD_ERROR_MESSAGE =
  "Unable to load the signing tool. This may be caused by an ad-blocker or network issue.";

interface PartnerMandateSigningModalProps {
  signingUrl: string;
  title: string;
  onClose: () => void;
  onCompleted: () => void;
}

// Shared modal for both sides of the Admin<->Partner Mandate 2-signer
// flow — the admin uses it right after assigning a lawyer (signs
// immediately, in-session), the lawyer uses it from their own portal once
// it's their turn (mandate status 'partner_pending').
export function PartnerMandateSigningModal({ signingUrl, title, onClose, onCompleted }: PartnerMandateSigningModalProps) {
  const [loadError, setLoadError] = useState(false);
  // Bumped on retry to force the effect below to run again — loadSignWellSdk
  // itself is cached (see its own module), so a retry is cheap.
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    loadSignWellSdk()
      .then(() => {
        if (cancelled || !window.SignWellEmbed) return;
        const widget = new window.SignWellEmbed({
          url: signingUrl,
          containerId: CONTAINER_ID,
          events: {
            completed: () => {
              if (cancelled) return;
              onCompleted();
            },
          },
        });
        widget.open();
        const iframe = document.querySelector<HTMLIFrameElement>(`#${CONTAINER_ID} iframe`);
        if (iframe) {
          iframe.style.width = '100%';
          iframe.style.height = '650px';
          iframe.style.border = 'none';
        }
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signingUrl, retryToken]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(10, 28, 48, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 16,
      }}
    >
      <div style={{ maxWidth: 720, width: '100%', background: '#fff', borderRadius: 8, padding: 20, maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{ background: 'none', border: 'none', fontSize: 22, lineHeight: 1, cursor: 'pointer' }}
          >
            ×
          </button>
        </div>
        {loadError ? (
          <div style={{ minHeight: 650, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center', padding: 24 }}>
            <p style={{ margin: 0, color: '#4a5568', maxWidth: 420 }}>{SDK_LOAD_ERROR_MESSAGE}</p>
            <button
              type="button"
              className="adm-btn adm-btn--primary"
              onClick={() => setRetryToken(token => token + 1)}
            >
              Retry
            </button>
          </div>
        ) : (
          <div id={CONTAINER_ID} style={{ minHeight: 650, width: '100%' }} />
        )}
      </div>
    </div>
  );
}
