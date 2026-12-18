import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { withDocumentCurrency } from "../shared/lib/documentPricing";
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
import { callRedeemMonitoringDocumentCredit } from "../shared/lib/monitoringDocumentCredit";
import {
  fetchCatalog,
  formatDocumentPrice,
  getCatalogName,
  getCatalogDescription,
  parseQuestionSchema,
  type CatalogRow,
  type DynamicField,
  type MilestoneEntry,
  type PartyListEntry,
  type QuestionSchema,
} from "../shared/lib/catalog";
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

// Audit 13 / Per-Document Forms Phase 1: answers to a document type's own
// dynamic fields (document_catalog.question_schema), keyed by field id.
// Kept separate from Form rather than folded in — Form's shape is fixed
// across every document type, this one is entirely schema-driven and
// reset whenever the selected catalog id changes.
type DynamicAnswers = Record<string, string | boolean | string[] | MilestoneEntry[] | PartyListEntry[]>;

// Phase 3: pre-fills any field carrying a `defaultValue` (currently just
// Articles of Association's `duration`) the moment its document type is
// selected — every other field still starts genuinely blank, same as
// Phases 1/2. Takes the just-clicked catalog row directly rather than
// re-deriving questionSchema from state, since the click handler that
// calls this also sets form.catalogId in the same render pass.
function buildInitialDynamicAnswers(row: CatalogRow): DynamicAnswers {
  const schema = parseQuestionSchema(row.question_schema);
  const answers: DynamicAnswers = {};
  for (const f of schema.fields) {
    if (f.defaultValue !== undefined) answers[f.id] = f.defaultValue;
  }
  return answers;
}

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
// Phase 27: the one catalog entry a Legal Monitoring subscription's free
// document credit can redeem — must match redeem-monitoring-document-
// credit's own FREE_CATALOG_ID constant.
const FREE_LEGAL_NOTICE_CATALOG_ID = "mentions_legales";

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
      // Phase 27: an unredeemed free Legal Notice (mentions_legales)
      // document credit from a Legal Monitoring subscription — when true
      // and the client submits that exact document type, submission
      // redeems the credit instead of starting Stripe Checkout.
      hasFreeLegalNoticeCredit: boolean;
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
// Audit 13 / Per-Document Forms Phase 1: hasParties/questionSchema/
// dynamicAnswers added — when a document type has no real "parties"
// concept (question_schema.hasParties === false), the Parties step is
// never validated (it's skipped in the step sequence, see
// attemptNavigateTo/the Next+Back handlers below), and its own required
// dynamic fields are validated on the Context step instead.
function getStepErrors(
  step: number,
  form: Form,
  t: TFunction,
  hasParties: boolean,
  questionSchema: QuestionSchema,
  dynamicAnswers: DynamicAnswers,
): Record<string, string> {
  const required = t("wizard.errors.required");
  const e: Record<string, string> = {};
  if (step === STEP_JURISDICTION && !form.jurisdiction) e["jurisdiction"] = required;
  if (step === STEP_NEED) {
    if (!form.documentType) e["documentType"] = required;
    if (!form.objective.trim()) e["objective"] = required;
  }
  if (step === STEP_PARTIES && hasParties) {
    if (!form.partyA.trim()) e["partyA"] = required;
    if (!form.partyACountry) e["partyACountry"] = required;
    if (form.hasSecondParty) {
      if (!form.partyB.trim()) e["partyB"] = required;
      if (!form.partyBCountry) e["partyBCountry"] = required;
    }
  }
  if (step === STEP_CONTEXT) {
    if (!form.language) e["language"] = required;
    for (const f of questionSchema.fields) {
      if (!f.required || f.type === "checkbox") continue;
      if (f.showIf) {
        const dep = dynamicAnswers[f.showIf.field];
        const visible = f.showIf.equals !== undefined ? dep === f.showIf.equals : !!dep;
        if (!visible) continue;
      }
      const v = dynamicAnswers[f.id];
      const empty = v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
      if (empty) e[f.id] = required;
    }
  }
  return e;
}

// Renders one dynamic-field value for the plain-text preview/summary —
// shared logic, needs the field's type to disambiguate a select's stored
// option value from its display label, an array (checkboxGroup) from a
// single value, etc.
function formatDynamicValue(f: DynamicField, raw: unknown, t: TFunction, catalogId: string): string {
  const base = `wizard.dynamicFields.${catalogId}.${f.id}`;
  // Phase 2: milestoneList's array entries are {name, deliverable, date}
  // objects, not option strings — checked before the generic
  // Array.isArray(checkboxGroup) branch below, which assumes strings.
  if (f.type === "milestoneList") {
    const entries = Array.isArray(raw) ? (raw as MilestoneEntry[]) : [];
    return entries.length
      ? entries.map((m) => `${m.name || "—"} — ${m.deliverable || "—"} (${m.date || "—"})`).join("; ")
      : "—";
  }
  // Phase 3: partyList's array entries are {name, nationalityAddress,
  // shares, contributionType, percentage?} objects — same
  // checked-before-generic-Array.isArray placement as milestoneList above.
  if (f.type === "partyList") {
    const entries = Array.isArray(raw) ? (raw as PartyListEntry[]) : [];
    return entries.length
      ? entries
          .map((p) => {
            const contribution = p.contributionType
              ? t(`wizard.dynamicFields.partyList.contributionTypes.${p.contributionType}`, { defaultValue: p.contributionType })
              : "—";
            const pct = p.percentage ? ` — ${p.percentage}%` : "";
            return `${p.name || "—"} (${p.nationalityAddress || "—"}) — ${p.shares || "—"} shares, ${contribution}${pct}`;
          })
          .join("; ")
      : "—";
  }
  if (Array.isArray(raw)) {
    return raw.length ? raw.map((o) => t(`${base}.options.${o}`, { defaultValue: o })).join(", ") : "—";
  }
  if (typeof raw === "boolean") return raw ? t("wizard.yes") : t("wizard.no");
  if (f.type === "select" && raw) {
    const optionsBase = f.optionsI18nBase ?? `${base}.options`;
    return t(`${optionsBase}.${raw}`, { defaultValue: String(raw) });
  }
  return raw ? String(raw) : "—";
}

// Audit 13 / Per-Document Forms Phase 1: hasParties/questionSchema/
// dynamicAnswers added. For a no-parties document type, the "BETWEEN
// Party A/B" block and the relationship-type line (neither means anything
// for e.g. a Privacy Policy or Meeting Minutes) are omitted entirely
// instead of printing placeholders, and a new block lists that type's own
// answers instead.
function buildPreview(
  form: Form,
  displayDocumentType: string,
  selectedClauses: string[],
  t: TFunction,
  hasParties: boolean,
  questionSchema: QuestionSchema,
  dynamicAnswers: DynamicAnswers,
) {
  const dash = (v: string) => v || "—";
  const country = (v: string) => (v ? t(`wizard.countries.${v}`, { defaultValue: v }) : "—");
  const partiesBlock = hasParties
    ? `${t("wizard.preview.between")}\n- ${dash(form.partyA)} (${country(form.partyACountry)})${
        form.hasSecondParty ? `\n- ${dash(form.partyB)} (${country(form.partyBCountry)})` : ""
      }\n\n`
    : "";
  // Phase 3: hideFields (currently just Employment Contract's
  // relationshipType — B2B/B2C/Mixed means nothing for an
  // employer/employee relationship) drops this line entirely rather than
  // printing a permanent "—".
  const showRelationshipType = hasParties && !questionSchema.hideFields?.includes("relationshipType");
  const relationshipLine = showRelationshipType
    ? `${t("wizard.preview.relationshipType")}: ${
        form.relationshipType ? t(`wizard.relationshipTypes.${form.relationshipType}`, { defaultValue: form.relationshipType }) : "—"
      }\n`
    : "";
  // Fix round: hideFields extended beyond relationshipType — Amount/
  // Payment terms/Clauses/Business context are meaningless for the
  // zero-parties/unilateral document types (Legal Notice, Cookie Policy,
  // etc.) that aren't describing a transaction, so those types now hide
  // whichever of these don't apply instead of always printing them.
  const showAmount = !questionSchema.hideFields?.includes("amount");
  const showPaymentTerms = !questionSchema.hideFields?.includes("paymentTerms");
  const showClauses = !questionSchema.hideFields?.includes("clauses");
  const showBusinessContext = !questionSchema.hideFields?.includes("businessContext");
  const contextBlock = showBusinessContext ? `${t("wizard.preview.context")}\n${dash(form.businessContext)}\n\n` : "";
  const amountLine = showAmount ? `\n- ${t("wizard.preview.amount")}: ${dash(form.amount)}` : "";
  const paymentTermsLine = showPaymentTerms ? `\n- ${t("wizard.preview.paymentTerms")}: ${dash(form.paymentTerms)}` : "";
  const clausesBlock = showClauses
    ? `\n\n${t("wizard.preview.plannedClauses")}\n${selectedClauses.map((c) => "- " + t(`wizard.clauses.${c}`, { defaultValue: c })).join("\n")}`
    : "";
  const dynamicBlock = questionSchema.fields.length
    ? `${t("wizard.dynamicFields.sectionTitle")}\n${questionSchema.fields
        .map((f) => `- ${t(`wizard.dynamicFields.${form.catalogId}.${f.id}.label`)}: ${formatDynamicValue(f, dynamicAnswers[f.id], t, form.catalogId)}`)
        .join("\n")}\n\n`
    : "";
  return `${(displayDocumentType || t("wizard.preview.document")).toUpperCase()}

${partiesBlock}${t("wizard.preview.mainJurisdiction")}: ${country(form.jurisdiction)}
${t("wizard.preview.documentLanguage")}: ${dash(form.language)}
${relationshipLine}
${contextBlock}${dynamicBlock}${t("wizard.preview.mainParameters")}
- ${t("wizard.preview.effectiveDate")}: ${dash(form.effectiveDate)}
- ${t("wizard.preview.duration")}: ${dash(form.duration)}${amountLine}${paymentTermsLine}${clausesBlock}

${t("wizard.preview.draftHeader")}
${t("wizard.preview.draftFooter")}`;
}

export function WizardSection({ auth = { mode: "public" } }: { auth?: WizardAuth }) {
  const { t, i18n } = useTranslation();
  const [currentStep, setCurrentStep] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  // Audit 13 / Per-Document Forms Phase 1: reset whenever the selected
  // catalog id changes (see the document-type card onClick below) so a
  // stale answer from a previously-browsed type never survives into a
  // different one's submission.
  const [dynamicAnswers, setDynamicAnswers] = useState<DynamicAnswers>({});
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
  // Code promo facultatif, vérifié côté serveur par create-document-checkout.
  const [promoCode, setPromoCode] = useState("");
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
  // Audit 13 / Per-Document Forms Phase 1: drives the Parties-step skip
  // and the Context step's dynamic fields — computed early (right after
  // catalogRows) since attemptNavigateTo/allStepsComplete below both need
  // it. See parseQuestionSchema for why an unset/'[]' question_schema
  // always resolves to the generic (hasParties: true, no dynamic fields)
  // shape, unchanged from before.
  const questionSchema = parseQuestionSchema(catalogRows.find((row) => row.id === form.catalogId)?.question_schema);
  const hasParties = questionSchema.hasParties;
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

  // Audit 13 / Per-Document Forms Phase 1: same clear-stale-error
  // behavior as set() above, keyed by the dynamic field's own id instead
  // of a fixed Form key.
  const setDynamicAnswer = (id: string, value: string | boolean | string[] | MilestoneEntry[] | PartyListEntry[]) => {
    setDynamicAnswers((a) => ({ ...a, [id]: value }));
    setStepErrors((errs) => {
      if (!(id in errs)) return errs;
      const next = { ...errs };
      delete next[id];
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
      // Audit 13 / Per-Document Forms Phase 1: the Parties step is
      // skipped entirely for a no-parties document type — never
      // validated, never landed on, even when it falls inside this
      // loop's range (e.g. jumping from Need straight to Context).
      if (s === STEP_PARTIES && !hasParties) continue;
      const errs = getStepErrors(s, form, t, hasParties, questionSchema, dynamicAnswers);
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
  // Audit 13 / Per-Document Forms Phase 1: STEP_PARTIES dropped from this
  // list for a no-parties document type — it's never shown, so it can
  // never legitimately block submission.
  const allStepsComplete = [STEP_JURISDICTION, STEP_NEED, ...(hasParties ? [STEP_PARTIES] : []), STEP_CONTEXT].every(
    (s) => Object.keys(getStepErrors(s, form, t, hasParties, questionSchema, dynamicAnswers)).length === 0,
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
  // Clear, immediate total once both document type and jurisdiction are
  // picked (jurisdiction is always set by the time STEP_NEED is reached —
  // it's step 0 — so this only ever waits on documentType). Same
  // resolveDocumentPrice/formatDocumentPrice pricing already used for the
  // per-card price tags above, just surfaced as one prominent total
  // instead of requiring the client to spot it on a small card.
  const selectedPrice = selectedCatalogRow ? formatDocumentPrice(selectedCatalogRow, form.jurisdiction) : null;
  const selectedIsFreeViaMonitoring =
    auth.mode === "dashboard" && auth.hasFreeLegalNoticeCredit && form.catalogId === FREE_LEGAL_NOTICE_CATALOG_ID;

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
        setGeneratedPreview(buildPreview(form, selectedDisplayName, selectedClauses, t, hasParties, questionSchema, dynamicAnswers));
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
    const result = await callCreateDocumentCheckout(documentId, promoCode.trim());
    if (!result.ok) {
      setCheckoutPending(false);
      setCheckoutError(result.message);
      return;
    }
    window.location.href = result.url;
  };

  // Phase 27: the free-Legal-Notice-credit path — same end state as
  // Stripe Checkout (land on My Documents with ?checkout=success&doc=id
  // so its existing GeneratingModal polling takes over) but no redirect
  // to Stripe at all, since nothing is being charged.
  const redeemFreeDocument = async (documentId: string) => {
    setCheckoutPending(true);
    setCheckoutError("");
    const result = await callRedeemMonitoringDocumentCredit(documentId);
    if (!result.ok) {
      setCheckoutPending(false);
      setCheckoutError(result.message);
      return;
    }
    window.location.href = `/dashboard/documents?checkout=success&doc=${documentId}`;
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
          // Audit 13 / Per-Document Forms Phase 1: a no-parties document
          // type never collected these (the step was skipped) — force
          // null explicitly rather than trust the form's own
          // still-empty-string defaults.
          party_a_name: hasParties ? form.partyA || null : null,
          party_a_country: hasParties ? form.partyACountry || null : null,
          party_b_name: hasParties && form.hasSecondParty ? form.partyB || null : null,
          party_b_country: hasParties && form.hasSecondParty ? form.partyBCountry || null : null,
          relationship_type: showRelationshipType ? form.relationshipType || null : null,
          contract_date: form.effectiveDate || null,
          duration: form.duration || null,
          // Fix round: hidden fields must submit as genuinely empty, not
          // whatever the form's defaults happen to hold — this matters
          // most for clauses, which default to a non-empty preset
          // (DEFAULT_CLAUSES) the client never even sees for these types.
          amount: showAmount ? parseAmount(form.amount) : null,
          payment_terms: showPaymentTerms ? form.paymentTerms || null : null,
          language: form.language || null,
          business_context: showBusinessContext ? form.businessContext || null : null,
          clauses: showClauses ? selectedClauses : [],
          notes: form.notes || null,
          is_premium: isPremiumDoc,
          catalog_id: catalogId,
          status: "pending_payment",
          payment_status: "unpaid",
          type_answers: dynamicAnswers,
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

      if (auth.hasFreeLegalNoticeCredit && catalogId === FREE_LEGAL_NOTICE_CATALOG_ID) {
        await redeemFreeDocument(data.id);
      } else {
        await startCheckout(data.id);
      }
      return;
    }
    setSubmitError("");
    setGenState("submitted");
  };

  // Phase 3: hideFields (currently just Employment Contract) drops just
  // the relationshipType row/field while keeping the rest of the Parties
  // step intact — distinct from hasParties, which drops the whole step.
  const showRelationshipType = hasParties && !questionSchema.hideFields?.includes("relationshipType");
  // Fix round: same hideFields mechanism, extended to the other generic
  // Context fields that don't apply to the zero-parties/unilateral group
  // (Legal Notice, Cookie Policy, etc.) — none of those are transactional
  // documents, so Amount/Payment terms/Clauses read as noise there.
  const showAmount = !questionSchema.hideFields?.includes("amount");
  const showPaymentTerms = !questionSchema.hideFields?.includes("paymentTerms");
  const showClauses = !questionSchema.hideFields?.includes("clauses");
  const showBusinessContext = !questionSchema.hideFields?.includes("businessContext");

  // Audit 13 / Per-Document Forms Phase 1: relationshipType/parties rows
  // dropped for a no-parties document type (neither means anything for
  // e.g. a Privacy Policy), replaced with one row per dynamic field.
  const summary: Array<[string, ReactNode]> = [
    [t("wizard.summary.documentType"), selectedDisplayName || "—"],
    [
      t("wizard.summary.jurisdiction"),
      form.jurisdiction ? t(`wizard.countries.${form.jurisdiction}`, { defaultValue: form.jurisdiction }) : "—",
    ],
    [t("wizard.summary.objective"), form.objective || "—"],
    [t("wizard.summary.language"), form.language || "—"],
    ...(showRelationshipType
      ? ([
          [
            t("wizard.summary.relationshipType"),
            form.relationshipType
              ? t(`wizard.relationshipTypes.${form.relationshipType}`, { defaultValue: form.relationshipType })
              : "—",
          ],
        ] as Array<[string, ReactNode]>)
      : []),
    ...(hasParties
      ? ([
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
        ] as Array<[string, ReactNode]>)
      : []),
    [t("wizard.summary.durationAndDate"), `${form.duration || "—"} · ${form.effectiveDate || "—"}`],
    ...(showAmount ? ([[t("wizard.summary.amount"), form.amount || "—"]] as Array<[string, ReactNode]>) : []),
    ...(showPaymentTerms
      ? ([[t("wizard.summary.paymentTerms"), form.paymentTerms || "—"]] as Array<[string, ReactNode]>)
      : []),
    ...questionSchema.fields.map(
      (f): [string, ReactNode] => [
        t(`wizard.dynamicFields.${form.catalogId}.${f.id}.label`),
        formatDynamicValue(f, dynamicAnswers[f.id], t, form.catalogId),
      ],
    ),
    ...(showClauses
      ? ([
          [
            t("wizard.summary.clauses"),
            selectedClauses.length
              ? selectedClauses.map((c) => t(`wizard.clauses.${c}`, { defaultValue: c })).join(", ")
              : "—",
          ],
        ] as Array<[string, ReactNode]>)
      : []),
    ...(showBusinessContext
      ? ([[t("wizard.summary.context"), form.businessContext || "—"]] as Array<[string, ReactNode]>)
      : []),
    [t("wizard.summary.notes"), form.notes || "—"],
  ];

  const busy = genState === "checking" || genState === "generating";
  const submitted = genState === "submitted";
  // Audit 13 / Per-Document Forms Phase 1: the sidebar pills and progress
  // dots drop the "parties" step entirely for a no-parties document type
  // — real removal from the visible sequence, not just a relabel. `i`
  // stays the real step index (used by attemptNavigateTo/currentStep
  // comparisons); only which entries render is filtered.
  const visibleSteps = WIZARD_STEP_KEYS.map((key, i) => ({ key, i })).filter(
    ({ key }) => hasParties || key !== "parties",
  );

  // Position of the current step among the visible ones. Counting those
  // at or before it, rather than indexOf, keeps the bar sane in the brief
  // moment when currentStep is a step that has just been filtered out.
  const progressPos = Math.max(
    0,
    visibleSteps.filter(({ i }) => i <= currentStep).length - 1,
  );
  const progressPercent = Math.round(
    ((progressPos + 1) / visibleSteps.length) * 100,
  );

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
              {visibleSteps.map(({ key, i }, idx) => {
                const n = idx + 1;
                return (
                <button
                  type="button"
                  key={key}
                  className={`jw-step-pill${i === currentStep ? " on" : ""}`}
                  onClick={() => attemptNavigateTo(i)}
                >
                  {n}. {t(`wizard.steps.${key}`)}
                </button>
                );
              })}
            </div>
          </aside>

          <div className="jw-wizard-card fade-up" style={{ transitionDelay: "0.1s" }}>
            <h2>{t("wizard.card.title")}</h2>
            <p className="jw-note-md">{t("wizard.card.subtitle")}</p>
            {/* Same progress control as "Créer mon entreprise" (client,
                2026-12-11: the two services are to look like one product).
                Counted over visibleSteps, not raw indexes — the parties
                step is skipped for single-party documents, and numbering
                by raw index would show gaps and a total that never
                arrives. */}
            <div className="jw-progress-continuous" style={{ margin: "16px 0 20px" }}>
              <div className="jw-progress-continuous__head">
                <span>
                  {t("wizard.progress.step", {
                    current: progressPos + 1,
                    total: visibleSteps.length,
                  })}
                </span>
                <b>{progressPercent}%</b>
              </div>
              <div className="jw-progress-continuous__track">
                <div
                  className="jw-progress-continuous__fill"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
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

                    <div className="jw-price-summary">
                      {form.documentType ? (
                        <>
                          <span className="jw-price-summary__doc">{selectedDisplayName}</span>
                          {form.jurisdiction && (
                            <span className="jw-price-summary__country">
                              {t(`wizard.countries.${form.jurisdiction}`, { defaultValue: form.jurisdiction })}
                            </span>
                          )}
                          <span className="jw-price-summary__amount">
                            {selectedIsFreeViaMonitoring
                              ? t("wizard.freeLegalNoticeBadge")
                              : selectedPrice !== null
                                ? withDocumentCurrency(selectedPrice ?? "", form.jurisdiction, "en")
                                : "—"}
                          </span>
                        </>
                      ) : (
                        <span className="jw-price-summary__placeholder">{t("wizard.step1.priceAwaitingSelection")}</span>
                      )}
                    </div>
                    {stepErrors["documentType"] && <div className="jw-field-error">{stepErrors["documentType"]}</div>}

                    {catalogByCategory.length === 0 ? (
                      <p className="jw-subcopy">{t("wizard.step1.noResults")}</p>
                    ) : (
                      catalogByCategory.map((cat) => (
                        <div className="jw-doc-category" key={cat.id}>
                          <h5 className="jw-doc-category__title">{cat.heading}</h5>
                          <div className="jw-doctype-grid">
                            {cat.rows.map((row) => {
                              const price = formatDocumentPrice(row, form.jurisdiction);
                              const displayName = getCatalogName(row, i18n.language);
                              const displayDescription = getCatalogDescription(row, i18n.language);
                              // Phase 27: the free Legal Notice credit
                              // from an active Legal Monitoring
                              // subscription — shown as "Free" on its
                              // own card instead of the normal price.
                              const isFreeViaMonitoring =
                                auth.mode === "dashboard" &&
                                auth.hasFreeLegalNoticeCredit &&
                                row.id === FREE_LEGAL_NOTICE_CATALOG_ID;
                              return (
                                <button
                                  type="button"
                                  key={row.id}
                                  className={`jw-doctype-card${form.catalogId === row.id ? " on" : ""}`}
                                  onClick={() => {
                                    set("documentType", row.name);
                                    set("catalogId", row.id);
                                    // Audit 13 / Per-Document Forms Phase 1:
                                    // a stale answer from a previously
                                    // browsed type must never survive
                                    // into a different one's submission.
                                    // Phase 3: seeded from this type's own
                                    // defaultValue fields (if any) instead
                                    // of always starting fully blank.
                                    setDynamicAnswers(buildInitialDynamicAnswers(row));
                                  }}
                                >
                                  <span className="jw-doctype-card__name">{displayName}</span>
                                  {displayDescription && (
                                    <span className="jw-doctype-card__desc">{displayDescription}</span>
                                  )}
                                  {isFreeViaMonitoring ? (
                                    <span className="jw-doctype-card__price jw-doctype-card__price--free">
                                      {t("wizard.freeLegalNoticeBadge")}
                                    </span>
                                  ) : (
                                    price !== null && <span className="jw-doctype-card__price">{withDocumentCurrency(price, form.jurisdiction, "en")}</span>
                                  )}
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

            {currentStep === STEP_PARTIES && hasParties && (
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
                    <label className="jw-label">
                      {questionSchema.partyLabels
                        ? t(`wizard.partyLabels.${questionSchema.partyLabels.a}`)
                        : t("wizard.step2.partyAName")}
                    </label>
                    <input
                      className="jw-input"
                      value={form.partyA}
                      onChange={(e) => set("partyA", e.target.value)}
                    />
                    {stepErrors["partyA"] && <div className="jw-field-error">{stepErrors["partyA"]}</div>}
                  </div>
                  {form.hasSecondParty && (
                    <div className="jw-field">
                      <label className="jw-label">
                        {questionSchema.partyLabels
                          ? t(`wizard.partyLabels.${questionSchema.partyLabels.b}`)
                          : t("wizard.step2.partyBName")}
                      </label>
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
                  {showRelationshipType && (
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
                  )}
                  {showAmount && (
                    <div className="jw-field">
                      <label className="jw-label">{t("wizard.step3.amount")}</label>
                      <input
                        className="jw-input"
                        placeholder={t("wizard.step3.amountPlaceholder")}
                        value={form.amount}
                        onChange={(e) => set("amount", e.target.value)}
                      />
                    </div>
                  )}
                  {showPaymentTerms && (
                    <div className="jw-field">
                      <label className="jw-label">{t("wizard.step3.paymentTerms")}</label>
                      <input
                        className="jw-input"
                        placeholder={t("wizard.step3.paymentTermsPlaceholder")}
                        value={form.paymentTerms}
                        onChange={(e) => set("paymentTerms", e.target.value)}
                      />
                    </div>
                  )}
                  {showBusinessContext && (
                    <div className="jw-field full">
                      <label className="jw-label">{t("wizard.step3.businessContext")}</label>
                      <textarea
                        className="jw-textarea"
                        placeholder={t("wizard.step3.businessContextPlaceholder")}
                        value={form.businessContext}
                        onChange={(e) => set("businessContext", e.target.value)}
                      />
                    </div>
                  )}
                  {showClauses && (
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
                  )}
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

                {/* Audit 13 / Per-Document Forms Phase 1: this document
                    type's own fields (document_catalog.question_schema),
                    added alongside the generic fields above rather than
                    replacing them — none of the 7 types this phase covers
                    need amount/paymentTerms/etc. removed, they just need
                    these on top. */}
                {questionSchema.fields.length > 0 && (
                  <>
                    <h4 className="jw-h4" style={{ marginTop: 28 }}>{t("wizard.dynamicFields.sectionTitle")}</h4>
                    <p className="jw-subcopy">{t("wizard.dynamicFields.sectionSubtitle")}</p>
                    <div className="jw-form-grid">
                      {questionSchema.fields.map((f) => {
                        if (f.showIf) {
                          const dep = dynamicAnswers[f.showIf.field];
                          const visible = f.showIf.equals !== undefined ? dep === f.showIf.equals : !!dep;
                          if (!visible) return null;
                        }
                        const base = `wizard.dynamicFields.${form.catalogId}.${f.id}`;
                        const label = t(`${base}.label`);
                        const placeholder = t(`${base}.placeholder`, { defaultValue: "" });
                        const value = dynamicAnswers[f.id];
                        const isFull =
                          f.type === "textarea" || f.type === "checkboxGroup" || f.type === "milestoneList" || f.type === "partyList";
                        return (
                          <div className={`jw-field${isFull ? " full" : ""}`} key={f.id}>
                            {f.type !== "checkbox" && <label className="jw-label">{label}</label>}
                            {f.type === "text" && (
                              <input
                                className="jw-input"
                                placeholder={placeholder}
                                value={(value as string) ?? ""}
                                onChange={(e) => setDynamicAnswer(f.id, e.target.value)}
                              />
                            )}
                            {f.type === "datetime" && (
                              <input
                                type="datetime-local"
                                className="jw-input"
                                value={(value as string) ?? ""}
                                onChange={(e) => setDynamicAnswer(f.id, e.target.value)}
                              />
                            )}
                            {f.type === "date" && (
                              <input
                                type="date"
                                className="jw-input"
                                value={(value as string) ?? ""}
                                onChange={(e) => setDynamicAnswer(f.id, e.target.value)}
                              />
                            )}
                            {f.type === "textarea" && (
                              <textarea
                                className="jw-textarea"
                                placeholder={placeholder}
                                value={(value as string) ?? ""}
                                onChange={(e) => setDynamicAnswer(f.id, e.target.value)}
                              />
                            )}
                            {f.type === "select" && (
                              <select
                                className="jw-select"
                                value={(value as string) ?? ""}
                                onChange={(e) => setDynamicAnswer(f.id, e.target.value)}
                              >
                                <option value="">{t("wizard.select")}</option>
                                {(f.options ?? []).map((o) => (
                                  <option key={o} value={o}>
                                    {t(`${f.optionsI18nBase ?? `${base}.options`}.${o}`, { defaultValue: o })}
                                  </option>
                                ))}
                              </select>
                            )}
                            {f.type === "checkbox" && (
                              <label className="jw-check">
                                <input
                                  type="checkbox"
                                  checked={!!value}
                                  onChange={(e) => setDynamicAnswer(f.id, e.target.checked)}
                                />
                                {label}
                              </label>
                            )}
                            {f.type === "checkboxGroup" && (
                              <div className="jw-check-list">
                                {(f.options ?? []).map((o) => {
                                  const arr = Array.isArray(value) ? (value as string[]) : [];
                                  return (
                                    <label className="jw-check" key={o}>
                                      <input
                                        type="checkbox"
                                        checked={arr.includes(o)}
                                        onChange={() =>
                                          setDynamicAnswer(f.id, arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o])
                                        }
                                      />
                                      {t(`${base}.options.${o}`, { defaultValue: o })}
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                            {f.type === "milestoneList" && (
                              <div className="jw-milestone-list">
                                {(Array.isArray(value) ? (value as MilestoneEntry[]) : []).map((m, idx) => (
                                  <div className="jw-milestone-row" key={idx} style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap", alignItems: "center" }}>
                                    <input
                                      className="jw-input"
                                      style={{ flex: "1 1 160px" }}
                                      placeholder={t("wizard.dynamicFields.milestoneList.namePlaceholder")}
                                      value={m.name}
                                      onChange={(e) => {
                                        const list = [...(Array.isArray(value) ? (value as MilestoneEntry[]) : [])];
                                        const current = list[idx] ?? { name: "", deliverable: "", date: "" };
                                        list[idx] = { ...current, name: e.target.value };
                                        setDynamicAnswer(f.id, list);
                                      }}
                                    />
                                    <input
                                      className="jw-input"
                                      style={{ flex: "1 1 200px" }}
                                      placeholder={t("wizard.dynamicFields.milestoneList.deliverablePlaceholder")}
                                      value={m.deliverable}
                                      onChange={(e) => {
                                        const list = [...(Array.isArray(value) ? (value as MilestoneEntry[]) : [])];
                                        const current = list[idx] ?? { name: "", deliverable: "", date: "" };
                                        list[idx] = { ...current, deliverable: e.target.value };
                                        setDynamicAnswer(f.id, list);
                                      }}
                                    />
                                    <input
                                      type="date"
                                      className="jw-input"
                                      style={{ flex: "0 1 160px" }}
                                      value={m.date}
                                      onChange={(e) => {
                                        const list = [...(Array.isArray(value) ? (value as MilestoneEntry[]) : [])];
                                        const current = list[idx] ?? { name: "", deliverable: "", date: "" };
                                        list[idx] = { ...current, date: e.target.value };
                                        setDynamicAnswer(f.id, list);
                                      }}
                                    />
                                    <button
                                      type="button"
                                      className="jw-btn-text"
                                      onClick={() => {
                                        const list = (Array.isArray(value) ? (value as MilestoneEntry[]) : []).filter((_, i) => i !== idx);
                                        setDynamicAnswer(f.id, list);
                                      }}
                                    >
                                      {t("wizard.dynamicFields.milestoneList.remove")}
                                    </button>
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  className="jw-btn jw-btn-outline jw-btn-sm"
                                  onClick={() =>
                                    setDynamicAnswer(f.id, [
                                      ...(Array.isArray(value) ? (value as MilestoneEntry[]) : []),
                                      { name: "", deliverable: "", date: "" },
                                    ])
                                  }
                                >
                                  {t("wizard.dynamicFields.milestoneList.add")}
                                </button>
                              </div>
                            )}
                            {f.type === "partyList" && (
                              <div className="jw-milestone-list">
                                {(Array.isArray(value) ? (value as PartyListEntry[]) : []).map((p, idx) => (
                                  <div
                                    className="jw-milestone-row"
                                    key={idx}
                                    style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap", alignItems: "center" }}
                                  >
                                    <input
                                      className="jw-input"
                                      style={{ flex: "1 1 160px" }}
                                      placeholder={t("wizard.dynamicFields.partyList.namePlaceholder")}
                                      value={p.name}
                                      onChange={(e) => {
                                        const list = [...(Array.isArray(value) ? (value as PartyListEntry[]) : [])];
                                        const current = list[idx] ?? { name: "", nationalityAddress: "", shares: "", contributionType: "" };
                                        list[idx] = { ...current, name: e.target.value };
                                        setDynamicAnswer(f.id, list);
                                      }}
                                    />
                                    <input
                                      className="jw-input"
                                      style={{ flex: "1 1 200px" }}
                                      placeholder={t("wizard.dynamicFields.partyList.nationalityAddressPlaceholder")}
                                      value={p.nationalityAddress}
                                      onChange={(e) => {
                                        const list = [...(Array.isArray(value) ? (value as PartyListEntry[]) : [])];
                                        const current = list[idx] ?? { name: "", nationalityAddress: "", shares: "", contributionType: "" };
                                        list[idx] = { ...current, nationalityAddress: e.target.value };
                                        setDynamicAnswer(f.id, list);
                                      }}
                                    />
                                    <input
                                      className="jw-input"
                                      style={{ flex: "0 1 120px" }}
                                      placeholder={t("wizard.dynamicFields.partyList.sharesPlaceholder")}
                                      value={p.shares}
                                      onChange={(e) => {
                                        const list = [...(Array.isArray(value) ? (value as PartyListEntry[]) : [])];
                                        const current = list[idx] ?? { name: "", nationalityAddress: "", shares: "", contributionType: "" };
                                        list[idx] = { ...current, shares: e.target.value };
                                        setDynamicAnswer(f.id, list);
                                      }}
                                    />
                                    <select
                                      className="jw-select"
                                      style={{ flex: "1 1 160px" }}
                                      value={p.contributionType}
                                      onChange={(e) => {
                                        const list = [...(Array.isArray(value) ? (value as PartyListEntry[]) : [])];
                                        const current = list[idx] ?? { name: "", nationalityAddress: "", shares: "", contributionType: "" };
                                        list[idx] = { ...current, contributionType: e.target.value };
                                        setDynamicAnswer(f.id, list);
                                      }}
                                    >
                                      <option value="">{t("wizard.select")}</option>
                                      {["cash", "in_kind", "industry"].map((o) => (
                                        <option key={o} value={o}>
                                          {t(`wizard.dynamicFields.partyList.contributionTypes.${o}`)}
                                        </option>
                                      ))}
                                    </select>
                                    {f.includePercentage && (
                                      <input
                                        className="jw-input"
                                        style={{ flex: "0 1 100px" }}
                                        placeholder={t("wizard.dynamicFields.partyList.percentagePlaceholder")}
                                        value={p.percentage ?? ""}
                                        onChange={(e) => {
                                          const list = [...(Array.isArray(value) ? (value as PartyListEntry[]) : [])];
                                          const current = list[idx] ?? { name: "", nationalityAddress: "", shares: "", contributionType: "" };
                                          list[idx] = { ...current, percentage: e.target.value };
                                          setDynamicAnswer(f.id, list);
                                        }}
                                      />
                                    )}
                                    <button
                                      type="button"
                                      className="jw-btn-text"
                                      onClick={() => {
                                        const list = (Array.isArray(value) ? (value as PartyListEntry[]) : []).filter((_, i) => i !== idx);
                                        setDynamicAnswer(f.id, list);
                                      }}
                                    >
                                      {t("wizard.dynamicFields.milestoneList.remove")}
                                    </button>
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  className="jw-btn jw-btn-outline jw-btn-sm"
                                  onClick={() =>
                                    setDynamicAnswer(f.id, [
                                      ...(Array.isArray(value) ? (value as PartyListEntry[]) : []),
                                      { name: "", nationalityAddress: "", shares: "", contributionType: "" },
                                    ])
                                  }
                                >
                                  {t("wizard.dynamicFields.partyList.add")}
                                </button>
                              </div>
                            )}
                            {stepErrors[f.id] && <div className="jw-field-error">{stepErrors[f.id]}</div>}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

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
                        setDynamicAnswers({});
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
                        setCurrentStep((s) => {
                          const prev = s - 1;
                          // Audit 13 / Per-Document Forms Phase 1: skip
                          // back over the Parties step for a no-parties
                          // document type — it was never shown going
                          // forward either.
                          if (prev === STEP_PARTIES && !hasParties) return STEP_NEED;
                          return Math.max(0, prev);
                        });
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
                    onClick={() =>
                      attemptNavigateTo(currentStep === STEP_NEED && !hasParties ? STEP_CONTEXT : currentStep + 1)
                    }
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
                {currentStep === LAST_STEP && genState === "preview" && auth.mode === "dashboard" && (
                  <input
                    type="text"
                    className="jw-input"
                    aria-label="Code promo"
                    placeholder="Code promo (facultatif)"
                    autoComplete="off"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    style={{ maxWidth: 220 }}
                  />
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
