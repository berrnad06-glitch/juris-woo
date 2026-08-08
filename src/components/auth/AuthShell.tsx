import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Eye, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";

export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="jw jw-auth">
      <div className="jw-blob jw-blob-r" aria-hidden="true" />
      <div className="jw-blob jw-blob-l" aria-hidden="true" />
      <div className="jw-auth-card">
        <Link to="/" className="jw-auth-brand">
          <span className="jw-brand-dot" />
          <span className="jw-brand-text">{t("auth.brand")}</span>
        </Link>
        {children}
      </div>
    </div>
  );
}

export function PasswordField({
  label,
  value,
  onChange,
  error,
  visible,
  onToggle,
  autoComplete,
}: {
  label: string;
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

export function passwordScore(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(score, 4);
}
