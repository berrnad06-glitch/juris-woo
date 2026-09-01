// Placeholder standard/premium split, pending client confirmation (see
// docs/PROJECT_REQUIREMENTS.md §11 — premium document criteria are not yet
// confirmed). Used only to route quota checks to the right counter, which
// only the old pre-catalog subscription flow still does — every document
// picked from the Phase 20 catalog browse UI goes through the payment-gated
// flow instead, where this is inert. Kept exactly as-is (old English
// display strings) rather than expanded for the ~20-entry catalog.
export const DOCUMENT_TYPE_IS_PREMIUM: Record<string, boolean> = {
  "Service agreement": false,
  "Sales agreement": false,
  "Partnership agreement": true,
  "NDA – Confidentiality": false,
  "Terms & Conditions": false,
  "Freelance agreement": false,
};

// Phase 20: the wizard's document-type step is now a categorized browse UI
// driven directly by `document_catalog` (id/name/description/category),
// not a hardcoded list — see WizardSection's STEP_NEED. This is the
// category filter's id -> label mapping (translated structure from
// juriswoo-documents.html's own <select id="filter"> options, kept in
// English to match the catalog's name/description fields — see Phase 20b).
export const DOCUMENT_CATEGORIES: { id: string; label: string }[] = [
  { id: "Creation", label: "Company Formation" },
  { id: "Commercial", label: "Commercial" },
  { id: "Employment", label: "Employment" },
  { id: "Compliance", label: "GDPR & Compliance" },
  { id: "International", label: "International" },
];

// Full category heading text (used above each grouped grid) — a bit longer
// than the filter dropdown's short labels above, matching the HTML's <h2>s.
export const DOCUMENT_CATEGORY_HEADINGS: Record<string, string> = {
  Creation: "Company Formation & Governance",
  Commercial: "Commercial Contracts",
  Employment: "Employment & HR",
  Compliance: "GDPR & Compliance",
  International: "International",
};

export const JURISDICTIONS = [
  "France",
  "Spain",
  "Italy",
  "UAE",
  "United Kingdom",
  "United States",
  "Algeria",
];

// Wizard's new dedicated jurisdiction step (card grid, not a dropdown) —
// a deliberately narrower list than the full JURISDICTIONS array above
// (which stays the source for party-country dropdowns elsewhere). Client
// confirmed these 5 as the real supported set for now (Morocco/Tunisia
// swapped for Spain/Italy); anything else routes to the "Other
// jurisdiction" card instead of a dropdown option. No document count
// shown per card — document_catalog.jurisdictions is null for every row
// today (Audit 11), so there's no real per-country count to display,
// only invented ones.
export const JURISDICTION_CARDS: { country: string; flag: string }[] = [
  { country: "France", flag: "🇫🇷" },
  { country: "Algeria", flag: "🇩🇿" },
  { country: "Spain", flag: "🇪🇸" },
  { country: "Italy", flag: "🇮🇹" },
  { country: "UAE", flag: "🇦🇪" },
];

// Client confirmed: French by default. Single-choice only — no combined
// "X + Y" values (retired in favor of 5 standalone languages).
export const LANGUAGES = ["French", "English", "Arabic", "Spanish", "Italian"];

export const RELATIONSHIP_TYPES = ["B2B", "B2C", "Mixed partnership"];

export const CLAUSES = [
  "Confidentiality",
  "Termination",
  "GDPR",
  "Intellectual property",
  "Arbitration",
  "Exclusivity",
];

export const DEFAULT_CLAUSES = ["Confidentiality", "Termination", "GDPR"];

// R2: Verification step removed — review is no longer chosen before
// generation, it's requested afterward (next phase).
// Flat-pricing phase: jurisdiction split out of "Need" into its own first
// step (mockup: Pays → Catalogue → Questionnaire → Paiement → Suivi) — 5
// steps now.
export const WIZARD_STEPS = ["1. Jurisdiction", "2. Need", "3. Parties", "4. Context", "5. Validation"];

export const COUNTRY_TAGS_SHORT = [
  "France",
  "Spain",
  "Italy",
  "Algeria",
  "UAE",
  "UK",
  "USA",
];

export const COUNTRY_TAGS_LONG = [
  "France",
  "Spain",
  "Italy",
  "Algeria",
  "UAE",
  "United Kingdom",
  "United States",
];
