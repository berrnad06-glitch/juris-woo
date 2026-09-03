import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  CLAUSES,
  DEFAULT_CLAUSES,
  DOCUMENT_CATEGORY_IDS,
  DOCUMENT_TYPE_IS_PREMIUM,
  JURISDICTION_CARDS,
  JURISDICTIONS,
  LANGUAGES,
  RELATIONSHIP_TYPES,
} from "../constants/wizardOptions";

const WIZARD_STEP_KEYS = ["jurisdiction", "need", "parties", "context", "validation"] as const;
import { WP_LINKS } from "../constants/wpLinks";
import { supabase } from "../lib/supabaseClient";
import { callCreateDocumentCheckout } from "../shared/lib/documentCheckout";
import { fetchCatalog, formatCatalogPrice, getCatalogName, getCatalogDescription, type CatalogRow } from "../shared/lib/catalog";
import { fetchCompanyProfile } from "../shared/lib/companyProfile";
import { EnterpriseInquiryModal } from "../client/components/EnterpriseInquiryModal";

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
  catalogId: string;
  jurisdiction: string;
  objective: string;
  language: string;
  relationshipType: string;
  businessContext: string;
  partyA: string;
  partyACountry: string;
  hasSecondParty: boolean;
  partyB: string;
  partyBCountry: string;
  effectiveDate: string;
  duration: string;
  amount: string;
  paymentTerms: string;
  notes: string;
};

const EMPTY_FORM: Form = {
  documentType: "",
  catalogId: "",
  jurisdiction: "",
  objective: "",
  language: "French", // client confirmed: French by default
  relationshipType: "",
  businessContext: "",
  partyA: "",
  partyACountry: "",
  hasSecondParty: false,
  partyB: "",
  partyBCountry: "",
  effectiveDate: "",
  duration: "",
  amount: "",
  paymentTerms: "",
  notes: "",
};

// R2: Verification step removed.
// Flat-pricing phase: jurisdiction split into its own first step — 5
// steps now (index 0-4).
const STEP_JURISDICTION = 0;
const STEP_NEED = 1;
const STEP_PARTIES = 2;
const STEP_CONTEXT = 3;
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
      // Phase 11: the client's real plan jurisdiction entitlements,
      // precomputed by the caller (which has both the profile and the
      // `plans` row) — this component filters the jurisdiction dropdown
      // down to these rather than recomputing effectiveJurisdictions()
      // itself. Language is unrestricted for everyone (documents are
      // pay-per-generation, not plan-gated) — see LANGUAGES below.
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
 * R2: generation is gated by per-document Stripe payment now, not by
 * subscription plan/quota — a client with no active plan (or an
 * exhausted quota) can still buy and generate a single document via
 * checkout. Only the public marketing wizard still gates on login here;
 * any authenticated dashboard client always passes straight through.
 */
function checkAccess(auth: WizardAuth): AccessResult {
  if (auth.mode === "public") {
    return { status: "not_logged_in" };
  }
  return { status: "ok" };
}

// Required/optional split (see the wizard-required-field-validation prompt):
// - Jurisdiction: inherently required via card selection (handled by the
//   Next button's existing disabled condition), checked here too so a
//   sidebar-pill jump straight past it still gets caught.
// - Need: document type (card selection) + objective — a document can't be
//   meaningfully generated without knowing what it is or what it's for.
// - Parties: Party A's name + country are always required — a contract
//   needs at least one identified party. Party B's name + country are
//   only required when hasSecondParty is checked (many catalog document
//   types, e.g. Articles of Association, genuinely have no second party).
//   effectiveDate/duration are left optional — many engagements (e.g. an
//   NDA or a one-off sale) don't have a fixed term at drafting time, and
//   the review/generation pipeline already treats them as nullable free
//   text.
// - Context: language is required but is guaranteed non-empty by
//   construction (the select has no blank option and defaults to
//   "French" — see EMPTY_FORM), so the check below is a defensive no-op,
//   not a real gap. relationshipType/amount/paymentTerms/businessContext/
//   clauses/notes are left optional — none of them apply to every
//   document type in the catalog (e.g. Articles of Association has no
//   natural "payment terms"), so forcing them would block legitimate
//   documents rather than catch missing ones.
function getStepErrors(step: number, form: Form, t: TFunction): Record<string, string> {
  const required = t("wizard.errors.required");
  const e: Record<string, string> = {};
  if (step === STEP_JURISDICTION && !form.jurisdiction) e["jurisdiction"] = required;
  if (step === STEP_NEED) {
    if (!form.documentType) e["documentType"] = required;
    if (!form.objective.trim()) e["objective"] = required;
  }
  if (step === STEP_PARTIES) {
    if (!form.partyA.trim()) e["partyA"] = required;
    if (!form.partyACountry) e["partyACountry"] = required;
    if (form.hasSecondParty) {
      if (!form.partyB.trim()) e["partyB"] = required;
      if (!form.partyBCountry) e["partyBCountry"] = required;
    }
  }
  if (step === STEP_CONTEXT && !form.language) e["language"] = required;
  return e;
}

function buildPreview(form: Form, displayDocumentType: string, selectedClauses: string[], t: TFunction) {
  const dash = (v: string) => v || "—";
  const country = (v: string) => (v ? t(`wizard.countries.${v}`, { defaultValue: v }) : "—");
  return `${(displayDocumentType || t("wizard.preview.document")).toUpperCase()}

${t("wizard.preview.between")}
- ${dash(form.partyA)} (${country(form.partyACountry)})${form.hasSecondParty ? `\n- ${dash(form.partyB)} (${country(form.partyBCountry)})` : ""}

${t("wizard.preview.mainJurisdiction")}: ${country(form.jurisdiction)}
${t("wizard.preview.documentLanguage")}: ${dash(form.language)}
${t("wizard.preview.relationshipType")}: ${
    form.relationshipType ? t(`wizard.relationshipTypes.${form.relationshipType}`, { defaultValue: form.relationshipType }) : "—"
  }

${t("wizard.preview.context")}
${dash(form.businessContext)}

${t("wizard.preview.mainParameters")}
- ${t("wizard.preview.effectiveDate")}: ${dash(form.effectiveDate)}
- ${t("wizard.preview.duration")}: ${dash(form.duration)}
- ${t("wizard.preview.amount")}: ${dash(form.amount)}
- ${t("wizard.preview.paymentTerms")}: ${dash(form.paymentTerms)}

${t("wizard.preview.plannedClauses")}
${selectedClauses.map((c) => "- " + t(`wizard.clauses.${c}`, { defaultValue: c })).join("\n")}

${t("wizard.preview.draftHeader")}
${t("wizard.preview.draftFooter")}`;
}

export function WizardSection({ auth = { mode: "public" } }: { auth?: WizardAuth }) {
  const { t, i18n } = useTranslation();
  const [currentStep, setCurrentStep] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [selectedClauses, setSelectedClauses] = useState<string[]>(DEFAULT_CLAUSES);
  const [genState, setGenState] = useState<GenState>("idle");
  const [generatedPreview, setGeneratedPreview] = useState("");
  const [access, setAccess] = useState<AccessResult | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [submittedDocId, setSubmittedDocId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState("");
  // R2: create-document-checkout runs as part of the same submit action,
  // not a separate user-facing step — these track its own loading/result
  // so the confirmation screen can show progress and let the client retry
  // if starting checkout fails, without leaving the document stuck with
  // no way forward. Generation itself no longer happens here at all — it
  // only runs from the webhook once payment actually confirms.
  const [checkoutPending, setCheckoutPending] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  // "Other jurisdiction" routes into the existing enterprise_inquiries
  // flow (EnterpriseInquiryModal) rather than a new inquiry mechanism —
  // same underlying need (something outside the standard catalog,
  // handled manually).
  const [otherJurisdictionOpen, setOtherJurisdictionOpen] = useState(false);
  // Phase 20: document-type step is a categorized browse UI (matching
  // juriswoo-documents.html) driven directly by document_catalog — the
  // public, read-only source (same pattern as fetchPlans).
  const [catalogRows, setCatalogRows] = useState<CatalogRow[]>([]);
  useEffect(() => {
    void fetchCatalog().then(setCatalogRows);
  }, []);
  // Phase 26: pre-fill Party A from the client's saved "My Company"
  // profile, if one exists — still fully editable, and only applied where
  // the field is still empty (same "don't clobber an edit" rule as the
  // jurisdiction pre-fill below). No profile → no change from today's
  // behavior (fields just stay empty for manual entry).
  const [companyProfile, setCompanyProfile] = useState<{ company_name: string | null; country: string | null } | null>(null);
  // Fix round: tracks whether the fetch below has resolved at least once —
  // distinct from `companyProfile` itself being null, which is ambiguous
  // between "still loading" and "loaded, genuinely no profile". The Parties
  // prefill effect needs that distinction: without it, a client reaching
  // the Parties step before this fetch resolves got partyACountry filled
  // from the jurisdiction fallback immediately, which then permanently
  // blocked the real company-profile country from ever applying once the
  // fetch did resolve (the field was no longer empty) — exactly why name
  // prefill worked (no non-empty fallback to race against) but country
  // prefill silently didn't.
  const [companyProfileLoaded, setCompanyProfileLoaded] = useState(auth.mode !== "dashboard");
  useEffect(() => {
    if (auth.mode !== "dashboard") return;
    void fetchCompanyProfile(auth.clientId).then((profile) => {
      setCompanyProfile(profile);
      setCompanyProfileLoaded(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.mode === "dashboard" ? auth.clientId : null]);
  const [docSearch, setDocSearch] = useState("");
  const [docCategoryFilter, setDocCategoryFilter] = useState("all");
  // Populated only on an attempted Next/sidebar-jump/submit — not on every
  // keystroke, per the "avoid being overly aggressive" requirement. Keys
  // are unique per step (documentType/objective only render on the Need
  // pane, partyA/partyB/etc. only on the Parties pane), so one shared map
  // never bleeds an error onto the wrong step's fields.
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});

  // Clears that field's stale error (if any) the moment the user touches
  // it — not a live re-validation (nothing new is ever added here, only
  // removed), just avoiding a "this field is required" message sitting
  // there after they've already fixed it, which would otherwise persist
  // until the next Next/submit attempt recomputes everything.
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setStepErrors((errs) => {
      if (!(key in errs)) return errs;
      const next = { ...errs };
      delete next[key as string];
      return next;
    });
  };

  // Attempts to move from currentStep forward to target, validating every
  // step in between (so a sidebar-pill click straight to a later step
  // can't skip the fields Next() would have blocked on) — lands on and
  // shows errors for the first incomplete step found, exactly like
  // clicking Next repeatedly would. Moving backward (or to the same step)
  // never needs validation.
  const attemptNavigateTo = (target: number) => {
    if (target <= currentStep) {
      setStepErrors({});
      setCurrentStep(target);
      return;
    }
    for (let s = currentStep; s < target; s++) {
      const errs = getStepErrors(s, form, t);
      if (Object.keys(errs).length > 0) {
        setStepErrors(errs);
        setCurrentStep(s);
        return;
      }
    }
    setStepErrors({});
    setCurrentStep(target);
  };

  // Drives the final submit button's disabled state — must stay accurate
  // regardless of which step is currently on screen (see spec point 4).
  const allStepsComplete = [STEP_JURISDICTION, STEP_NEED, STEP_PARTIES, STEP_CONTEXT].every(
    (s) => Object.keys(getStepErrors(s, form, t)).length === 0,
  );

  // Same live-filter behavior as the HTML's script: match against name +
  // description (no separate tags column in the catalog), then hide any
  // category left with zero visible cards.
  const filteredCatalogRows = catalogRows.filter((row) => {
    const q = docSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      `${getCatalogName(row, i18n.language)} ${getCatalogDescription(row, i18n.language) ?? ""}`
        .toLowerCase()
        .includes(q);
    const matchesCategory = docCategoryFilter === "all" || row.category === docCategoryFilter;
    return matchesQuery && matchesCategory;
  });
  // form.documentType stores the catalog row's canonical English name (sent
  // to document_requests.document_type, matched against
  // DOCUMENT_TYPE_IS_PREMIUM, printed into the generated draft header) —
  // unaffected by platform language, same as before. This derives only the
  // on-screen label, looked up by catalogId, so the wizard's own display
  // (selected line, summary, preview heading) still translates.
  const selectedCatalogRow = catalogRows.find((row) => row.id === form.catalogId);
  const selectedDisplayName = selectedCatalogRow
    ? getCatalogName(selectedCatalogRow, i18n.language)
    : form.documentType;

  const catalogByCategory = DOCUMENT_CATEGORY_IDS.map((id) => ({
    id,
    label: t(`wizard.categories.${id}.label`),
    heading: t(`wizard.categories.${id}.heading`),
    rows: filteredCatalogRows.filter((row) => row.category === id),
  })).filter((cat) => cat.rows.length > 0);

  // Pre-fill both party country fields with the chosen jurisdiction once
  // the Parties step is reached — only when still empty, so an edit made
  // after navigating back and forth is never silently overwritten. Party
  // A additionally gets the client's own company name/country from their
  // saved profile when one exists (Phase 26), taking priority over the
  // jurisdiction default for the country field specifically since it's a
  // more specific signal about where the client's own company actually is.
  useEffect(() => {
    if (currentStep !== STEP_PARTIES || !form.jurisdiction) return;
    // Wait for the company-profile fetch to settle (see companyProfileLoaded
    // above) before writing the jurisdiction fallback into partyACountry —
    // otherwise a client reaching this step before the fetch resolves gets
    // the fallback locked in first, and the real profile country arrives
    // too late to ever apply.
    if (!companyProfileLoaded) return;
    setForm((f) => ({
      ...f,
      partyA: f.partyA || companyProfile?.company_name || "",
      partyACountry: f.partyACountry || companyProfile?.country || f.jurisdiction,
      partyBCountry: f.partyBCountry || f.jurisdiction,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, companyProfile, companyProfileLoaded]);

  const toggleClause = (clause: string) =>
    setSelectedClauses((cs) =>
      cs.includes(clause) ? cs.filter((c) => c !== clause) : [...cs, clause],
    );

  const isPremiumDoc = DOCUMENT_TYPE_IS_PREMIUM[form.documentType] ?? false;

  // Language is unrestricted for every client — all 5 options always shown.
  const languageOptions = LANGUAGES;
  // Fix round: this only ever feeds the Party A/B country dropdowns (the
  // main document-jurisdiction step uses its own JURISDICTION_CARDS grid,
  // untouched by this) — it used to filter to auth.allowedJurisdictions
  // (the client's *plan* entitlements), which is the wrong concept here.
  // Party A/B country describes where each signing party is physically
  // located, unrelated to which jurisdictions the client's plan covers —
  // and for any real client whose plan has no fixed_jurisdictions and who
  // never separately picked selected_jurisdictions (the common case since
  // R2 made generation pay-per-document instead of plan-gated), that
  // entitlement list is genuinely empty, which is exactly what produced
  // the reported empty dropdown. Always the full list now, for every mode.
  const jurisdictionOptions = JURISDICTIONS;

  // First-document-free offer built per client's own prototype file — flagging
  // for explicit business sign-off before this goes live, since it wasn't
  // separately confirmed in writing beyond the prototype itself.
  const isFirstDocument = auth.mode === "dashboard" && !auth.hasSubmittedBefore;

  const handleGenerate = () => {
    setGenState("checking");
    window.setTimeout(() => {
      const result = checkAccess(auth);
      setAccess(result);
      if (result.status === "not_logged_in") return setGenState("gate_login");
      setGenState("generating");
      window.setTimeout(() => {
        setGeneratedPreview(buildPreview(form, selectedDisplayName, selectedClauses, t));
        setGenState("preview");
      }, 1100);
    }, 500);
  };

  // R2: submitting now inserts the document as 'pending_payment' (no
  // more review_type — that column is left at its unused column default
  // going forward) and immediately starts a Stripe Checkout redirect.
  // generate-document is never called from here anymore — generation
  // only happens once the webhook sees payment confirm.
  const startCheckout = async (documentId: string) => {
    setCheckoutPending(true);
    setCheckoutError("");
    const result = await callCreateDocumentCheckout(documentId);
    if (!result.ok) {
      setCheckoutPending(false);
      setCheckoutError(result.message);
      return;
    }
    window.location.href = result.url;
  };

  const handleSubmitForReview = async () => {
    if (auth.mode === "dashboard") {
      const catalogId = form.catalogId || null;
      const { data, error } = await supabase
        .from("document_requests")
        .insert({
          client_id: auth.clientId,
          document_type: form.documentType,
          jurisdiction: form.jurisdiction,
          objective: form.objective || null,
          party_a_name: form.partyA || null,
          party_a_country: form.partyACountry || null,
          party_b_name: form.hasSecondParty ? form.partyB || null : null,
          party_b_country: form.hasSecondParty ? form.partyBCountry || null : null,
          relationship_type: form.relationshipType || null,
          contract_date: form.effectiveDate || null,
          duration: form.duration || null,
          amount: parseAmount(form.amount),
          payment_terms: form.paymentTerms || null,
          language: form.language || null,
          business_context: form.businessContext || null,
          clauses: selectedClauses,
          notes: form.notes || null,
          is_premium: isPremiumDoc,
          catalog_id: catalogId,
          status: "pending_payment",
          payment_status: "unpaid",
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

      await startCheckout(data.id);
      return;
    }
    setSubmitError("");
    setGenState("submitted");
  };

  const summary: Array<[string, ReactNode]> = [
    [t("wizard.summary.documentType"), selectedDisplayName || "—"],
    [
      t("wizard.summary.jurisdiction"),
      form.jurisdiction ? t(`wizard.countries.${form.jurisdiction}`, { defaultValue: form.jurisdiction }) : "—",
    ],
    [t("wizard.summary.objective"), form.objective || "—"],
    [t("wizard.summary.language"), form.language || "—"],
    [
      t("wizard.summary.relationshipType"),
      form.relationshipType
        ? t(`wizard.relationshipTypes.${form.relationshipType}`, { defaultValue: form.relationshipType })
        : "—",
    ],
    [
      t("wizard.summary.parties"),
      `${form.partyA || "—"} (${
        form.partyACountry ? t(`wizard.countries.${form.partyACountry}`, { defaultValue: form.partyACountry }) : "—"
      })${
        form.hasSecondParty
          ? ` ↔ ${form.partyB || "—"} (${
              form.partyBCountry ? t(`wizard.countries.${form.partyBCountry}`, { defaultValue: form.partyBCountry }) : "—"
            })`
          : ""
      }`,
    ],
    [t("wizard.summary.durationAndDate"), `${form.duration || "—"} · ${form.effectiveDate || "—"}`],
    [t("wizard.summary.amount"), form.amount || "—"],
    [t("wizard.summary.paymentTerms"), form.paymentTerms || "—"],
    [
      t("wizard.summary.clauses"),
      selectedClauses.length
        ? selectedClauses.map((c) => t(`wizard.clauses.${c}`, { defaultValue: c })).join(", ")
        : "—",
    ],
    [t("wizard.summary.context"), form.businessContext || "—"],
    [t("wizard.summary.notes"), form.notes || "—"],
  ];

  const busy = genState === "checking" || genState === "generating";
  const submitted = genState === "submitted";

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
              {WIZARD_STEP_KEYS.map((key, i) => (
                <button
                  type="button"
                  key={key}
                  className={`jw-step-pill${i === currentStep ? " on" : ""}`}
                  onClick={() => attemptNavigateTo(i)}
                >
                  {t(`wizard.steps.${key}`)}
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

            {currentStep === STEP_JURISDICTION && (
              <div className="jw-pane" key="s-jurisdiction">
                <h4 className="jw-h4">{t("wizard.jurisdiction.title")}</h4>
                <p className="jw-subcopy">{t("wizard.jurisdiction.subtitle")}</p>
                <div className="jw-juris-grid">
                  {JURISDICTION_CARDS.map((card) => (
                    <button
                      type="button"
                      key={card.country}
                      className={`jw-juris-card${form.jurisdiction === card.country ? " on" : ""}`}
                      onClick={() => {
                        set("jurisdiction", card.country);
                        setCurrentStep(STEP_NEED);
                      }}
                    >
                      <span className="jw-juris-card__flag" aria-hidden="true">{card.flag}</span>
                      <span className="jw-juris-card__name">
                        {t(`wizard.countries.${card.country}`, { defaultValue: card.country })}
                      </span>
                      <span className="jw-juris-card__cta">{t("wizard.jurisdiction.selectCta")}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    className="jw-juris-card"
                    onClick={() => setOtherJurisdictionOpen(true)}
                  >
                    <span className="jw-juris-card__flag" aria-hidden="true">🌍</span>
                    <span className="jw-juris-card__name">{t("wizard.jurisdiction.otherLabel")}</span>
                    <span className="jw-juris-card__cta">{t("wizard.jurisdiction.otherCta")}</span>
                  </button>
                </div>
                {stepErrors["jurisdiction"] && <div className="jw-field-error">{stepErrors["jurisdiction"]}</div>}
              </div>
            )}

            {currentStep === STEP_NEED && (
              <div className="jw-pane" key="s1">
                <h4 className="jw-h4">{t("wizard.step1.title")}</h4>
                <p className="jw-subcopy">{t("wizard.step1.subtitle")}</p>
                <div className="jw-form-grid">
                  <div className="jw-field full">
                    <label className="jw-label">{t("wizard.step1.documentType")}</label>

                    <div className="jw-doc-browse-toolbar">
                      <input
                        type="search"
                        className="jw-input"
                        placeholder={t("wizard.step1.searchPlaceholder")}
                        value={docSearch}
                        onChange={(e) => setDocSearch(e.target.value)}
                      />
                      <select
                        className="jw-select"
                        value={docCategoryFilter}
                        onChange={(e) => setDocCategoryFilter(e.target.value)}
                      >
                        <option value="all">{t("wizard.step1.allCategories")}</option>
                        {DOCUMENT_CATEGORY_IDS.map((id) => (
                          <option key={id} value={id}>{t(`wizard.categories.${id}.label`)}</option>
                        ))}
                      </select>
                    </div>

                    {form.documentType && (
                      <p className="jw-doc-browse-selected">
                        {t("wizard.step1.selected")} <strong>{selectedDisplayName}</strong>
                      </p>
                    )}
                    {stepErrors["documentType"] && <div className="jw-field-error">{stepErrors["documentType"]}</div>}

                    {catalogByCategory.length === 0 ? (
                      <p className="jw-subcopy">{t("wizard.step1.noResults")}</p>
                    ) : (
                      catalogByCategory.map((cat) => (
                        <div className="jw-doc-category" key={cat.id}>
                          <h5 className="jw-doc-category__title">{cat.heading}</h5>
                          <div className="jw-doctype-grid">
                            {cat.rows.map((row) => {
                              const price = formatCatalogPrice(row);
                              const displayName = getCatalogName(row, i18n.language);
                              const displayDescription = getCatalogDescription(row, i18n.language);
                              return (
                                <button
                                  type="button"
                                  key={row.id}
                                  className={`jw-doctype-card${form.catalogId === row.id ? " on" : ""}`}
                                  onClick={() => {
                                    set("documentType", row.name);
                                    set("catalogId", row.id);
                                  }}
                                >
                                  <span className="jw-doctype-card__name">{displayName}</span>
                                  {displayDescription && (
                                    <span className="jw-doctype-card__desc">{displayDescription}</span>
                                  )}
                                  {price !== null && <span className="jw-doctype-card__price">€{price}</span>}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}

                    <div className="jw-doc-browse-note">
                      <strong>{t("wizard.step1.notSureTitle")}</strong>
                      <p>{t("wizard.step1.notSureBody")}</p>
                    </div>
                  </div>
                  <div className="jw-field full">
                    <label className="jw-label">{t("wizard.step1.objective")}</label>
                    <textarea
                      className="jw-textarea"
                      placeholder={t("wizard.step1.objectivePlaceholder")}
                      value={form.objective}
                      onChange={(e) => set("objective", e.target.value)}
                    />
                    {stepErrors["objective"] && <div className="jw-field-error">{stepErrors["objective"]}</div>}
                  </div>
                </div>
              </div>
            )}

            {currentStep === STEP_PARTIES && (
              <div className="jw-pane" key="s2">
                <h4 className="jw-h4">{t("wizard.step2.title")}</h4>
                <p className="jw-subcopy">{t("wizard.step2.subtitle")}</p>
                <label className="jw-check" style={{ marginBottom: 14 }}>
                  <input
                    type="checkbox"
                    checked={form.hasSecondParty}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setForm((f) => ({
                        ...f,
                        hasSecondParty: checked,
                        // Clear stale values when unchecking so a re-check
                        // later (or a submit right after unchecking) never
                        // carries forward fields the client just hid.
                        ...(checked ? {} : { partyB: "", partyBCountry: "" }),
                      }));
                      setStepErrors((errs) => {
                        if (!("partyB" in errs) && !("partyBCountry" in errs)) return errs;
                        const next = { ...errs };
                        delete next["partyB"];
                        delete next["partyBCountry"];
                        return next;
                      });
                    }}
                  />
                  {t("wizard.step2.hasSecondParty")}
                </label>
                <div className="jw-form-grid">
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step2.partyAName")}</label>
                    <input
                      className="jw-input"
                      value={form.partyA}
                      onChange={(e) => set("partyA", e.target.value)}
                    />
                    {stepErrors["partyA"] && <div className="jw-field-error">{stepErrors["partyA"]}</div>}
                  </div>
                  {form.hasSecondParty && (
                    <div className="jw-field">
                      <label className="jw-label">{t("wizard.step2.partyBName")}</label>
                      <input
                        className="jw-input"
                        value={form.partyB}
                        onChange={(e) => set("partyB", e.target.value)}
                      />
                      {stepErrors["partyB"] && <div className="jw-field-error">{stepErrors["partyB"]}</div>}
                    </div>
                  )}
                  <div className="jw-field">
                    <label className="jw-label">{t("wizard.step2.partyACountry")}</label>
                    <select
                      className="jw-select"
                      value={form.partyACountry}
                      onChange={(e) => set("partyACountry", e.target.value)}
                    >
                      <option value="">{t("wizard.select")}</option>
                      {jurisdictionOptions.map((o) => (
                        <option key={o} value={o}>{t(`wizard.countries.${o}`, { defaultValue: o })}</option>
                      ))}
                    </select>
                    {stepErrors["partyACountry"] && <div className="jw-field-error">{stepErrors["partyACountry"]}</div>}
                  </div>
                  {form.hasSecondParty && (
                    <div className="jw-field">
                      <label className="jw-label">{t("wizard.step2.partyBCountry")}</label>
                      <select
                        className="jw-select"
                        value={form.partyBCountry}
                        onChange={(e) => set("partyBCountry", e.target.value)}
                      >
                        <option value="">{t("wizard.select")}</option>
                        {jurisdictionOptions.map((o) => (
                          <option key={o} value={o}>{t(`wizard.countries.${o}`, { defaultValue: o })}</option>
                        ))}
                      </select>
                      {stepErrors["partyBCountry"] && <div className="jw-field-error">{stepErrors["partyBCountry"]}</div>}
                    </div>
                  )}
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

            {currentStep === STEP_CONTEXT && (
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
                        <option key={o} value={o}>{t(`wizard.relationshipTypes.${o}`, { defaultValue: o })}</option>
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
                          {t(`wizard.clauses.${clause}`, { defaultValue: clause })}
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

            {currentStep === LAST_STEP && (
              <div className="jw-pane" key="s5">
                {genState === "submitted" ? (
                  <div className="jw-submitted">
                    <div className="jw-submitted-icon" aria-hidden="true">
                      ✓
                    </div>
                    <h4 className="jw-h4">{t("wizard.step5.submittedTitle")}</h4>
                    <p className="jw-subcopy">{t("wizard.step5.submittedBody")}</p>
                    {auth.mode === "dashboard" && checkoutPending && (
                      <div className="jw-notice">
                        <span className="jw-spinner" /> {t("wizard.actions.redirectingToPayment")}
                      </div>
                    )}
                    {auth.mode === "dashboard" && checkoutError && (
                      <div className="jw-auth-error" style={{ marginTop: 12 }}>
                        {checkoutError}
                        <div style={{ marginTop: 10 }}>
                          <button
                            type="button"
                            className="jw-btn jw-btn-primary jw-btn-sm"
                            onClick={() => submittedDocId && startCheckout(submittedDocId)}
                          >
                            {t("wizard.actions.retryPayment")}
                          </button>
                        </div>
                      </div>
                    )}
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
                        setCheckoutPending(false);
                        setCheckoutError("");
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
                    {/* Commented out for now — "first document free" discovery offer.
                    {isFirstDocument && (
                      <div className="jw-price-row">
                        <div>
                          <b>{t("wizard.step5.priceLabel")}</b>
                          <div className="jw-note">{t("wizard.step5.priceSub")}</div>
                        </div>
                        <strong>{t("wizard.step5.priceValue")}</strong>
                      </div>
                    )}
                    */}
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
                    className={`jw-btn jw-btn-outline${currentStep === STEP_JURISDICTION ? " jw-hidden-keep" : ""}`}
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
                    disabled={currentStep === STEP_JURISDICTION && !form.jurisdiction}
                    onClick={() => attemptNavigateTo(currentStep + 1)}
                  >
                    {t("wizard.actions.next")}
                  </button>
                )}
                {currentStep === LAST_STEP && genState !== "preview" && !submitted && (
                  <button
                    className="jw-btn jw-btn-primary"
                    onClick={handleGenerate}
                    disabled={busy || !confirmChecked || !allStepsComplete}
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
                    {auth.mode === "dashboard"
                      ? t("wizard.actions.proceedToPayment")
                      : t("wizard.actions.submitForReview")}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {otherJurisdictionOpen && (
        <EnterpriseInquiryModal
          defaultName={auth.mode === "dashboard" ? auth.clientName : ""}
          defaultEmail={auth.mode === "dashboard" ? auth.clientEmail : ""}
          onClose={() => setOtherJurisdictionOpen(false)}
        />
      )}
    </section>
  );
}
