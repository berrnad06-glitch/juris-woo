import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import i18n, {
  applyDocumentDirection,
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  type LanguageCode,
} from '../../i18n';

export function LanguageSwitcher() {
  const { i18n: instance } = useTranslation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY) as LanguageCode | null;
    if (saved && saved !== instance.language && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
      void instance.changeLanguage(saved);
    } else {
      applyDocumentDirection(instance.language || DEFAULT_LANGUAGE);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeLanguage = (code: LanguageCode) => {
    void i18n.changeLanguage(code);
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
    setOpen(false);
  };

  const current = SUPPORTED_LANGUAGES.find((l) => l.code === instance.language) ?? SUPPORTED_LANGUAGES[0];

  return (
    <div className="jw-lang-switch">
      <button
        type="button"
        className="jw-lang-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Language"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="jw-lang-trigger__flag" aria-hidden="true">{current.flag}</span>
        <span>{current.short}</span>
      </button>

      {open && (
        <>
          <div className="jw-lang-backdrop" onClick={() => setOpen(false)} />
          <ul className="jw-lang-dropdown" role="listbox" aria-label="Language">
            {SUPPORTED_LANGUAGES.map((l) => (
              <li key={l.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={instance.language === l.code}
                  className={`jw-lang-option${instance.language === l.code ? ' on' : ''}`}
                  onClick={() => changeLanguage(l.code)}
                >
                  <span className="jw-lang-option__main">
                    <span className="jw-lang-option__flag" aria-hidden="true">{l.flag}</span>
                    <span className="jw-lang-option__label">{l.label}</span>
                  </span>
                  {instance.language === l.code && <Check size={14} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
