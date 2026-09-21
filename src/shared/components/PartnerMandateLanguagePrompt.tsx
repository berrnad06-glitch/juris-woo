import type { PartnerMandateLanguage } from '../lib/partnerMandate';

interface PartnerMandateLanguagePromptProps {
  onSelect: (lang: PartnerMandateLanguage) => void;
  onCancel: () => void;
}

// Shown right after an admin assigns a lawyer to a case/document, before
// the Admin<->Partner Mandate is actually generated — a genuine
// per-generation choice (lawyers may be English-speaking), not a fixed
// account setting. Kept deliberately minimal: two buttons, no persisted
// preference.
export function PartnerMandateLanguagePrompt({ onSelect, onCancel }: PartnerMandateLanguagePromptProps) {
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
      <div style={{ maxWidth: 380, width: '100%', background: '#fff', borderRadius: 8, padding: 24 }}>
        <h3 style={{ margin: '0 0 6px' }}>Mandate language</h3>
        <p className="adm-muted" style={{ margin: '0 0 18px' }}>
          Choose the language to generate the Partner Mandate in for this signing.
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="adm-btn adm-btn--primary"
            style={{ flex: 1 }}
            onClick={() => onSelect('fr')}
          >
            Français
          </button>
          <button
            type="button"
            className="adm-btn adm-btn--primary"
            style={{ flex: 1 }}
            onClick={() => onSelect('en')}
          >
            English
          </button>
        </div>
        <button
          type="button"
          className="adm-btn adm-btn--ghost"
          style={{ width: '100%', marginTop: 10 }}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
