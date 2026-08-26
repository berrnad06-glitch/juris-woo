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
  plan: PlanKey;
  docs_used_standard: number;
  docs_quota_standard: number;
  docs_used_premium: number;
  docs_quota_premium: number;
  status: 'active' | 'deactivated';
}
