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
// not a hardcoded list — see WizardSection's STEP_NEED. This is just the
// stable list/order of category ids; label + heading text now live in the
// locale files under wizard.categories.<id> so they translate (see
// translation-coverage fix — was hardcoded English before).
export const DOCUMENT_CATEGORY_IDS = ["Creation", "Commercial", "Employment", "Compliance", "International"];

export const JURISDICTIONS = [
  "France",
  "Spain",
  "Italy",
  "UAE",
  "United Kingdom",
  "United States",
  "Algeria",
  "Turkey",
];

// Wizard's new dedicated jurisdiction step (card grid, not a dropdown) —
// a deliberately narrower list than the full JURISDICTIONS array above
// (which stays the source for party-country dropdowns elsewhere). Client
// confirmed these as the real supported set for document generation
// (originally 5 — Morocco/Tunisia swapped for Spain/Italy; USA added
// after, document-generation only, since it was already a supported
// JURISDICTIONS entry); anything else routes to the "Other jurisdiction"
// card instead of a dropdown option. No document count shown per card —
// document_catalog.jurisdictions is null for every row today (Audit 11),
// so there's no real per-country count to display, only invented ones.
//
// Germany/Monaco added for the category × country document pricing model
// — these are the two named-pricing countries this list didn't already
// have. Algeria/United States predate that pricing model and aren't
// among its 7 priced countries, but stay here unchanged (client
// confirmed): they still resolve to the category's default/"Other
// jurisdiction" price at checkout (see resolveDocumentPrice), same as
// any other unlisted country.
export const JURISDICTION_CARDS: { country: string; flag: string }[] = [
  { country: "France", flag: "🇫🇷" },
  { country: "Algeria", flag: "🇩🇿" },
  { country: "Spain", flag: "🇪🇸" },
  { country: "Germany", flag: "🇩🇪" },
  { country: "Italy", flag: "🇮🇹" },
  { country: "UAE", flag: "🇦🇪" },
  { country: "United States", flag: "🇺🇸" },
  { country: "Turkey", flag: "🇹🇷" },
  { country: "Monaco", flag: "🇲🇨" },
];

// Flag glyphs for the full JURISDICTIONS list (JURISDICTION_CARDS above only
// covers the 5 wizard-jurisdiction-step countries) — used anywhere a country
// dropdown wants a flag prefix next to each option, e.g. My Company's
// Country field.
export const COUNTRY_FLAGS: Record<string, string> = {
  France: "🇫🇷",
  Spain: "🇪🇸",
  Italy: "🇮🇹",
  UAE: "🇦🇪",
  "United Kingdom": "🇬🇧",
  "United States": "🇺🇸",
  Algeria: "🇩🇿",
  Turkey: "🇹🇷",
};

// Client confirmed: French by default. Single-choice only — no combined
// "X + Y" values (retired in favor of standalone languages). Turkish added
// alongside the Turkish platform locale (tr) — same 1:1 principle as
// Italian before it: every supported platform language is also a
// document-generation language option. Russian added the same way,
// alongside the Russian platform locale (ru).
export const LANGUAGES = ["French", "English", "Arabic", "Spanish", "Italian", "Turkish", "Russian"];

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
