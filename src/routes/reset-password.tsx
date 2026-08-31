import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  AuthShell,
  PasswordField,
  SuccessPane,
  passwordCriteria,
  passwordScore,
} from "../components/auth/AuthShell";
import { useAuth } from "../shared/context/AuthContext";
import { supabase } from "../lib/supabaseClient";
import "../i18n";

const title = "Reset password — JurisWoo";
const description = "Set a new password for your JurisWoo account.";

const STRENGTH_COLORS = ["#dc2626", "#f97316", "#eab308", "#22b388"];

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { t } = useTranslation();
  const { confirmPasswordReset } = useAuth();

  // The recovery link lands here with tokens in the URL hash; supabase-js
  // exchanges them for a session automatically (detectSessionInUrl) and
  // fires PASSWORD_RECOVERY. Until that resolves — or fails, e.g. an
  // expired/already-used link — there's no session to call updateUser
  // against, so the form stays gated behind this check.
  const [ready, setReady] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const readyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const markReady = () => {
      readyRef.current = true;
      setReady(true);
    };
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session) markReady();
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === "PASSWORD_RECOVERY" && session) markReady();
    });
    const timer = window.setTimeout(() => {
      if (!cancelled && !readyRef.current) setInvalid(true);
    }, 3000);
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const score = passwordScore(password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (password.length < 8) next.password = t("auth.errors.password");
    if (confirm !== password) next.confirm = t("auth.errors.confirmPassword");
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    const result = await confirmPasswordReset(password);
    setLoading(false);
    if (!result.ok) {
      setFormError(
        result.reason === "weak_password" ? t("auth.errors.password") : t("auth.resetPassword.failed"),
      );
      return;
    }
    // Sign out of the one-time recovery session so the flow ends the same
    // way it started — the user logs back in with their new password,
    // which is also what confirms the reset actually worked end to end.
    await supabase.auth.signOut();
    setDone(true);
  };

  if (done) {
    return (
      <AuthShell>
        <SuccessPane
          title={t("auth.resetPassword.successTitle")}
          subtitle={t("auth.resetPassword.successSubtitle")}
        />
        <p className="jw-auth-foot">
          <Link to="/login">{t("auth.resetPassword.goToLogin")}</Link>
        </p>
      </AuthShell>
    );
  }

  if (invalid && !ready) {
    return (
      <AuthShell>
        <h1 className="jw-auth-title">{t("auth.resetPassword.invalidTitle")}</h1>
        <p className="jw-auth-sub">{t("auth.resetPassword.invalidSubtitle")}</p>
        <p className="jw-auth-foot">
          <Link to="/forgot-password">{t("auth.resetPassword.requestNew")}</Link>
        </p>
      </AuthShell>
    );
  }

  if (!ready) {
    return (
      <AuthShell>
        <div className="jw-auth-done">
          <span className="jw-spinner" />
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1 className="jw-auth-title">{t("auth.resetPassword.title")}</h1>
      <p className="jw-auth-sub">{t("auth.resetPassword.subtitle")}</p>

      <form className="jw-auth-form" onSubmit={submit} noValidate>
        <div>
          <PasswordField
            label={t("auth.fields.password")}
            placeholder={t("auth.fields.passwordPlaceholder")}
            value={password}
            onChange={setPassword}
            error={errors.password}
            visible={showPw}
            onToggle={() => setShowPw((v) => !v)}
            autoComplete="new-password"
          />
          <div className="jw-strength" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} style={i < score ? { background: STRENGTH_COLORS[score - 1] } : undefined} />
            ))}
          </div>
          {password.length > 0 &&
            (() => {
              const c = passwordCriteria(password);
              const items: { label: string; met: boolean }[] = [
                { label: t("auth.password.min8"), met: c.length8 },
                { label: t("auth.password.min12"), met: c.length12 },
                { label: t("auth.password.mixedCase"), met: c.mixedCase },
                { label: t("auth.password.numberSymbol"), met: c.numberAndSymbol },
              ];
              return (
                <ul className="jw-pw-criteria">
                  {items.map(({ label, met }) => (
                    <li key={label} className={met ? "jw-pw-criteria--met" : "jw-pw-criteria--unmet"}>
                      <span className="jw-pw-criteria__icon">{met ? "✓" : "○"}</span>
                      {label}
                    </li>
                  ))}
                </ul>
              );
            })()}
        </div>

        <PasswordField
          label={t("auth.fields.confirmPassword")}
          placeholder={t("auth.fields.confirmPasswordPlaceholder")}
          value={confirm}
          onChange={setConfirm}
          error={errors.confirm}
          visible={showConfirm}
          onToggle={() => setShowConfirm((v) => !v)}
          autoComplete="new-password"
        />

        <button className="jw-btn jw-btn-primary jw-btn-full" type="submit" disabled={loading}>
          {loading ? (
            <>
              <span className="jw-spinner" /> {t("auth.resetPassword.loading")}
            </>
          ) : (
            t("auth.resetPassword.submit")
          )}
        </button>

        {formError && <div className="jw-auth-error">{formError}</div>}
      </form>
    </AuthShell>
  );
}
