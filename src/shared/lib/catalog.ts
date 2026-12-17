import { supabase } from '../../lib/supabaseClient';
import { translateUiText } from '../i18n/uiAutoTranslate';
import { resolveDocumentPrice } from './documentPricing';

// Phase R (wizard document-type cards): same read-only, public-select
// pattern as plans.ts — document_catalog has no insert/update/delete
// policy yet, only anon/authenticated select (Phase R1 migration).
//
// name/description are the English canonical fields (Phase 20b). The
// _fr/_es/_ar columns are per-locale overrides added for the translation
// coverage fix — nullable, so getCatalogName/getCatalogDescription always
// fall back to the English field when a given row has no translation yet.
export interface CatalogRow {
  id: string;
  name: string;
  description: string | null;
  name_fr: string | null;
  name_es: string | null;
  name_ar: string | null;
  description_fr: string | null;
  description_es: string | null;
  description_ar: string | null;
  category: string | null;
  // 'standard' | 'personalized' | 'complex' | 'custom' — fixed per
  // document (see the document_catalog_category_pricing migration). Real
  // price is resolved from this + the wizard's chosen jurisdiction via
  // resolveDocumentPrice (documentPricing.ts), not read directly off
  // price_cents below except as the "Other jurisdiction" fallback.
  complexity_tier: string | null;
  price_cents: number | null; // null only for 'custom' tier (quote-based)
  currency: string;
  // Audit 13 / Per-Document Forms Phase 1: raw jsonb, shape validated by
  // parseQuestionSchema() below. '[]' (the column's own default, still
  // true for every catalog row this phase doesn't touch) means "generic —
  // has parties, no dynamic fields."
  question_schema: unknown;
}

export async function fetchCatalog(): Promise<CatalogRow[]> {
  const { data, error } = await supabase
    .from('document_catalog')
    .select(
      'id, name, description, name_fr, name_es, name_ar, description_fr, description_es, description_ar, category, complexity_tier, price_cents, currency, question_schema',
    )
    .eq('active', true);
  if (error || !data) return [];
  return data as CatalogRow[];
}

// ─── Per-document question schema (Audit 13 / Phase 1) ─────────────────────
//
// Structural definition only (which fields, what type, order, validation) —
// field labels/placeholders/option labels are NOT stored in the DB, they
// live in the app's i18n locale files under wizard.dynamicFields.<catalogId>.*,
// same as every other piece of wizard UI text (see WizardSection.tsx).
// Phase 2 (Audit 13 §6): 'milestoneList' is the one field shape that
// isn't a plain scalar — IT Development Agreement's technical
// specification needs a repeatable milestone name/deliverable/date, not a
// single value. See MilestoneEntry below for its stored shape.
// Phase 3: 'partyList' is a second repeatable-row shape, for the two
// company-formation types (Articles of Association, Shareholders'
// Agreement) whose signing entities are a variable-length list of
// founders/shareholders rather than a fixed Party A/B pair — it replaces
// the Parties step entirely (hasParties: false) rather than sitting
// alongside it. See PartyListEntry below for its stored shape.
export type DynamicFieldType =
  | 'text'
  | 'textarea'
  | 'select'
  | 'checkbox'
  | 'checkboxGroup'
  | 'datetime'
  | 'date'
  | 'milestoneList'
  | 'partyList';

export interface MilestoneEntry {
  name: string;
  deliverable: string;
  date: string;
}

export interface PartyListEntry {
  name: string;
  nationalityAddress: string;
  shares: string;
  contributionType: string;
  // Only collected/rendered when the field's own includePercentage is
  // true (Shareholders' Agreement) — left undefined otherwise (Articles
  // of Association's founders list has no per-founder percentage).
  percentage?: string;
}

export interface DynamicFieldShowIf {
  field: string;
  // When omitted, the condition is "the referenced field is truthy"
  // (used for boolean/checkbox gates like internationalTransfers). When
  // present, the condition is "the referenced field's value === equals"
  // (used for a specific select option, e.g. customerType === 'B2C').
  equals?: string;
}

export interface DynamicField {
  id: string;
  type: DynamicFieldType;
  required?: boolean;
  options?: string[];
  showIf?: DynamicFieldShowIf;
  // Phase 2: lets a field's option labels resolve against a different,
  // already-translated i18n namespace instead of this field's own
  // wizard.dynamicFields.<catalogId>.<fieldId>.options.* — used by
  // nda_international's governingLaw (a jurisdiction dropdown) to reuse
  // the app's existing wizard.countries.* translations rather than
  // duplicating all 7 country names under a new key.
  optionsI18nBase?: string;
  // Phase 3: pre-fills this field's dynamicAnswers entry the moment its
  // document type is selected (see the doc-type card onClick in
  // WizardSection.tsx), rather than leaving it blank like every other
  // field — only used for Articles of Association's `duration`, whose
  // real-world default (99 years) is worth suggesting but must stay
  // editable, not hardcoded as a placeholder that never gets saved.
  defaultValue?: string;
  // Phase 3: partyList only — whether each row also collects a
  // percentage-of-ownership field (Shareholders' Agreement) or not
  // (Articles of Association's founders list has no per-founder %).
  includePercentage?: boolean;
}

export interface QuestionSchema {
  hasParties: boolean;
  fields: DynamicField[];
  // Phase 3: generic Form fields (WizardSection's fixed Context-step
  // fields, e.g. "relationshipType") to hide for this document type —
  // distinct from `fields` (this type's own extra questions). Currently
  // only Employment Contract uses it: B2B/B2C/Mixed is meaningless for an
  // employer/employee relationship.
  hideFields?: string[];
  // Phase 3: relabels the Parties step's "Party A"/"Party B" wording for
  // document types where a more specific role name reads far more
  // naturally (Employer/Employee, Controller/Processor, etc.) — purely a
  // display label, the underlying partyA/partyB form fields and DB
  // columns are unchanged. `a`/`b` are keys under wizard.partyLabels.*.
  partyLabels?: { a: string; b: string };
}

const GENERIC_SCHEMA: QuestionSchema = { hasParties: true, fields: [] };

// The column's default/unmodified shape is a bare '[]' — every catalog
// row this phase doesn't touch. Only a genuine per-type schema (a plain
// object with hasParties/fields) is treated as anything other than
// "generic form, same as before."
export function parseQuestionSchema(raw: unknown): QuestionSchema {
  if (!raw || Array.isArray(raw) || typeof raw !== 'object') return GENERIC_SCHEMA;
  const obj = raw as Record<string, unknown>;
  const fields = Array.isArray(obj['fields']) ? (obj['fields'] as DynamicField[]) : [];
  const hideFields = Array.isArray(obj['hideFields']) ? (obj['hideFields'] as string[]) : undefined;
  const partyLabelsRaw = obj['partyLabels'];
  const partyLabels =
    partyLabelsRaw && typeof partyLabelsRaw === 'object' && !Array.isArray(partyLabelsRaw)
      ? (partyLabelsRaw as { a: string; b: string })
      : undefined;
  // exactOptionalPropertyTypes: an optional property must simply be
  // absent, not present-with-value-undefined — so hideFields/partyLabels
  // are only spread into the result when genuinely set.
  return {
    hasParties: obj['hasParties'] !== false,
    fields,
    ...(hideFields !== undefined ? { hideFields } : {}),
    ...(partyLabels !== undefined ? { partyLabels } : {}),
  };
}

export function getCatalogName(row: CatalogRow, lang: string): string {
  if (lang === 'fr') return row.name_fr || row.name;
  if (lang === 'es' && row.name_es) return row.name_es;
  if (lang === 'ar' && row.name_ar) return row.name_ar;
  // Pas de colonne pour cette langue (it, tr, ru…) : on traduit le nom français
  // avec le dictionnaire d'interface, sinon on garde le nom anglais.
  if (lang !== 'en' && row.name_fr) return translateUiText(row.name_fr, lang) ?? row.name;
  return row.name;
}

export function getCatalogDescription(row: CatalogRow, lang: string): string | null {
  if (lang === 'fr') return row.description_fr || row.description;
  if (lang === 'es' && row.description_es) return row.description_es;
  if (lang === 'ar' && row.description_ar) return row.description_ar;
  if (lang !== 'en' && row.description_fr) return translateUiText(row.description_fr, lang) ?? row.description;
  return row.description;
}

// row.complexity_tier + the wizard's chosen jurisdiction -> "89" (matches
// the plain-number-string shape formatAmount uses for plans, so callers
// can keep doing `€${price}`) — real category × country price via
// resolveDocumentPrice, not the row's own price_cents (that's now only
// the "Other jurisdiction" default). null for a tier resolveDocumentPrice
// doesn't recognize (e.g. 'custom', quote-based).
export function formatDocumentPrice(row: CatalogRow, jurisdiction: string | null | undefined): string | null {
  const price = resolveDocumentPrice(row.complexity_tier, jurisdiction);
  if (!price) return null;
  return String(price.priceCents / 100);
}
