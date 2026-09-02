import { supabase } from '../../lib/supabaseClient';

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
  price_cents: number | null; // null only for 'custom' tier (quote-based)
  currency: string;
}

export async function fetchCatalog(): Promise<CatalogRow[]> {
  const { data, error } = await supabase
    .from('document_catalog')
    .select(
      'id, name, description, name_fr, name_es, name_ar, description_fr, description_es, description_ar, category, price_cents, currency',
    )
    .eq('active', true);
  if (error || !data) return [];
  return data as CatalogRow[];
}

export function getCatalogName(row: CatalogRow, lang: string): string {
  if (lang === 'fr') return row.name_fr || row.name;
  if (lang === 'es') return row.name_es || row.name;
  if (lang === 'ar') return row.name_ar || row.name;
  return row.name;
}

export function getCatalogDescription(row: CatalogRow, lang: string): string | null {
  if (lang === 'fr') return row.description_fr || row.description;
  if (lang === 'es') return row.description_es || row.description;
  if (lang === 'ar') return row.description_ar || row.description;
  return row.description;
}

// price_cents -> "89" (matches the plain-number-string shape formatAmount
// uses for plans, so callers can keep doing `€${price}`); null (custom
// tier — none of the flat-EUR-89 catalog rows use it today) falls back to
// null rather than guessing a figure.
export function formatCatalogPrice(row: CatalogRow): string | null {
  if (row.price_cents === null) return null;
  return String(row.price_cents / 100);
}
