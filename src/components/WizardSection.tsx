import { useState } from "react";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  CLAUSES,
  DEFAULT_CLAUSES,
  DOCUMENT_TYPE_IS_PREMIUM,
  DOCUMENT_TYPES,
  JURISDICTIONS,
  LANGUAGES,
  RELATIONSHIP_TYPES,
  WIZARD_STEPS,
} from "../constants/wizardOptions";
import { WP_LINKS } from "../constants/wpLinks";
import { supabase } from "../lib/supabaseClient";
import { generateDocument } from "../shared/lib/generateDocument";
import { languageOptionsForPlan } from "../shared/lib/entitlements";
import { ClientStatusTimeline } from "../client/components/ClientStatusTimeline";
import type { ReviewType } from "../shared/types/document";

type GenState =
  | "idle"
  | "checking"
  | "gate_login"
  | "gate_no_plan"
  | "gate_quota"
  | "generating"
  | "preview"
  | "submitted";

type Form = {
  documentType: string;
  jurisdiction: string;
  objective: string;
  language: string;
  relationshipType: string;
  businessContext: string;
  partyA: string;
  partyACountry: string;
  partyB: string;
  partyBCountry: string;
  effectiveDate: string;
  duration: string;
  amount: string;
  paymentTerms: string;
  notes: string;
  reviewType: ReviewType;
};

const EMPTY_FORM: Form = {
  documentType: "",
  jurisdiction: "",
  objective: "",
  language: "French", // client confirmed: French by default
  relationshipType: "",
  businessContext: "",
  partyA: "",
  partyACountry: "",
  partyB: "",
  partyBCountry: "",
  effectiveDate: "",
  duration: "",
  amount: "",
  paymentTerms: "",
  notes: "",
  reviewType: "included",
};

const LAST_STEP = 4;

type AccessResult = {
  status: "ok" | "not_logged_in" | "no_plan" | "quota_exceeded";
  plan?: string;
  docsUsed?: number;
  docsQuota?: number;
};

export type WizardAuth =
  | { mode: "public" } // anonymous visitor on the marketing site — always gated to login
  | {
      mode: "dashboard";
      // null: no active subscription (signup no longer implies a free
      // plan) — checkAccess() below routes this to the existing
      // gate_no_plan UI instead of a confusing "quota exceeded" message.
      plan: string | null;
      docsUsedStandard: number;
      docsQuotaStandard: number;
      docsUsedPremium: number;
      docsQuotaPremium: number;
      clientId: string;
      clientName: string;
      clientEmail: string;
      // Real doc history from the caller's own ClientContext read, since
      // this component can't call useClient() itself (also rendered on the
      // public marketing page, outside ClientProvider).
      hasSubmittedBefore: boolean;
      onSubmitted?: () => void;
      // Phase 11: the client's real plan entitlements, precomputed by the
      // caller (which has both the profile and the `plans` row) — this
      // component filters the language/jurisdiction dropdowns down to
      // these rather than recomputing effectiveJurisdictions() itself.
      allowedLanguages: string[];
      allowedJurisdictions: string[];
    }; // authenticated client, real quota

// Best-effort parse of the wizard's free-text amount field into the
// `document_requests.amount numeric` column — strips currency symbols/
// thousands separators, returns null rather than guessing on anything
// that doesn't parse cleanly.
function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.]/g, "");
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * TODO: once Supabase Auth is wired, this becomes a real session + quota check.
 * For now: public mode always requires login; dashboard mode uses the
 * authenticated client's real plan/quota (passed down from ClientAuthContext).
 * isPremium routes the check to the standard or premium counter based on the
 * selected document type.
 */
function checkAccess(auth: WizardAuth, isPremium: boolean): AccessResult {
  if (auth.mode === "public") {
    return { status: "not_logged_in" };
  }
  if (!auth.plan) {
    return { status: "no_plan" };
  }
  const docsUsed = isPremium ? auth.docsUsedPremium : auth.docsUsedStandard;
  const docsQuota = isPremium ? auth.docsQuotaPremium : auth.docsQuotaStandard;
  if (docsUsed >= docsQuota) {
    return { status: "quota_exceeded", plan: auth.plan, docsUsed, docsQuota };
  }
  return { status: "ok", plan: auth.plan, docsUsed, docsQuota };
}

function buildPreview(form: Form, selectedClauses: string[], t: TFunction) {
  const dash = (v: string) => v || "—";
  return `${(form.documentType || t("wizard.preview.document")).toUpperCase()}

${t("wizard.preview.between")}
- ${dash(form.partyA)} (${dash(form.partyACountry)})
- ${dash(form.partyB)} (${dash(form.partyBCountry)})

${t("wizard.preview.mainJurisdiction")}: ${dash(form.jurisdiction)}
${t("wizard.preview.documentLanguage")}: ${dash(form.language)}
${t("wizard.preview.relationshipType")}: ${dash(form.relationshipType)}

${t("wizard.preview.context")}
${dash(form.businessContext)}

${t("wizard.preview.mainParameters")}
- ${t("wizard.preview.effectiveDate")}: ${dash(form.effectiveDate)}
- ${t("wizard.preview.duration")}: ${dash(form.duration)}
- ${t("wizard.preview.amount")}: ${dash(form.amount)}
- ${t("wizard.preview.paymentTerms")}: ${dash(form.paymentTerms)}

${t("wizard.preview.plannedClauses")}
${selectedClauses.map((c) => "- " + c).join("\n")}

${t("wizard.preview.draftHeader")}
${t("wizard.preview.draftFooter")}`;
}

export function WizardSection({ auth = { mode: "public" } }: { auth?: WizardAuth }) {
  const { t } = useTranslation();
  const [currentStep, setCurrentStep] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [selectedClauses, setSelectedClauses] = useState<string[]>(DEFAULT_CLAUSES);
  const [genState, setGenState] = useState<GenState>("idle");
  const [generatedPreview, setGeneratedPreview] = useState("");
  const [access, setAccess] = useState<AccessResult | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [submittedDocId, setSubmittedDocId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState("");
  // Phase 5: generate-document runs as part of the same submit action, not
  // a separate user-facing step — these track its own loading/result so
  // the confirmation screen can show progress and surface a quota error
  // without leaving the document stuck with no draft and no explanation.
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [generateError, setGenerateError] = useState("");
  const [finalStatus, setFinalStatus] = useState<"submitted" | "delivered" | null>(null);

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toggleClause = (clause: string) =>
    setSelectedClauses((cs) =>
      cs.includes(clause) ? cs.filter((c) => c !== clause) : [...cs, clause],
    );

  const isPremiumDoc = DOCUMENT_TYPE_IS_PREMIUM[form.documentType] ?? false;

  // Phase 11: on the public marketing wizard there's no real client plan yet
  // (it always gates to login before anything is submitted), so the full,
  // unfiltered lists are shown there — filtering only applies once a real
  // plan's entitlements are known.
  const languageOptions =
    auth.mode === "dashboard" ? languageOptionsForPlan(LANGUAGES, auth.allowedLanguages) : LANGUAGES;
  const jurisdictionOptions = auth.mode === "dashboard" ? auth.allowedJurisdictions : JURISDICTIONS;

  // First-document-free offer built per client's own prototype file — flagging
  // for explicit business sign-off before this goes live, since it wasn't
  // separately confirmed in writing beyond the prototype itself.
  const isFirstDocument = auth.mode === "dashboard" && !auth.hasSubmittedBefore;

  // Surfaces the same tier the client will actually be blocked on at
  // submission (checkAccess() below), but at the Need step instead —
  // no point filling out the rest of the wizard first. Only checked
  // against plan quota; there's no bonus/add-on quota column yet.
  const selectedTierQuotaExhausted =
    auth.mode === "dashboard" && !!form.documentType
      ? isPremiumDoc
        ? auth.docsUsedPremium >= auth.docsQuotaPremium
        : auth.docsUsedStandard >= auth.docsQuotaStandard
      : false;
  const selectedTierQuotaTotal =
    auth.mode === "dashboard" ? (isPremiumDoc ? auth.docsQuotaPremium : auth.docsQuotaStandard) : 0;

  const handleGenerate = () => {
    setGenState("checking");
    window.setTimeout(() => {
      const result = checkAccess(auth, isPremiumDoc);
      setAccess(result);
      if (result.status === "not_logged_in") return setGenState("gate_login");
      if (result.status === "no_plan") return setGenState("gate_no_plan");
      if (result.status === "quota_exceeded") return setGenState("gate_quota");
      setGenState("generating");
      window.setTimeout(() => {
        setGeneratedPreview(buildPreview(form, selectedClauses, t));
        setGenState("preview");
      }, 1100);
    }, 500);
  };

  const handleSubmitForReview = async () => {
    if (auth.mode === "dashboard") {
      const { data, error } = await supabase
        .from("document_requests")
        .insert({
          client_id: auth.clientId,
          document_type: form.documentType,
          jurisdiction: form.jurisdiction,
          objective: form.objective || null,
          party_a_name: form.partyA || null,
          party_a_country: form.partyACountry || null,
          party_b_name: form.partyB || null,
          party_b_country: form.partyBCountry || null,
          relationship_type: form.relationshipType || null,
          contract_date: form.effectiveDate || null,
          duration: form.duration || null,
          amount: parseAmount(form.amount),
          payment_terms: form.paymentTerms || null,
          language: form.language || null,
          business_context: form.businessContext || null,
          clauses: selectedClauses,
          notes: form.notes || null,
          review_type: form.reviewType,
          is_premium: isPremiumDoc,
        })
        .select("id")
        .single();

      if (error || !data) {
        setSubmitError(t("wizard.actions.submitError"));
        return;
      }
      setSubmittedDocId(data.id);
      setSubmitError("");
      setGenState("submitted");
      auth.onSubmitted?.();

      setGeneratingDraft(true);
      const genResult = await generateDocument(data.id);
      setGeneratingDraft(false);
      if (!genResult.ok) {
        setGenerateError(genResult.message);
      } else {
        setFinalStatus(genResult.status === "delivered" ? "delivered" : "submitted");
        auth.onSubmitted?.();
      }
      return;
    }
    setSubmitError("");
    setGenState("submitted");
  };

  const reviewTypeLabel =
    form.reviewType === "none"
      ? t("wizard.verification.none.title")
      : form.reviewType === "extra_requested"
        ? t("wizard.verification.extraRequested.title")
        : t("wizard.verification.included.title");

  const summary: Array<[string, ReactNode]> = [
    [
      t("wizard.summary.documentType"),
      form.documentType ? (
        <>
          {form.documentType}{" "}
          <span
            className={
              "jw-doctype-badge " +
              (isPremiumDoc ? "jw-doctype-badge--premium" : "jw-doctype-badge--standard")
            }
          >
            {isPremiumDoc ? t("wizard.step1.tierPremium") : t("wizard.step1.tierStandard")}
          </span>
        </>
      ) : (
        "—"
      ),
    ],
    [t("wizard.summary.jurisdiction"), form.jurisdiction || "—"],
    [t("wizard.summary.objective"), form.objective || "—"],
    [t("wizard.summary.language"), form.language || "—"],
    [t("wizard.summary.relationshipType"), form.relationshipType || "—"],
    [
      t("wizard.summary.parties"),
      `${form.partyA || "—"} (${form.partyACountry || "—"}) ↔ ${form.partyB || "—"} (${form.partyBCountry || "—"})`,
    ],
    [t("wizard.summary.durationAndDate"), `${form.duration || "—"} · ${form.effectiveDate || "—"}`],
    [t("wizard.summary.amount"), form.amount || "—"],
    [t("wizard.summary.paymentTerms"), form.paymentTerms || "—"],
    [t("wizard.summary.clauses"), selectedClauses.length ? selectedClauses.join(", ") : "—"],
    [t("wizard.summary.context"), form.businessContext || "—"],
    [t("wizard.summary.notes"), form.notes || "—"],
    [t("wizard.summary.reviewType"), reviewTypeLabel],
  ];

  const busy = genState === "checking" || genState === "generating";
  const submitted = genState === "submitted";
  // Reflects the real outcome once generate-document resolves — 'delivered'
  // for review_type:'none' (auto-delivered, skips the lawyer queue
  // entirely), 'submitted' otherwise. Falls back to 'submitted' while
  // still in flight or if generation hasn't been attempted.
  const submittedStatus = finalStatus ?? (submittedDocId ? "submitted" : "pending_review");

  return (
    <section className="jw-section" id="wizard" style={{ padding: "40px 0" }}>
      <div className="jw-container">
        <div className="jw-section-head fade-up">
          <h2 className="jw-h2">{t("wizard.sectionTitle")}</h2>
          <p className="jw-h2-sub">{t("wizard.sectionSubtitle")}</p>
        </div>

        <div className="jw-wizard-layout">
          <aside className="jw-aside fade-up">
            <h3>{t("wizard.aside.title")}</h3>
            <p>{t("wizard.aside.subtitle")}</p>
            <div className="jw-step-pills">
              {WIZARD_STEPS.map((label, i) => (
                <button
                  type="button"
                  key={label}
                  className={`jw-step-pill${i === currentStep ? " on" : ""}`}
                  onClick={() => setCurrentStep(i)}
                >
                  {label}
                </button>
              ))}
            </div>
          </aside>

          <div className="jw-wizard-card fade-up" style={{ transitionDelay: "0.1s" }}>
            <h2>{t("wizard.card.title")}</h2>
            <p className="jw-note-md">{t("wizard.card.subtitle")}</p>
            <div className="jw-progress lg" style={{ margin: "16px 0 20px" }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <i key={i} className={i <= currentStep ? "on" : ""} />
              ))}
            </div>

            {currentStep === 0 && (
              <div className="jw-pane" key="s1">
                <h4 className="jw-h4">{t("wizard.step1.title")}</h4>
                <p className="jw-subcopy">{t("wizard.step1.subtitle")}</p>
                <div className="jw-form-grid">
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step1.documentType")}</label>
                    <select
                      className="jw-select"
                      value={form.documentType}
                      onChange={(e) => set("documentType", e.target.value)}
                    >
                      <option value="">{t("wizard.select")}</option>
                      {DOCUMENT_TYPES.map((o) => (
                        <option key={o} value={o}>
                          {o} —{" "}
                          {DOCUMENT_TYPE_IS_PREMIUM[o]
                            ? t("wizard.step1.tierPremium")
                            : t("wizard.step1.tierStandard")}
                        </option>
                      ))}
                    </select>
                    {!!form.documentType && (
                      <span
                        className={
                          "jw-doctype-badge " +
                          (isPremiumDoc ? "jw-doctype-badge--premium" : "jw-doctype-badge--standard")
                        }
                        style={{ marginTop: 8 }}
                      >
                        {isPremiumDoc ? t("wizard.step1.tierPremium") : t("wizard.step1.tierStandard")}
                      </span>
                    )}
                    {selectedTierQuotaExhausted && (
                      <div className="jw-notice" style={{ marginTop: 10 }}>
                        <b>
                          {t("wizard.step1.quotaWarningTitle", {
                            tier: isPremiumDoc ? t("wizard.step1.tierPremium") : t("wizard.step1.tierStandard"),
                          })}
                        </b>
                        {t("wizard.step1.quotaWarningBody", {
                          quota: selectedTierQuotaTotal,
                          tier: isPremiumDoc ? t("wizard.step1.tierPremium") : t("wizard.step1.tierStandard"),
                        })}
                      </div>
                    )}
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step1.jurisdiction")}</label>
                    <select
                      className="jw-select"
                      value={form.jurisdiction}
                      onChange={(e) => set("jurisdiction", e.target.value)}
                    >
                      <option value="">{t("wizard.select")}</option>
                      {jurisdictionOptions.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div className="jw-field full">
                    <label className="jw-label">{t("wizard.step1.objective")}</label>
                    <textarea
                      className="jw-textarea"
                      placeholder={t("wizard.step1.objectivePlaceholder")}
                      value={form.objective}
                      onChange={(e) => set("objective", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {currentStep === 1 && (
              <div className="jw-pane" key="s2">
                <h4 className="jw-h4">{t("wizard.step2.title")}</h4>
                <p className="jw-subcopy">{t("wizard.step2.subtitle")}</p>
                <div className="jw-form-grid">
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step2.partyAName")}</label>
                    <input
                      className="jw-input"
                      value={form.partyA}
                      onChange={(e) => set("partyA", e.target.value)}
                    />
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step2.partyBName")}</label>
                    <input
                      className="jw-input"
                      value={form.partyB}
                      onChange={(e) => set("partyB", e.target.value)}
                    />
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step2.partyACountry")}</label>
                    <select
                      className="jw-select"
                      value={form.partyACountry}
                      onChange={(e) => set("partyACountry", e.target.value)}
                    >
                      <option value="">{t("wizard.select")}</option>
                      {jurisdictionOptions.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step2.partyBCountry")}</label>
                    <select
                      className="jw-select"
                      value={form.partyBCountry}
                      onChange={(e) => set("partyBCountry", e.target.value)}
                    >
                      <option value="">{t("wizard.select")}</option>
                      {jurisdictionOptions.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step2.effectiveDate")}</label>
                    <input
                      className="jw-input"
                      type="date"
                      value={form.effectiveDate}
                      onChange={(e) => set("effectiveDate", e.target.value)}
                    />
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step2.duration")}</label>
                    <input
                      className="jw-input"
                      placeholder={t("wizard.step2.durationPlaceholder")}
                      value={form.duration}
                      onChange={(e) => set("duration", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {currentStep === 2 && (
              <div className="jw-pane" key="s3">
                <h4 className="jw-h4">{t("wizard.step3.title")}</h4>
                <p className="jw-subcopy">{t("wizard.step3.subtitle")}</p>
                <div className="jw-form-grid">
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step3.language")}</label>
                    <select
                      className="jw-select"
                      value={form.language}
                      onChange={(e) => set("language", e.target.value)}
                    >
                      {languageOptions.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step3.relationshipType")}</label>
                    <select
                      className="jw-select"
                      value={form.relationshipType}
                      onChange={(e) => set("relationshipType", e.target.value)}
                    >
                      <option value="">{t("wizard.select")}</option>
                      {RELATIONSHIP_TYPES.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step3.amount")}</label>
                    <input
                      className="jw-input"
                      placeholder={t("wizard.step3.amountPlaceholder")}
                      value={form.amount}
                      onChange={(e) => set("amount", e.target.value)}
                    />
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step3.paymentTerms")}</label>
                    <input
                      className="jw-input"
                      placeholder={t("wizard.step3.paymentTermsPlaceholder")}
                      value={form.paymentTerms}
                      onChange={(e) => set("paymentTerms", e.target.value)}
                    />
                  </div>
                  <div className="jw-field full">
                    <label className="jw-label">{t("wizard.step3.businessContext")}</label>
                    <textarea
                      className="jw-textarea"
                      placeholder={t("wizard.step3.businessContextPlaceholder")}
                      value={form.businessContext}
                      onChange={(e) => set("businessContext", e.target.value)}
                    />
                  </div>
                  <div className="jw-field full">
                    <label className="jw-label">{t("wizard.step3.clauses")}</label>
                    <div className="jw-check-list">
                      {CLAUSES.map((clause) => (
                        <label className="jw-check" key={clause}>
                          <input
                            type="checkbox"
                            checked={selectedClauses.includes(clause)}
                            onChange={() => toggleClause(clause)}
                          />
                          {clause}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="jw-field full">
                    <label className="jw-label">{t("wizard.step3.notes")}</label>
                    <textarea
                      className="jw-textarea"
                      placeholder={t("wizard.step3.notesPlaceholder")}
                      value={form.notes}
                      onChange={(e) => set("notes", e.target.value)}
                    />
                  </div>
                </div>
                <div className="jw-notice">
                  <b>{t("wizard.step3.whyNoticeTitle")}</b>
                  {t("wizard.step3.whyNoticeBody")}
                </div>
              </div>
            )}

            {currentStep === 3 && (
              <div className="jw-pane" key="s4">
                <h4 className="jw-h4">{t("wizard.verification.title")}</h4>
                <p className="jw-subcopy">{t("wizard.verification.subtitle")}</p>

                <label className={`jw-choice${form.reviewType === "included" ? " on" : ""}`}>
                  <input
                    type="radio"
                    name="reviewType"
                    checked={form.reviewType === "included"}
                    onChange={() => set("reviewType", "included")}
                  />
                  <div className="jw-choice-body">
                    <b>{t("wizard.verification.included.title")}</b>
                    <span>{t("wizard.verification.included.body")}</span>
                  </div>
                </label>

                <label className={`jw-choice${form.reviewType === "extra_requested" ? " on" : ""}`}>
                  <input
                    type="radio"
                    name="reviewType"
                    checked={form.reviewType === "extra_requested"}
                    onChange={() => set("reviewType", "extra_requested")}
                  />
                  <div className="jw-choice-body">
                    <b>{t("wizard.verification.extraRequested.title")}</b>
                    <span>{t("wizard.verification.extraRequested.body")}</span>
                  </div>
                </label>

                <label className={`jw-choice${form.reviewType === "none" ? " on" : ""}`}>
                  <input
                    type="radio"
                    name="reviewType"
                    checked={form.reviewType === "none"}
                    onChange={() => set("reviewType", "none")}
                  />
                  <div className="jw-choice-body">
                    <b>{t("wizard.verification.none.title")}</b>
                    <span>{t("wizard.verification.none.body")}</span>
                  </div>
                </label>

                <div className="jw-notice">
                  <b>{t("wizard.verification.transparencyTitle")}</b>
                  {t("wizard.verification.transparencyBody")}
                </div>
              </div>
            )}

            {currentStep === LAST_STEP && (
              <div className="jw-pane" key="s5">
                {genState === "submitted" ? (
                  <div className="jw-submitted">
                    <div className="jw-submitted-icon" aria-hidden="true">
                      ✓
                    </div>
                    <h4 className="jw-h4">{t("wizard.step5.submittedTitle")}</h4>
                    <p className="jw-subcopy">{t("wizard.step5.submittedBody")}</p>
                    {generatingDraft && (
                      <div className="jw-notice">
                        <span className="jw-spinner" /> {t("wizard.actions.generatingDraft")}
                      </div>
                    )}
                    {generateError && (
                      <div className="jw-auth-error" style={{ marginTop: 12 }}>
                        {generateError}
                      </div>
                    )}
                    <ClientStatusTimeline
                      status={submittedStatus}
                      reviewType={form.reviewType}
                    />
                    <button
                      className="jw-btn-text"
                      style={{ marginTop: 18 }}
                      onClick={() => {
                        setGenState("idle");
                        setGeneratedPreview("");
                        setForm(EMPTY_FORM);
                        setSelectedClauses(DEFAULT_CLAUSES);
                        setConfirmChecked(false);
                        setSubmittedDocId(null);
                        setGeneratingDraft(false);
                        setGenerateError("");
                        setFinalStatus(null);
                        setCurrentStep(0);
                      }}
                    >
                      {t("wizard.step5.startNew")}
                    </button>
                  </div>
                ) : genState !== "preview" ? (
                  <>
                    <h4 className="jw-h4">{t("wizard.step5.reviewTitle")}</h4>
                    <p className="jw-subcopy">{t("wizard.step5.reviewSubtitle")}</p>
                    <div className="jw-summary">
                      {summary.map(([label, value]) => (
                        <div className="jw-summary-row" key={label}>
                          <span>{label}</span>
                          <div>{value}</div>
                        </div>
                      ))}
                    </div>
                    {isFirstDocument && (
                      <div className="jw-price-row">
                        <div>
                          <b>{t("wizard.step5.priceLabel")}</b>
                          <div className="jw-note">{t("wizard.step5.priceSub")}</div>
                        </div>
                        <strong>{t("wizard.step5.priceValue")}</strong>
                      </div>
                    )}
                    <label className="jw-confirm-row">
                      <input
                        type="checkbox"
                        checked={confirmChecked}
                        onChange={(e) => setConfirmChecked(e.target.checked)}
                      />
                      {t("wizard.step5.confirmLabel")}
                    </label>
                  </>
                ) : (
                  <>
                    <h4 className="jw-h4">{t("wizard.step5.previewTitle")}</h4>
                    <p className="jw-subcopy">{t("wizard.step5.previewSubtitle")}</p>
                    <div className="jw-success">
                      <span aria-hidden="true">✓</span>
                      {t("wizard.step5.draftGenerated")}
                    </div>
                    <textarea className="jw-preview" readOnly value={generatedPreview} />
                    <button
                      className="jw-btn-text"
                      style={{ marginTop: 10 }}
                      onClick={() => {
                        setGenState("idle");
                        setGeneratedPreview("");
                      }}
                    >
                      {t("wizard.step5.editRegenerate")}
                    </button>
                  </>
                )}

                {genState === "gate_login" && (
                  <div className="jw-gate">
                    <span aria-hidden="true">🔒</span>
                    <div>
                      <b>{t("wizard.gate.loginTitle")}</b>
                      <p>{t("wizard.gate.loginBody")}</p>
                      <Link className="jw-btn jw-btn-primary jw-btn-sm" to="/login">
                        {t("wizard.gate.loginCta")}
                      </Link>
                    </div>
                  </div>
                )}

                {genState === "gate_no_plan" && (
                  <div className="jw-gate">
                    <span aria-hidden="true">💳</span>
                    <div>
                      <b>{t("wizard.gate.noPlanTitle")}</b>
                      <p>{t("wizard.gate.noPlanBody")}</p>
                      <Link className="jw-btn jw-btn-primary jw-btn-sm" to="/pricing">
                        {t("wizard.gate.noPlanCta")}
                      </Link>
                    </div>
                  </div>
                )}

                {genState === "gate_quota" && (
                  <div className="jw-gate">
                    <span aria-hidden="true">⚠️</span>
                    <div>
                      <b>{t("wizard.gate.quotaTitle")}</b>
                      <p>
                        {t("wizard.gate.quotaBody", {
                          used: access?.docsUsed,
                          quota: access?.docsQuota,
                        })}
                      </p>
                      <a className="jw-btn jw-btn-primary jw-btn-sm" href={WP_LINKS.addOn}>
                        {t("wizard.gate.quotaCta")}
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            {submitError && (
              <div className="jw-auth-error" style={{ marginTop: 12 }}>
                {submitError}
              </div>
            )}

            <div className="jw-actions">
              <span className="jw-note">
                {currentStep === LAST_STEP && genState !== "idle" ? "" : t("wizard.actions.stepsNote")}
              </span>
              <div className="jw-actions-group">
                {!submitted && (
                  <button
                    className={`jw-btn jw-btn-outline${currentStep === 0 ? " jw-hidden-keep" : ""}`}
                    onClick={() => {
                      if (genState === "preview") {
                        setGenState("idle");
                        setGeneratedPreview("");
                      } else {
                        setCurrentStep((s) => Math.max(0, s - 1));
                      }
                    }}
                  >
                    {t("wizard.actions.previous")}
                  </button>
                )}
                {currentStep < LAST_STEP && (
                  <button
                    className="jw-btn jw-btn-primary"
                    onClick={() => setCurrentStep((s) => Math.min(LAST_STEP, s + 1))}
                  >
                    {t("wizard.actions.next")}
                  </button>
                )}
                {currentStep === LAST_STEP && genState !== "preview" && !submitted && (
                  <button
                    className="jw-btn jw-btn-primary"
                    onClick={handleGenerate}
                    disabled={busy || !confirmChecked}
                  >
                    {genState === "checking" && (
                      <>
                        <span className="jw-spinner" /> {t("wizard.actions.checking")}
                      </>
                    )}
                    {genState === "generating" && (
                      <>
                        <span className="jw-spinner" /> {t("wizard.actions.building")}
                      </>
                    )}
                    {!busy && t("wizard.actions.previewDraft")}
                  </button>
                )}
                {currentStep === LAST_STEP && genState === "preview" && (
                  <button
                    className="jw-btn jw-btn-primary"
                    onClick={handleSubmitForReview}
                  >
                    {t("wizard.actions.submitForReview")}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
