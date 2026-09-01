export const DOCUMENT_TYPES = [
  "Service agreement",
  "Sales agreement",
  "Partnership agreement",
  "NDA – Confidentiality",
  "Terms & Conditions",
  "Freelance agreement",
];

// Placeholder standard/premium split, pending client confirmation (see
// docs/PROJECT_REQUIREMENTS.md §11 — premium document criteria are not yet
// confirmed). Used only to route quota checks to the right counter.
export const DOCUMENT_TYPE_IS_PREMIUM: Record<string, boolean> = {
  "Service agreement": false,
  "Sales agreement": false,
  "Partnership agreement": true,
  "NDA – Confidentiality": false,
  "Terms & Conditions": false,
  "Freelance agreement": false,
};

// R2: static mapping from each existing wizard dropdown option to its
// `document_catalog.id` — used at submit time to attach `catalog_id` so
// the new payment-gated flow knows what to charge. IT Development
// Agreement has no wizard entry yet (AI-recommendation phase adds it) so
// it's deliberately absent here even though it's seeded in the catalog.
export const DOCUMENT_TYPE_TO_CATALOG_ID: Record<string, string> = {
  "Service agreement": "service_agreement",
  "Sales agreement": "sales_agreement",
  "Partnership agreement": "partnership_agreement",
  "NDA – Confidentiality": "nda_confidentiality",
  "Terms & Conditions": "terms_and_conditions",
  "Freelance agreement": "freelance_agreement",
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
