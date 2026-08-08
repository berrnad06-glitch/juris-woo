export interface AdminClient {
  id: string;
  name: string;
  email: string;
  company: string | null;
  country: string;
  plan: string;
  plan_since: string;
  docs_used_standard: number;
  docs_quota_standard: number;
  docs_used_premium: number;
  docs_quota_premium: number;
  total_docs: number;
  last_activity: string;
}

export const mockClients: AdminClient[] = [
  {
    id: 'usr_101',
    name: 'Sophie Martin',
    email: 'sophie@alphacorp.fr',
    company: 'Alpha SAS',
    country: 'France',
    plan: 'Business',
    plan_since: '2026-06-01',
    docs_used_standard: 3,
    docs_quota_standard: 6,
    docs_used_premium: 1,
    docs_quota_premium: 2,
    total_docs: 4,
    last_activity: '2026-08-07T14:32:00Z',
  },
  {
    id: 'usr_102',
    name: 'James Liu',
    email: 'james@growthco.io',
    company: 'GrowthCo Ltd',
    country: 'United Kingdom',
    plan: 'Premium',
    plan_since: '2026-04-15',
    docs_used_standard: 7,
    docs_quota_standard: 12,
    docs_used_premium: 5,
    docs_quota_premium: 8,
    total_docs: 12,
    last_activity: '2026-08-07T10:15:00Z',
  },
  {
    id: 'usr_103',
    name: 'Fatima Benali',
    email: 'f.benali@consulting.ma',
    company: 'Benali Consulting',
    country: 'Morocco',
    plan: 'Essential',
    plan_since: '2026-07-01',
    docs_used_standard: 2,
    docs_quota_standard: 2,
    docs_used_premium: 0,
    docs_quota_premium: 0,
    total_docs: 2,
    last_activity: '2026-08-06T09:00:00Z',
  },
  {
    id: 'usr_104',
    name: 'Omar Khalid',
    email: 'omar@dubaifin.ae',
    company: 'Dubai Finance Co',
    country: 'UAE',
    plan: 'Business',
    plan_since: '2026-05-20',
    docs_used_standard: 5,
    docs_quota_standard: 6,
    docs_used_premium: 2,
    docs_quota_premium: 2,
    total_docs: 7,
    last_activity: '2026-08-05T11:20:00Z',
  },
  {
    id: 'usr_105',
    name: 'Karim Meziane',
    email: 'karim@algerdist.dz',
    company: 'AlgerDist SARL',
    country: 'Algeria',
    plan: 'Premium',
    plan_since: '2026-03-10',
    docs_used_standard: 4,
    docs_quota_standard: 12,
    docs_used_premium: 2,
    docs_quota_premium: 8,
    total_docs: 6,
    last_activity: '2026-08-08T08:45:00Z',
  },
];
