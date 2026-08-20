// TODO: replace with real Supabase client SDK reads (RLS-scoped to authenticated user)
// Document data itself now lives in the shared store (src/shared/mock/documents.ts) —
// this file only keeps the client profile/quota seeds.

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  company: string;
  country: string;
  role: 'client';
  plan: 'Essential' | 'Business' | 'Premium' | 'Enterprise';
  docs_used_standard: number;
  docs_quota_standard: number;
  docs_used_premium: number;
  docs_quota_premium: number;
}

// Shared password for all seeded demo client accounts.
export const CLIENT_PASSWORD = 'Client@123';

export const mockClientUsers: ClientUser[] = [
  {
    id: 'usr_101',
    name: 'Sophie Martin',
    email: 'sophie@alphacorp.fr',
    company: 'Alpha SAS',
    country: 'France',
    role: 'client',
    plan: 'Business',
    docs_used_standard: 3,
    docs_quota_standard: 6,
    docs_used_premium: 1,
    docs_quota_premium: 2,
  },
  {
    id: 'usr_102',
    name: 'James Liu',
    email: 'james@growthco.io',
    company: 'GrowthCo Ltd',
    country: 'United Kingdom',
    role: 'client',
    plan: 'Premium',
    docs_used_standard: 7,
    docs_quota_standard: 12,
    docs_used_premium: 5,
    docs_quota_premium: 8,
  },
  {
    id: 'usr_103',
    name: 'Fatima Benali',
    email: 'f.benali@consulting.ma',
    company: 'Benali Consulting',
    country: 'Morocco',
    role: 'client',
    plan: 'Essential',
    docs_used_standard: 2,
    docs_quota_standard: 2,
    docs_used_premium: 0,
    docs_quota_premium: 0,
  },
  {
    id: 'usr_104',
    name: 'Omar Khalid',
    email: 'omar@dubaifin.ae',
    company: 'Dubai Finance Co',
    country: 'UAE',
    role: 'client',
    plan: 'Business',
    docs_used_standard: 5,
    docs_quota_standard: 6,
    docs_used_premium: 2,
    docs_quota_premium: 2,
  },
  {
    id: 'usr_105',
    name: 'Karim Meziane',
    email: 'karim@algerdist.dz',
    company: 'AlgerDist SARL',
    country: 'Algeria',
    role: 'client',
    plan: 'Premium',
    docs_used_standard: 4,
    docs_quota_standard: 12,
    docs_used_premium: 2,
    docs_quota_premium: 8,
  },
];
