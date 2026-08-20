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

export const JURISDICTIONS = [
  "France",
  "Morocco",
  "Spain",
  "Tunisia",
  "UAE",
  "United Kingdom",
  "United States",
  "Algeria",
];

// Client confirmed: French by default.
export const LANGUAGES = ["French", "English", "French + English", "French + Arabic"];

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

export const WIZARD_STEPS = ["1. Need", "2. Parties", "3. Context", "4. Verification", "5. Validation"];

export const COUNTRY_TAGS_SHORT = [
  "France",
  "Spain",
  "Morocco",
  "Algeria",
  "Tunisia",
  "UAE",
  "UK",
  "USA",
];

export const COUNTRY_TAGS_LONG = [
  "France",
  "Spain",
  "Morocco",
  "Algeria",
  "Tunisia",
  "UAE",
  "United Kingdom",
  "United States",
];
