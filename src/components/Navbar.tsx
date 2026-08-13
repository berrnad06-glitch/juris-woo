import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { scrollToId } from "../hooks/useFadeUp";
import i18n, {
  applyDocumentDirection,
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  type LanguageCode,
} from "../i18n";

function LanguageSwitcher() {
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
          className={`jw-lang-pill${instance.language === l.code ? " on" : ""}`}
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

const LINKS: { key: string; id: string; route?: string }[] = [
  { key: "nav.documents", id: "documents" },
  { key: "nav.why", id: "why" },
  { key: "nav.how", id: "how-it-works" },
  { key: "nav.aiForm", id: "wizard" },
  { key: "nav.pricing", id: "pricing", route: "/pricing" },
  { key: "nav.international", id: "international" },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { t } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const onHome = pathname === "/";

  const go = (id: string) => {
    setOpen(false);
    if (onHome) scrollToId(id);
    else window.location.assign(`/#${id}`);
  };

  const navItems = LINKS.slice(0, 5);
  const lastItem = LINKS[5]!;

  const hashLink = (l: { key: string; id: string; route?: string }) => {
    if (l.route) {
      return (
        <Link key={l.id} to={l.route}>
          {t(l.key)}
        </Link>
      );
    }
    return (
      <a
        key={l.id}
        href={`/#${l.id}`}
        onClick={(e) => {
          e.preventDefault();
          go(l.id);
        }}
      >
        {t(l.key)}
      </a>
    );
  };

  return (
    <header className="jw-nav">
      <div className="jw-container">
        <div className="jw-nav-inner">
          <Link
            className="jw-brand"
            to="/"
            onClick={() => {
              if (onHome) window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="jw-nav-logo-img" />
          </Link>

          <nav className="jw-nav-links">
            {navItems.map(hashLink)}
            {hashLink(lastItem)}
          </nav>

          <div className="jw-nav-actions">
            <LanguageSwitcher />
            <Link className="jw-btn jw-btn-ghost" to="/login">
              {t("nav.signIn")}
            </Link>
            <button className="jw-btn jw-btn-primary" onClick={() => go("wizard")}>
              {t("nav.createDocument")}
            </button>
          </div>

          <button
            className={`jw-burger${open ? " open" : ""}`}
            aria-label="Toggle menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <span />
          </button>
        </div>
      </div>

      <div className="jw-container">
        <div className={`jw-mobile-menu${open ? " open" : ""}`}>
          {navItems.map((l) =>
            l.route ? (
              <Link
                key={l.id}
                className="jw-btn jw-btn-outline"
                to={l.route}
                onClick={() => setOpen(false)}
              >
                {t(l.key)}
              </Link>
            ) : (
              <button key={l.id} className="jw-btn jw-btn-outline" onClick={() => go(l.id)}>
                {t(l.key)}
              </button>
            ),
          )}
          <button className="jw-btn jw-btn-outline" onClick={() => go(lastItem.id)}>
            {t(lastItem.key)}
          </button>
          <Link className="jw-btn jw-btn-ghost" to="/login" onClick={() => setOpen(false)}>
            {t("nav.signIn")}
          </Link>
          <button className="jw-btn jw-btn-primary" onClick={() => go("wizard")}>
            {t("nav.createDocument")}
          </button>
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
