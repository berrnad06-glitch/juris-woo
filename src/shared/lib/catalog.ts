import { supabase } from '../../lib/supabaseClient';

// Phase R (wizard document-type cards): same read-only, public-select
// pattern as plans.ts — document_catalog has no insert/update/delete
// policy yet, only anon/authenticated select (Phase R1 migration).
export interface CatalogRow {
  id: string;
  name: string;
  price_cents: number | null; // null only for 'custom' tier (quote-based)
  currency: string;
}

export async function fetchCatalog(): Promise<CatalogRow[]> {
  const { data, error } = await supabase
    .from('document_catalog')
    .select('id, name, price_cents, currency')
    .eq('active', true);
  if (error || !data) return [];
  return data as CatalogRow[];
}

// price_cents -> "89" (matches the plain-number-string shape formatAmount
// uses for plans, so callers can keep doing `€${price}`); null (custom
// tier, not reachable from the wizard's fixed DOCUMENT_TYPES list today)
// falls back to null rather than guessing a figure.
export function formatCatalogPrice(row: CatalogRow): string | null {
  if (row.price_cents === null) return null;
  return String(row.price_cents / 100);
}
