import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./locales/en.json";
import fr from "./locales/fr.json";
import es from "./locales/es.json";
import ar from "./locales/ar.json";
import it from "./locales/it.json";
import tr from "./locales/tr.json";
import ru from "./locales/ru.json";

export const SUPPORTED_LANGUAGES = [
  { code: "ar", label: "العربية", short: "AR", flag: "🇸🇦" },
  { code: "en", label: "English", short: "EN", flag: "🇬🇧" },
  { code: "fr", label: "Français", short: "FR", flag: "🇫🇷" },
  { code: "es", label: "Español", short: "ES", flag: "🇪🇸" },
  { code: "it", label: "Italiano", short: "IT", flag: "🇮🇹" },
  { code: "tr", label: "Türkçe", short: "TR", flag: "🇹🇷" },
  { code: "ru", label: "Русский", short: "RU", flag: "🇷🇺" },
] as const;

export type LanguageCode = (typeof SUPPORTED_LANGUAGES)[number]["code"];

const RTL_LANGUAGES = new Set<LanguageCode>(["ar"]);

export const LANGUAGE_STORAGE_KEY = "jw-lang";
export const DEFAULT_LANGUAGE: LanguageCode = "fr";

export function applyDocumentDirection(lng: string) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lng;
  document.documentElement.dir = RTL_LANGUAGES.has(lng as LanguageCode) ? "rtl" : "ltr";
}

function getSavedLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY) as LanguageCode | null;
    if (saved && SUPPORTED_LANGUAGES.some(l => l.code === saved)) return saved;
  } catch {}
  return DEFAULT_LANGUAGE;
}

if (!i18n.isInitialized) {
  const initialLang = getSavedLanguage();

  void i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      fr: { translation: fr },
      es: { translation: es },
      ar: { translation: ar },
      it: { translation: it },
      tr: { translation: tr },
      ru: { translation: ru },
    },
    lng: initialLang,
    fallbackLng: DEFAULT_LANGUAGE,
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  });

  i18n.on("languageChanged", (lng) => {
    applyDocumentDirection(lng);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lng);
    } catch {}
  });
} else {
  // HMR path: refresh all bundles so newly added keys are picked up without a server restart
  i18n.addResourceBundle("en", "translation", en, true, true);
  i18n.addResourceBundle("fr", "translation", fr, true, true);
  i18n.addResourceBundle("es", "translation", es, true, true);
  i18n.addResourceBundle("ar", "translation", ar, true, true);
  i18n.addResourceBundle("it", "translation", it, true, true);
  i18n.addResourceBundle("tr", "translation", tr, true, true);
  i18n.addResourceBundle("ru", "translation", ru, true, true);
}

export default i18n;
