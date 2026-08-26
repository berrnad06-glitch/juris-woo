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
}
