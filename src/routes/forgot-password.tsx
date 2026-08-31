import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AuthShell, SuccessPane, isValidEmail } from "../components/auth/AuthShell";
import { useAuth } from "../shared/context/AuthContext";
import "../i18n";

const title = "Forgot password — JurisWoo";
const description = "Reset the password for your JurisWoo account.";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { t } = useTranslation();
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setError(t("auth.errors.email"));
      return;
    }
    setError("");
    setLoading(true);
    const result = await requestPasswordReset(email);
    setLoading(false);
    if (!result.ok) {
      setError(t("auth.forgotPassword.failed"));
      return;
    }
    setDone(true);
  };

  if (done) {
    return (
      <AuthShell>
        <SuccessPane
          title={t("auth.forgotPassword.successTitle")}
          subtitle={t("auth.forgotPassword.successSubtitle")}
        />
        <p className="jw-auth-foot">
          <Link to="/login">{t("auth.forgotPassword.backToLogin")}</Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1 className="jw-auth-title">{t("auth.forgotPassword.title")}</h1>
      <p className="jw-auth-sub">{t("auth.forgotPassword.subtitle")}</p>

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
          {error && <div className="jw-field-error">{error}</div>}
        </div>

        <button className="jw-btn jw-btn-primary jw-btn-full" type="submit" disabled={loading}>
          {loading ? (
            <>
              <span className="jw-spinner" /> {t("auth.forgotPassword.loading")}
            </>
          ) : (
            t("auth.forgotPassword.submit")
          )}
        </button>

        <p className="jw-auth-foot">
          <Link to="/login">{t("auth.forgotPassword.backToLogin")}</Link>
        </p>
      </form>
    </AuthShell>
  );
}
