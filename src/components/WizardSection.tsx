import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CLAUSES,
  DEFAULT_CLAUSES,
  DOCUMENT_TYPES,
  JURISDICTIONS,
  LANGUAGES,
  RELATIONSHIP_TYPES,
  WIZARD_STEPS,
} from "../constants/wizardOptions";
import { WP_LINKS } from "../constants/wpLinks";

type GenState =
  | "idle"
  | "checking"
  | "gate_login"
  | "gate_no_plan"
  | "gate_quota"
  | "generating"
  | "preview"
  | "submitted";

type DevAuth = "active" | "quota_exceeded" | "no_plan" | "not_logged_in";

type Form = {
  documentType: string;
  jurisdiction: string;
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
};

const EMPTY_FORM: Form = {
  documentType: "",
  jurisdiction: "",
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
};

type AccessResult = {
  status: "ok" | "not_logged_in" | "no_plan" | "quota_exceeded";
  plan?: string;
  docsUsed?: number;
  docsQuota?: number;
};

/**
 * STUB — TODO: replace with Supabase Auth session check
 * Returns: { status: 'ok'|'not_logged_in'|'no_plan'|'quota_exceeded', plan?, docsUsed?, docsQuota? }
 */
function checkAccess(devAuthSimulator: DevAuth): AccessResult {
  switch (devAuthSimulator) {
    case "not_logged_in":
      return { status: "not_logged_in" };
    case "no_plan":
      return { status: "no_plan" };
    case "quota_exceeded":
      return { status: "quota_exceeded", plan: "Business", docsUsed: 6, docsQuota: 6 };
    default:
      return { status: "ok", plan: "Business", docsUsed: 3, docsQuota: 6 };
  }
}

function buildPreview(form: Form, selectedClauses: string[]) {
  const dash = (v: string) => v || "—";
  return `${(form.documentType || "Document").toUpperCase()}

Between:
- ${dash(form.partyA)} (${dash(form.partyACountry)})
- ${dash(form.partyB)} (${dash(form.partyBCountry)})

Main jurisdiction: ${dash(form.jurisdiction)}
Document language: ${dash(form.language)}
Relationship type: ${dash(form.relationshipType)}

Context:
${dash(form.businessContext)}

Main parameters:
- Effective date: ${dash(form.effectiveDate)}
- Duration: ${dash(form.duration)}
- Amount / value: ${dash(form.amount)}
- Payment terms: ${dash(form.paymentTerms)}

Planned clauses:
${selectedClauses.map((c) => "- " + c).join("\n")}

JurisWoo draft (AI-generated):
This draft was prepared from the information provided above. It will be reviewed by JurisWoo's legal team before delivery — no AI draft reaches you unchecked.`;
}

export function WizardSection() {
  const [currentStep, setCurrentStep] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [selectedClauses, setSelectedClauses] = useState<string[]>(DEFAULT_CLAUSES);
  const [genState, setGenState] = useState<GenState>("idle");
  const [generatedPreview, setGeneratedPreview] = useState("");
  const [access, setAccess] = useState<AccessResult | null>(null);
  // DEV ONLY
  const [devAuthSimulator, setDevAuthSimulator] = useState<DevAuth>("active");

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toggleClause = (clause: string) =>
    setSelectedClauses((cs) =>
      cs.includes(clause) ? cs.filter((c) => c !== clause) : [...cs, clause],
    );

  const handleGenerate = () => {
    setGenState("checking");
    window.setTimeout(() => {
      const result = checkAccess(devAuthSimulator);
      setAccess(result);
      if (result.status === "not_logged_in") return setGenState("gate_login");
      if (result.status === "no_plan") return setGenState("gate_no_plan");
      if (result.status === "quota_exceeded") return setGenState("gate_quota");
      setGenState("generating");
      window.setTimeout(() => {
        setGeneratedPreview(buildPreview(form, selectedClauses));
        setGenState("preview");
      }, 1100);
    }, 500);
  };

  const summary: Array<[string, string]> = [
    ["Document type", form.documentType || "—"],
    ["Jurisdiction", form.jurisdiction || "—"],
    ["Language", form.language || "—"],
    ["Parties", `${form.partyA || "—"} ↔ ${form.partyB || "—"}`],
    [
      "Duration and effective date",
      `${form.duration || "—"} · ${form.effectiveDate || "—"}`,
    ],
    ["Selected clauses", selectedClauses.length ? selectedClauses.join(", ") : "—"],
    ["Context", form.businessContext || "—"],
  ];

  const busy = genState === "checking" || genState === "generating";
  const submitted = genState === "submitted";

  return (
    <section className="jw-section" id="wizard" style={{ padding: "40px 0" }}>
      <div className="jw-container">
        <div className="jw-section-head fade-up">
          <h2 className="jw-h2">Complete the form to generate your document</h2>
          <p className="jw-h2-sub">
            This wizard collects everything needed. No account check until the final Generate step —
            explore freely.
          </p>
        </div>

        <div className="jw-wizard-layout">
          <aside className="jw-aside fade-up">
            <h3>Create a document</h3>
            <p>A short, readable, reassuring flow for SMEs.</p>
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
            {/* DEV ONLY — remove before production (Asher). Controls checkAccess() stub result. */}
            <details className="jw-dev">
              <summary>DEV: Simulate WP auth state</summary>
              <select
                className="jw-select"
                value={devAuthSimulator}
                onChange={(e) => setDevAuthSimulator(e.target.value as DevAuth)}
              >
                <option value="active">active plan</option>
                <option value="quota_exceeded">quota exceeded</option>
                <option value="no_plan">no plan</option>
                <option value="not_logged_in">not logged in</option>
              </select>
            </details>

            <h2>JurisWoo Generator</h2>
            <p className="jw-note-md">
              Complete the essential information before generating the document.
            </p>
            <div className="jw-progress lg" style={{ margin: "16px 0 20px" }}>
              {[0, 1, 2, 3].map((i) => (
                <i key={i} className={i <= currentStep ? "on" : ""} />
              ))}
            </div>

            {currentStep === 0 && (
              <div className="jw-pane" key="s1">
                <h4 className="jw-h4">Main context</h4>
                <p className="jw-subcopy">
                  Define the document framework so the drafting can adapt correctly.
                </p>
                <div className="jw-form-grid">
                  <div className="jw-field">
                    <label className="jw-label">Document type</label>
                    <select
                      className="jw-select"
                      value={form.documentType}
                      onChange={(e) => set("documentType", e.target.value)}
                    >
                      <option value="">Select…</option>
                      {DOCUMENT_TYPES.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">Main jurisdiction</label>
                    <select
                      className="jw-select"
                      value={form.jurisdiction}
                      onChange={(e) => set("jurisdiction", e.target.value)}
                    >
                      <option value="">Select…</option>
                      {JURISDICTIONS.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">Document language</label>
                    <select
                      className="jw-select"
                      value={form.language}
                      onChange={(e) => set("language", e.target.value)}
                    >
                      {LANGUAGES.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">Relationship type</label>
                    <select
                      className="jw-select"
                      value={form.relationshipType}
                      onChange={(e) => set("relationshipType", e.target.value)}
                    >
                      <option value="">Select…</option>
                      {RELATIONSHIP_TYPES.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div className="jw-field full">
                    <label className="jw-label">Business context</label>
                    <textarea
                      className="jw-textarea"
                      placeholder="Example: consulting assignment, goods sale, commercial partnership, distribution, etc."
                      value={form.businessContext}
                      onChange={(e) => set("businessContext", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {currentStep === 1 && (
              <div className="jw-pane" key="s2">
                <h4 className="jw-h4">Parties involved</h4>
                <p className="jw-subcopy">Enter the key information about the signing entities.</p>
                <div className="jw-form-grid">
                  <div className="jw-field">
                    <label className="jw-label">Party A name</label>
                    <input
                      className="jw-input"
                      value={form.partyA}
                      onChange={(e) => set("partyA", e.target.value)}
                    />
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">Party B name</label>
                    <input
                      className="jw-input"
                      value={form.partyB}
                      onChange={(e) => set("partyB", e.target.value)}
                    />
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">Party A country</label>
                    <input
                      className="jw-input"
                      value={form.partyACountry}
                      onChange={(e) => set("partyACountry", e.target.value)}
                    />
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">Party B country</label>
                    <input
                      className="jw-input"
                      value={form.partyBCountry}
                      onChange={(e) => set("partyBCountry", e.target.value)}
                    />
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">Effective date</label>
                    <input
                      className="jw-input"
                      type="date"
                      value={form.effectiveDate}
                      onChange={(e) => set("effectiveDate", e.target.value)}
                    />
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">Duration</label>
                    <input
                      className="jw-input"
                      placeholder="e.g. 12 months"
                      value={form.duration}
                      onChange={(e) => set("duration", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {currentStep === 2 && (
              <div className="jw-pane" key="s3">
                <h4 className="jw-h4">Clauses and parameters</h4>
                <p className="jw-subcopy">
                  Choose the key elements that should appear in the document.
                </p>
                <div className="jw-form-grid">
                  <div className="jw-field">
                    <label className="jw-label">Amount / value</label>
                    <input
                      className="jw-input"
                      placeholder="e.g. EUR 12,000"
                      value={form.amount}
                      onChange={(e) => set("amount", e.target.value)}
                    />
                  </div>
                  <div className="jw-field">
                    <label className="jw-label">Payment terms</label>
                    <input
                      className="jw-input"
                      placeholder="e.g. 30 days end of month"
                      value={form.paymentTerms}
                      onChange={(e) => set("paymentTerms", e.target.value)}
                    />
                  </div>
                  <div className="jw-field full">
                    <label className="jw-label">Clauses to include</label>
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
                    <label className="jw-label">Special notes</label>
                    <textarea
                      className="jw-textarea"
                      placeholder="Add any specific constraints, scope details, territory, or useful context here."
                      value={form.notes}
                      onChange={(e) => set("notes", e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {currentStep === 3 && (
              <div className="jw-pane" key="s4">
                {genState === "submitted" ? (
                  <div className="jw-submitted">
                    <div className="jw-submitted-icon" aria-hidden="true">✓</div>
                    <h4 className="jw-h4">Request submitted successfully</h4>
                    <p className="jw-subcopy">
                      Your document is being reviewed by our legal team. You will receive the
                      final, ready-to-use document by email once approved.
                    </p>
                    <div className="jw-submitted-meta">
                      <div className="jw-submitted-row">
                        <span>Estimated delivery</span>
                        <b>Within 48 business hours</b>
                      </div>
                      <div className="jw-submitted-row">
                        <span>What happens next</span>
                        <b>Legal review → final document → email delivery</b>
                      </div>
                    </div>
                    <button
                      className="jw-btn-text"
                      style={{ marginTop: 18 }}
                      onClick={() => {
                        setGenState("idle");
                        setGeneratedPreview("");
                      }}
                    >
                      ← Start a new document
                    </button>
                  </div>
                ) : genState !== "preview" ? (
                  <>
                    <h4 className="jw-h4">Review before generation</h4>
                    <p className="jw-subcopy">
                      Check the summarized information below, then generate a draft preview.
                    </p>
                    <div className="jw-summary">
                      {summary.map(([label, value]) => (
                        <div className="jw-summary-row" key={label}>
                          <span>{label}</span>
                          <div>{value}</div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <h4 className="jw-h4">Draft preview</h4>
                    <p className="jw-subcopy">
                      This is an AI-generated draft. Review it, then submit — our legal team
                      will check it before delivering the final document to you.
                    </p>
                    <div className="jw-success">
                      <span aria-hidden="true">✓</span>
                      Draft generated — submit below to start the legal review.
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
                      ← Edit and regenerate
                    </button>
                  </>
                )}

                {genState === "gate_login" && (
                  <div className="jw-gate">
                    <span aria-hidden="true">🔒</span>
                    <div>
                      <b>You need to be logged in.</b>
                      <p>Log in to your JurisWoo account to generate this document.</p>
                      <Link className="jw-btn jw-btn-primary jw-btn-sm" to="/login">
                        Log in to JurisWoo
                      </Link>
                    </div>
                  </div>
                )}

                {genState === "gate_no_plan" && (
                  <div className="jw-gate">
                    <span aria-hidden="true">💳</span>
                    <div>
                      <b>No active plan.</b>
                      <p>
                        Document generation is included in JurisWoo's paid packages. Choose a plan
                        to continue.
                      </p>
                      <Link className="jw-btn jw-btn-primary jw-btn-sm" to="/pricing">
                        View packages
                      </Link>
                    </div>
                  </div>
                )}

                {genState === "gate_quota" && (
                  <div className="jw-gate">
                    <span aria-hidden="true">⚠️</span>
                    <div>
                      <b>Monthly quota reached.</b>
                      <p>
                        You've used {access?.docsUsed} of {access?.docsQuota} documents this month.
                        Add an extra document to continue.
                      </p>
                      <a className="jw-btn jw-btn-primary jw-btn-sm" href={WP_LINKS.addOn}>
                        Buy an additional document
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="jw-actions">
              <span className="jw-note">
                {currentStep === 3 && genState !== "idle"
                  ? ""
                  : "Steps: context • parties • clauses • review"}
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
                    Previous
                  </button>
                )}
                {currentStep < 3 && (
                  <button
                    className="jw-btn jw-btn-primary"
                    onClick={() => setCurrentStep((s) => Math.min(3, s + 1))}
                  >
                    Next
                  </button>
                )}
                {currentStep === 3 && genState !== "preview" && !submitted && (
                  <button
                    className="jw-btn jw-btn-primary"
                    onClick={handleGenerate}
                    disabled={busy}
                  >
                    {genState === "checking" && (
                      <>
                        <span className="jw-spinner" /> Checking…
                      </>
                    )}
                    {genState === "generating" && (
                      <>
                        <span className="jw-spinner" /> Building your draft…
                      </>
                    )}
                    {!busy && "Preview draft"}
                  </button>
                )}
                {currentStep === 3 && genState === "preview" && (
                  <button
                    className="jw-btn jw-btn-primary"
                    onClick={() => setGenState("submitted")}
                  >
                    Submit for review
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
