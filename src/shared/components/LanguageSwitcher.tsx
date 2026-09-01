import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import i18n, {
  applyDocumentDirection,
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  type LanguageCode,
} from '../../i18n';

export function LanguageSwitcher() {
  const { i18n: instance } = useTranslation();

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
  };

  return (
    <div className="jw-lang-switch" role="group" aria-label="Language">
      {SUPPORTED_LANGUAGES.map((l) => (
        <button
          key={l.code}
          type="button"
          className={`jw-lang-pill${instance.language === l.code ? ' on' : ''}`}
          aria-pressed={instance.language === l.code}
          title={l.label}
          onClick={() => changeLanguage(l.code)}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}
