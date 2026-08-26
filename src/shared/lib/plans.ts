import { supabase } from '../../lib/supabaseClient';
import type { PlanKey } from '../types/profile';

// Phase 10: the real source of truth for plan pricing/quota figures —
// public.plans, readable by anyone (including anonymous marketing-page
// visitors) via RLS. STRIPE_PRICE_* edge function secrets still exist
// but are no longer what anything reads from; this table is.
export interface PlanRow {
  id: PlanKey;
  display_name: string;
  amount_cents: number | null; // null = custom/negotiated (Enterprise)
  currency: string;
  interval: string;
  quota_standard: number;
  quota_premium: number;
  self_serve_checkout: boolean;
  active: boolean;
  // Phase 11: real entitlement data behind what the pricing cards only used
  // to describe as copy (Audit 8) — the base languages this plan allows
  // (e.g. ["French","English"]) and the jurisdictions included by default.
  allowed_languages: string[];
  fixed_jurisdictions: string[];
  // e.g. 2 for Business ("2 jurisdictions of your choice"); 0 elsewhere.
  choosable_jurisdiction_count: number;
}

const PLAN_ORDER: PlanKey[] = ['essential', 'business', 'premium', 'enterprise'];

// includeInactive: the marketing page only ever wants active === true
// (the default); the admin read-only list wants every row so "Active"
// is a meaningful column instead of a filter that hides its own answer.
export async function fetchPlans(includeInactive = false): Promise<PlanRow[]> {
  let query = supabase
    .from('plans')
    .select(
      'id, display_name, amount_cents, currency, interval, quota_standard, quota_premium, self_serve_checkout, active, allowed_languages, fixed_jurisdictions, choosable_jurisdiction_count',
    );
  if (!includeInactive) query = query.eq('active', true);
  const { data, error } = await query;
  if (error || !data) return [];
  const rows = data as PlanRow[];
  return PLAN_ORDER.map(id => rows.find(r => r.id === id)).filter((r): r is PlanRow => !!r);
}

// amount_cents -> a plain number string ("49"), matching the existing
// locale copy's price field shape so callers can keep using `€${price}`/
// `{price}` the same way they already did with the old hardcoded value.
export function formatAmount(row: PlanRow): string | null {
  if (row.amount_cents === null) return null;
  return String(row.amount_cents / 100);
}
