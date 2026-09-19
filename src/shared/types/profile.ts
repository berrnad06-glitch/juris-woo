export type PlanKey = 'essential' | 'business' | 'premium' | 'enterprise';

// Mirrors the public.profiles table (Phase 2). Replaces the old
// mock-only ClientUser type — this is a real row now, not a seed.
export interface Profile {
  id: string;
  name: string;
  email: string;
  company: string | null;
  country: string | null;
  role: 'client';
  // null: signup hasn't implied a plan since real billing (Phase 9) went
  // live — no active subscription yet, not "on Essential for free".
  plan: PlanKey | null;
  docs_used_standard: number;
  docs_quota_standard: number;
  docs_used_premium: number;
  docs_quota_premium: number;
  status: 'active' | 'deactivated';
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  subscription_status: string | null;
  current_period_end: string | null;
  // Client's own picks toward plans.choosable_jurisdiction_count (e.g.
  // Business's "2 jurisdictions of your choice") — server-enforced against
  // the plan by enforce_selected_jurisdictions (Phase 11).
  selected_jurisdictions: string[];
  // null normally; an admin-set custom jurisdiction list (Enterprise "custom
  // scope") that bypasses plan defaults entirely when non-null. Admin-only
  // write, enforced by enforce_profile_column_restrictions.
  jurisdiction_override: string[] | null;
  // Phase 27: an unredeemed free Legal Notice document, granted when a
  // Legal Monitoring subscription starts (replaces the old 14-day Stripe
  // trial) — see redeem-monitoring-document-credit.
  free_legal_notice_credit: boolean;
}
