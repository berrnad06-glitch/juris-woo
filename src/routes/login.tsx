import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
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

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!isValidEmail(email)) next.email = t("auth.errors.email");
    if (password.length < 8) next.password = t("auth.errors.password");
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    window.setTimeout(() => {
      setLoading(false);
      const result = login(email, password);
      if (!result.ok) {
        setFormError(t("auth.errors.invalidCredentials"));
        return;
      }
      void navigate({ to: roleHomePath(result.role) });
    }, 1200);
  };

  return (
    <AuthShell>
      <h1 className="jw-auth-title">{t("auth.login.title")}</h1>
      <p className="jw-auth-sub">{t("auth.login.subtitle")}</p>

      <form className="jw-auth-form" onSubmit={submit} noValidate>
        <div className="jw-field">
          <label className="jw-label">{t("auth.fields.email")}</label>
          <input
            className="jw-input"
            type="email"
            autoComplete="email"
            placeholder={t("auth.fields.emailPlaceholder")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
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

        <button type="button" className="jw-auth-link">
          {t("auth.login.forgot")}
        </button>

        <button className="jw-btn jw-btn-primary jw-btn-full" type="submit" disabled={loading}>
          {loading ? (
            <>
              <span className="jw-spinner" /> {t("auth.login.loading")}
            </>
          ) : (
            t("auth.login.submit")
          )}
        </button>

        {formError && <div className="jw-auth-error">{formError}</div>}

        <div className="jw-auth-divider">{t("auth.login.or")}</div>

        <Link to="/signup" className="jw-btn jw-btn-outline jw-btn-full">
          {t("auth.login.createAccount")}
        </Link>
      </form>

      {/* <div className="jw-auth-demo">
        <span className="jw-auth-demo__label">Demo accounts</span>
        <div className="jw-auth-demo__rows">
          <span>sophie@alphacorp.fr — Client@123 (client)</span>
          <span>c.fontaine@juriswoo.com — Reviewer@123 (lawyer)</span>
          <span>admin@juriswoo.com — Password@123 (admin)</span>
        </div>
      </div> */}
    </AuthShell>
  );
}
