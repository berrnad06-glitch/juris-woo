import { type ReactNode } from "react";
import { Check, Eye, EyeOff, Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "../../shared/components/LanguageSwitcher";
import { WP_LINKS } from "../../constants/wpLinks";
import "./authMaquette.css";

// Connexion / inscription au visuel de la maquette « JurisWoo espace client »
// (client, 2026-12-12) : panneau marine à gauche, carte du formulaire à droite.
// Les formulaires eux-mêmes (login, signup, mot de passe) ne changent pas.
export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const countries = t("auth.mk.c", { returnObjects: true }) as unknown;
  return (
    <div className="jwm-auth">
      <div className="jwm-lp">
        <span className="jwm-pill">{t("auth.mk.pill")}</span>
        <h1>
          {t("auth.mk.h1a")}
          <em>{t("auth.mk.h1b")}</em>.
        </h1>
        <p className="jwm-lead">{t("auth.mk.lead")}</p>
        <div className="jwm-lsteps">
          <div>
            <i>1</i>
            <p>
              <b>{t("auth.mk.s1")}</b>
              <span>{t("auth.panel.f3_desc")}</span>
            </p>
          </div>
          <div>
            <i>2</i>
            <p>
              <b>{t("auth.mk.s2")}</b>
              <span>{t("auth.mk.s2d")}</span>
            </p>
          </div>
        </div>
        <small>{t("auth.mk.countries")}</small>
        <div className="jwm-chips">
          {(Array.isArray(countries) ? (countries as string[]) : []).map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        <div className="jwm-lbox">
          <b>{t("auth.mk.prot")}</b>
          {t("auth.mk.protd")}
        </div>
      </div>

      <div className="jwm-lr">
        <div className="jwm-bar2">
          <a href={WP_LINKS.home} className="jwm-back">
            ← {t("auth.mk.back")}
          </a>
          <LanguageSwitcher />
        </div>
        <div className="jw-auth-card">{children}</div>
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
