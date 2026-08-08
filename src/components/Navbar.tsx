import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { scrollToId } from "../hooks/useFadeUp";
import "../i18n";

const LINKS = [
  { label: "Documents", id: "documents" },
  { label: "Why JurisWoo", id: "why" },
  { label: "How it works", id: "how-it-works" },
  { label: "AI Form", id: "wizard" },
  { label: "International", id: "international" },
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

  // "International" stays last; Pricing sits between "How it works" and "International".
  const navItems = LINKS.slice(0, 4);
  const lastItem = LINKS[4]!;

  const hashLink = (l: { label: string; id: string }) => (
    <a
      key={l.id}
      href={`/#${l.id}`}
      onClick={(e) => {
        e.preventDefault();
        go(l.id);
      }}
    >
      {l.label}
    </a>
  );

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
            <span className="jw-brand-dot" />
            <span className="jw-brand-text">JurisWoo</span>
          </Link>

          <nav className="jw-nav-links">
            {navItems.map(hashLink)}
            <Link to="/pricing" activeProps={{ className: "active" }}>
              {t("nav.pricing")}
            </Link>
            {hashLink(lastItem)}
          </nav>

          <div className="jw-nav-actions">
            <Link className="jw-btn jw-btn-ghost" to="/login">
              Sign in
            </Link>
            <button className="jw-btn jw-btn-primary" onClick={() => go("wizard")}>
              Create a document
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
          {navItems.map((l) => (
            <button key={l.id} className="jw-btn jw-btn-outline" onClick={() => go(l.id)}>
              {l.label}
            </button>
          ))}
          <Link className="jw-btn jw-btn-outline" to="/pricing" onClick={() => setOpen(false)}>
            {t("nav.pricing")}
          </Link>
          <button className="jw-btn jw-btn-outline" onClick={() => go(lastItem.id)}>
            {lastItem.label}
          </button>
          <button className="jw-btn jw-btn-primary" onClick={() => go("wizard")}>
            Create a document
          </button>
        </div>
      </div>
    </header>
  );
}
