import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Eye, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";

export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="jw-auth-split">
      {/* Left brand panel */}
      <div className="jw-auth-panel">
        <Link to="/" className="jw-auth-panel__logo-link">
          <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="jw-auth-panel__logo" />
        </Link>
        <div className="jw-auth-panel__body">
          <h2 className="jw-auth-panel__heading">{t("auth.panel.heading")}</h2>
          <p className="jw-auth-panel__sub">{t("auth.panel.sub")}</p>
          <ul className="jw-auth-panel__features">
            <li>{t("auth.panel.f1")}</li>
            <li>{t("auth.panel.f2")}</li>
            <li>{t("auth.panel.f3")}</li>
          </ul>
        </div>
        <p className="jw-auth-panel__trust">{t("auth.panel.trust")}</p>
      </div>

      {/* Right form panel */}
      <div className="jw-auth-form-side">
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
      <div className="jw-pw-wrap">
        <input
          className="jw-input"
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
        <Check size={30} strokeWidth={3} />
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
