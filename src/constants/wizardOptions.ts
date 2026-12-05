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

// The countries JurisWoo publicly says it covers, in the order juriswoo.com
// lists them. One array because the same seven have to appear identically on
// the wizard's jurisdiction step, the login panel and the two homepage tag
// rows — four copies that had each drifted (Algeria/USA/Germany shown here
// but not on the public site, UK shown on the site but not here).
//
// `short` is the compact label for narrow tag rows; `country` is the key the
// rest of the app stores and the one wizard.countries.<key> translates by, so
// it must stay the canonical English name.
//
// Not the same list as JURISDICTIONS above, which stays broader on purpose:
// that one feeds party-country and lawyer-jurisdiction dropdowns, where the
// country describes where a person is, not where JurisWoo sells.
export const SUPPORTED_COUNTRIES: { country: string; flag: string; short: string }[] = [
  { country: "France", flag: "🇫🇷", short: "France" },
  { country: "United Kingdom", flag: "🇬🇧", short: "UK" },
  { country: "UAE", flag: "🇦🇪", short: "UAE" },
  { country: "Spain", flag: "🇪🇸", short: "Spain" },
  { country: "Italy", flag: "🇮🇹", short: "Italy" },
  { country: "Monaco", flag: "🇲🇨", short: "Monaco" },
  { country: "Turkey", flag: "🇹🇷", short: "Turkey" },
];

// Wizard's dedicated jurisdiction step (card grid, not a dropdown). Anything
// outside this list routes to the "Other jurisdiction" card. No document
// count shown per card — document_catalog.jurisdictions is null for every row
// today (Audit 11), so there's no real per-country count to display.
//
// NOTE — United Kingdom has no entry in DOCUMENT_COUNTRY_PRICES, so a UK
// document currently charges the category default (€89/129/199) instead of a
// UK country price. Needs Stripe price ids from the client.
export const JURISDICTION_CARDS: { country: string; flag: string }[] = SUPPORTED_COUNTRIES.map(
  ({ country, flag }) => ({ country, flag }),
);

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

// Homepage tag rows — Hero uses the compact labels, InternationalSection the
// full names.
export const COUNTRY_TAGS_SHORT = SUPPORTED_COUNTRIES.map((c) => c.short);

export const COUNTRY_TAGS_LONG = SUPPORTED_COUNTRIES.map((c) => c.country);
