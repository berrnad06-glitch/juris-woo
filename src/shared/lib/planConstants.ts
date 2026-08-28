import type { PlanKey } from '../types/profile';

// Extracted from dashboard/billing.tsx (Billing cleanup phase) — these
// were originally defined in the billing route file itself, but other
// non-billing consumers (ClientSidebar, admin/clients, admin/plans)
// import them too, so they live in a proper shared module now instead of
// depending on a route file that may be hidden/removed later.
export type { PlanKey };
export const PLAN_KEYS: PlanKey[] = ['essential', 'business', 'premium', 'enterprise'];
export type LocalePlan = { badge: string; name: string; price: string; period: string; desc: string; g1: string[]; g1x: string[]; g2ai: string[]; g2: string[]; cta: string };

export const PLAN_NAMES: Record<PlanKey, string> = {
  essential: 'Essential',
  business: 'Business',
  premium: 'Premium',
  enterprise: 'Enterprise',
};
