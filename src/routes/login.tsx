import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Mail, LogIn, ArrowRight } from "lucide-react";
import { AuthShell, PasswordField, isValidEmail } from "../components/auth/AuthShell";
import { useAuth } from "../shared/context/AuthContext";
import { roleHomePath } from "../shared/types/auth";
import "../i18n";

const title = "Sign in — JurisWoo";
const description = "Sign in to your JurisWoo account to access your client, reviewer, or admin workspace.";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!isValidEmail(email)) next.email = t("auth.errors.email");
    if (password.length < 8) next.password = t("auth.errors.password");
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    const result = await login(email, password);
    setLoading(false);
    if (!result.ok) {
      setFormError(t("auth.errors.invalidCredentials"));
      return;
    }
    void navigate({ to: roleHomePath(result.role) });
  };

  return (
    <AuthShell>
      <div className="jw-auth-card__header">
        <h1 className="jw-auth-title">{t("auth.login.title")}</h1>
        <p className="jw-auth-sub">{t("auth.login.subtitle")}</p>
      </div>

      <form className="jw-auth-form" onSubmit={submit} noValidate>
        <div className="jw-field">
          <label className="jw-label">{t("auth.fields.email")}</label>
          <div className="jw-input-icon-wrap">
            <div className="jw-input-icon">
              <Mail size={16} aria-hidden="true" />
            </div>
            <input
              className="jw-input jw-input--with-icon"
              type="email"
              autoComplete="email"
              placeholder={t("auth.fields.emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {errors.email && <div className="jw-field-error">{errors.email}</div>}
        </div>

        <PasswordField
          label={t("auth.fields.password")}
          placeholder={t("auth.fields.passwordPlaceholder")}
          value={password}
          onChange={setPassword}
          error={errors.password}
          visible={showPw}
          onToggle={() => setShowPw((v) => !v)}
          autoComplete="current-password"
        />

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -4 }}>
          <button
            type="button"
            className="jw-auth-link"
            onClick={() => void navigate({ to: "/forgot-password" })}
          >
            {t("auth.login.forgot")}
          </button>
        </div>

        {formError && <div className="jw-auth-error">{formError}</div>}

        <button className="jw-btn jw-btn-primary jw-btn-full" type="submit" disabled={loading}>
          {loading ? (
            <>
              <span className="jw-spinner" /> {t("auth.login.loading")}
            </>
          ) : (
            <>
              <LogIn size={16} aria-hidden="true" />
              <span>{t("auth.login.submit")}</span>
            </>
          )}
        </button>

        <div className="jw-auth-divider">{t("auth.login.or")}</div>

        <Link to="/signup" className="jw-btn jw-btn-outline jw-btn-full jw-auth-create-btn">
          <span>{t("auth.login.createAccount")}</span>
          <ArrowRight size={14} className="jw-auth-create-btn__icon" aria-hidden="true" />
        </Link>

        <p className="jw-auth-foot">
          <Link to="/apply-lawyer" className="jw-auth-foot__link">
            {t("auth.login.applyAsLawyer")}
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

