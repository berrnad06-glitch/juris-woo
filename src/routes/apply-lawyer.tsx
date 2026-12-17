import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { User, Mail, UserPlus, CheckCircle2, Circle, Scale } from "lucide-react";
import {
  AuthShell,
  PasswordField,
  SuccessPane,
  isValidEmail,
  passwordScore,
  passwordCriteria,
} from "../components/auth/AuthShell";
import { useAuth } from "../shared/context/AuthContext";
import { JURISDICTIONS } from "../constants/wizardOptions";
import "../i18n";

const title = "Apply as a Lawyer — JurisWoo";
const description = "Apply to join JurisWoo's network of certified lawyers — submit your credentials for review.";

const STRENGTH_COLORS = ["#dc2626", "#f97316", "#eab308", "#22b388"];

export const Route = createFileRoute("/apply-lawyer")({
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
  component: ApplyLawyerPage,
});

// Same shape as signup.tsx (client self-registration) — real email/
// password account, real verification email, identical UX pattern. The
// only difference is `signup(..., 'lawyer')`: this account can never
// resolve to a workspace on its own (see AuthContext's `role` computation)
// until it also has a lawyer_applications submission and admin approval —
// both handled by LawyerApplicationGate once they log in, not here.
function ApplyLawyerPage() {
  const { t } = useTranslation();
  const { signup } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [jurisdictions, setJurisdictions] = useState<string[]>([]);
  const [barNumber, setBarNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<{
    firstName?: string;
    lastName?: string;
    email?: string;
    jurisdictions?: string;
    barNumber?: string;
    password?: string;
    confirm?: string;
  }>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const score = passwordScore(password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!firstName.trim()) next.firstName = t("auth.errors.required");
    if (!lastName.trim()) next.lastName = t("auth.errors.required");
    if (!isValidEmail(email)) next.email = t("auth.errors.email");
    if (jurisdictions.length === 0) next.jurisdictions = t("auth.errors.required");
    if (!barNumber.trim()) next.barNumber = t("auth.errors.required");
    if (password.length < 8) next.password = t("auth.errors.password");
    if (confirm !== password) next.confirm = t("auth.errors.confirmPassword");
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    // Bar number + jurisdictions travel in the account metadata so the
    // application is filed automatically on first sign-in
    // (LawyerApplicationGate) — no second form, no document upload.
    const result = await signup(email, password, `${firstName.trim()} ${lastName.trim()}`.trim(), "lawyer", {
      bar_registration_number: barNumber.trim(),
      jurisdictions,
    });
    setLoading(false);
    if (!result.ok) {
      setFormError(
        result.reason === "email_taken" ? t("auth.errors.emailTaken") : t("auth.errors.signupFailed"),
      );
      return;
    }
    setDone(true);
  };

  if (done) {
    return (
      <AuthShell>
        <SuccessPane
          title={t("auth.applyLawyer.successTitle")}
          subtitle={t("auth.applyLawyer.successSubtitle")}
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="jw-auth-card__header">
        <h1 className="jw-auth-title">{t("auth.applyLawyer.title")}</h1>
        <p className="jw-auth-sub">{t("auth.applyLawyer.subtitle")}</p>
      </div>

      <form className="jw-auth-form" onSubmit={submit} noValidate>
        <div className="jw-auth-row">
          <div className="jw-field">
            <label className="jw-label">{t("auth.fields.firstName")}</label>
            <div className="jw-input-icon-wrap">
              <div className="jw-input-icon">
                <User size={15} aria-hidden="true" />
              </div>
              <input
                className="jw-input jw-input--with-icon"
                placeholder={t("auth.fields.firstNamePlaceholder")}
                value={firstName}
                autoComplete="given-name"
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            {errors.firstName && <div className="jw-field-error">{errors.firstName}</div>}
          </div>
          <div className="jw-field">
            <label className="jw-label">{t("auth.fields.lastName")}</label>
            <div className="jw-input-icon-wrap">
              <div className="jw-input-icon">
                <User size={15} aria-hidden="true" />
              </div>
              <input
                className="jw-input jw-input--with-icon"
                placeholder={t("auth.fields.lastNamePlaceholder")}
                value={lastName}
                autoComplete="family-name"
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            {errors.lastName && <div className="jw-field-error">{errors.lastName}</div>}
          </div>
        </div>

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

        <div className="jw-field">
          <label className="jw-label">{t("lawyer.application.fields.jurisdictions")}</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {JURISDICTIONS.map((j) => {
              const selected = jurisdictions.includes(j);
              return (
                <button
                  key={j}
                  type="button"
                  aria-pressed={selected}
                  className={`jw-btn jw-btn-sm ${selected ? "jw-btn-primary" : "jw-btn-outline"}`}
                  onClick={() =>
                    setJurisdictions((cur) => (cur.includes(j) ? cur.filter((x) => x !== j) : [...cur, j]))
                  }
                >
                  {j}
                </button>
              );
            })}
          </div>
          {errors.jurisdictions && <div className="jw-field-error">{errors.jurisdictions}</div>}
        </div>

        <div className="jw-field">
          <label className="jw-label">{t("lawyer.application.fields.barRegistrationNumber")}</label>
          <div className="jw-input-icon-wrap">
            <div className="jw-input-icon">
              <Scale size={15} aria-hidden="true" />
            </div>
            <input
              className="jw-input jw-input--with-icon"
              value={barNumber}
              onChange={(e) => setBarNumber(e.target.value)}
            />
          </div>
          {errors.barNumber && <div className="jw-field-error">{errors.barNumber}</div>}
        </div>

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
              <i
                key={i}
                style={i < score ? { background: STRENGTH_COLORS[score - 1] } : undefined}
              />
            ))}
          </div>
          {password.length > 0 && (() => {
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
                    <span className="jw-pw-criteria__icon">
                      {met ? (
                        <CheckCircle2 size={13} color="#16a34a" aria-hidden="true" />
                      ) : (
                        <Circle size={13} color="#94a3b8" aria-hidden="true" />
                      )}
                    </span>
                    <span>{label}</span>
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

        {formError && <div className="jw-auth-error">{formError}</div>}

        <button className="jw-btn jw-btn-primary jw-btn-full" type="submit" disabled={loading}>
          {loading ? (
            <>
              <span className="jw-spinner" /> {t("auth.signup.loading")}
            </>
          ) : (
            <>
              <UserPlus size={16} aria-hidden="true" />
              <span>{t("auth.applyLawyer.submit")}</span>
            </>
          )}
        </button>

        <p className="jw-auth-foot">
          {t("auth.signup.haveAccount")}{" "}
          <Link to="/login" className="jw-auth-foot__link">
            {t("auth.signup.signIn")}
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
