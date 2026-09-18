import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Check,
  Eye,
  EyeOff,
  Sparkles,
  ShieldCheck,
  Zap,
  Globe2,
  Building2,
  Search,
  Star,
  ArrowLeft,
  Lock,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "../../shared/components/LanguageSwitcher";
import { WP_LINKS, isFromWordpress } from "../../constants/wpLinks";

// Client's reference (juriswoo-login.html) list of active jurisdictions —
// deliberately its own list rather than the homepage's Hero/International
// tags (those are stale: missing Turkey, which is an active incorporation
// country, and don't include Monaco). GB/UK dropped per the reference —
// flagged for client confirmation since it's not an active jurisdiction.
const AUTH_PANEL_COUNTRIES: { name: string; flag: string }[] = [
  { name: "France", flag: "🇫🇷" },
  { name: "Spain", flag: "🇪🇸" },
  { name: "Italy", flag: "🇮🇹" },
  { name: "Algeria", flag: "🇩🇿" },
  { name: "UAE", flag: "🇦🇪" },
  { name: "USA", flag: "🇺🇸" },
  { name: "Monaco", flag: "🇲🇨" },
  { name: "Turkey", flag: "🇹🇷" },
];

export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  // Read after mount, not during render: this is SSR-rendered, and the
  // server has no window/location to detect the ?from=wp referral. Doing
  // it as a post-mount state update (rather than a hydration-time branch)
  // avoids the "won't be patched up" hydration-mismatch trap React 18+
  // has for attributes that differ between server and client output.
  const [fromWordpress, setFromWordpress] = useState(false);
  useEffect(() => {
    setFromWordpress(isFromWordpress());
  }, []);
  return (
    <div className="jw-auth-split">
      {/* Left brand showcase panel */}
      <div className="jw-auth-panel">
        <div className="jw-auth-panel__header">
          <Link to="/" className="jw-auth-panel__logo-link">
            <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="jw-auth-panel__logo" />
            <div className="jw-auth-panel__brand-text">
              <span className="jw-auth-panel__brand-name">JurisWoo</span>
              <span className="jw-auth-panel__brand-tag">Legaltech</span>
            </div>
          </Link>
        </div>

        <div className="jw-auth-panel__body">
          <div className="jw-auth-panel__badge">
            <Sparkles size={13} aria-hidden="true" />
            <span>{t("auth.panel.badge", "Anticipate · Develop · Secure")}</span>
          </div>

          <h2 className="jw-auth-panel__heading">{t("auth.panel.heading")}</h2>
          <p className="jw-auth-panel__sub">{t("auth.panel.sub")}</p>

          <ul className="jw-auth-panel__features">
            <li>
              <div className="jw-auth-panel__feat-icon">
                <Zap size={16} aria-hidden="true" />
              </div>
              <div className="jw-auth-panel__feat-text">
                <strong>{t("auth.panel.f1_title")}</strong>
                <span>{t("auth.panel.f1_desc")}</span>
              </div>
            </li>
            <li>
              <div className="jw-auth-panel__feat-icon">
                <Search size={16} aria-hidden="true" />
              </div>
              <div className="jw-auth-panel__feat-text">
                <strong>{t("auth.panel.f2_title")}</strong>
                <span>{t("auth.panel.f2_desc")}</span>
              </div>
            </li>
            <li>
              <div className="jw-auth-panel__feat-icon">
                <Building2 size={16} aria-hidden="true" />
              </div>
              <div className="jw-auth-panel__feat-text">
                <strong>{t("auth.panel.f3_title")}</strong>
                <span>{t("auth.panel.f3_desc")}</span>
              </div>
            </li>
            <li>
              <div className="jw-auth-panel__feat-icon">
                <ShieldCheck size={16} aria-hidden="true" />
              </div>
              <div className="jw-auth-panel__feat-text">
                <strong>{t("auth.panel.f4_title")}</strong>
                <span>{t("auth.panel.f4_desc")}</span>
              </div>
            </li>
            <li>
              <div className="jw-auth-panel__feat-icon">
                <Globe2 size={16} aria-hidden="true" />
              </div>
              <div className="jw-auth-panel__feat-text">
                <strong>{t("auth.panel.f5_title")}</strong>
                <span>{t("auth.panel.f5_desc")}</span>
              </div>
            </li>
          </ul>

          <div className="jw-auth-panel__countries" aria-label="Countries covered">
            {AUTH_PANEL_COUNTRIES.map((c) => (
              <span className="jw-auth-panel__country-tag" key={c.name}>
                <span aria-hidden="true">{c.flag}</span> {c.name}
              </span>
            ))}
          </div>

          {/* Live floating preview badge */}
          <div className="jw-auth-preview-badge">
            <div className="jw-auth-preview-badge__status">
              <span className="jw-auth-preview-badge__pulse" />
              <span>{t("auth.panel.protectionTitle")}</span>
            </div>
            <p className="jw-auth-preview-badge__text">
              {t("auth.panel.protectionDesc")}
            </p>
          </div>
        </div>

        <div className="jw-auth-panel__footer">
          <div className="jw-auth-panel__stars">
            {[0, 1, 2, 3, 4].map((i) => (
              <Star key={i} size={14} fill="#f59e0b" color="#f59e0b" />
            ))}
            <span>{t("auth.panel.rating")}</span>
          </div>
        </div>
      </div>

      {/* Right form panel */}
      <div className="jw-auth-form-side">
        <div className="jw-auth-top-nav">
          {fromWordpress ? (
            <a href={WP_LINKS.home} className="jw-auth-back-btn">
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back to site</span>
            </a>
          ) : (
            <Link to="/" className="jw-auth-back-btn">
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back to site</span>
            </Link>
          )}
          <LanguageSwitcher />
        </div>

        <div className="jw-auth-card">
          {children}
        </div>
      </div>
    </div>
  );
}

export function PasswordField({
  label,
  placeholder,
  value,
  onChange,
  error,
  visible,
  onToggle,
  autoComplete,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | undefined;
  visible: boolean;
  onToggle: () => void;
  autoComplete?: string | undefined;
}) {
  const { t } = useTranslation();
  return (
    <div className="jw-field">
      <label className="jw-label">{label}</label>
      <div className="jw-input-icon-wrap jw-pw-wrap">
        <div className="jw-input-icon">
          <Lock size={16} aria-hidden="true" />
        </div>
        <input
          className="jw-input jw-input--with-icon"
          type={visible ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="jw-pw-toggle"
          onClick={onToggle}
          aria-label={visible ? t("auth.fields.hidePassword") : t("auth.fields.showPassword")}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {error && <div className="jw-field-error">{error}</div>}
    </div>
  );
}

export function SuccessPane({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="jw-auth-done">
      <div className="jw-auth-done-icon">
        <Check size={32} strokeWidth={3} />
      </div>
      <div className="jw-auth-title">{title}</div>
      <p className="jw-auth-sub" style={{ marginBottom: 0 }}>
        {subtitle}
      </p>
    </div>
  );
}

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export function passwordCriteria(pw: string) {
  return {
    length8: pw.length >= 8,
    length12: pw.length >= 12,
    mixedCase: /[A-Z]/.test(pw) && /[a-z]/.test(pw),
    numberAndSymbol: /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw),
  };
}

export function passwordScore(pw: string) {
  const c = passwordCriteria(pw);
  return [c.length8, c.length12, c.mixedCase, c.numberAndSymbol].filter(Boolean).length;
}
