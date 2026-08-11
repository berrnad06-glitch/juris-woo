// TODO: replace with real Supabase client SDK reads (RLS-scoped to authenticated user)

export type ClientDocStatus =
  | 'submitted'
  | 'generating'
  | 'under_review'
  | 'specialist_review'
  | 'approved'
  | 'rejected'
  | 'delivered';

export interface ClientDocument {
  id: string;
  status: ClientDocStatus;
  document_type: string;
  language: string;
  jurisdiction: string;
  created_at: string;
  parties: {
    party_a: string;
    party_b: string | null;
  };
  review_note?: string;
}

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  plan: 'Essential' | 'Business' | 'Premium' | 'Enterprise';
  docs_used_standard: number;
  docs_quota_standard: number;
  docs_used_premium: number;
  docs_quota_premium: number;
}

export const mockClientUser: ClientUser = {
  id: 'usr_101',
  name: 'Sophie Martin',
  email: 'sophie@alphacorp.fr',
  plan: 'Business',
  docs_used_standard: 3,
  docs_quota_standard: 6,
  docs_used_premium: 1,
  docs_quota_premium: 2,
};

export const mockMyDocuments: ClientDocument[] = [
  {
    id: 'req_006',
    status: 'submitted',
    document_type: 'Freelance agreement',
    language: 'French',
    jurisdiction: 'France',
    created_at: '2026-08-11T08:10:00Z',
    parties: { party_a: 'Alpha SAS', party_b: 'Marie Leclerc' },
  },
  {
    id: 'req_001',
    status: 'under_review',
    document_type: 'Partnership agreement',
    language: 'French',
    jurisdiction: 'France / Morocco',
    created_at: '2026-08-07T14:32:00Z',
    parties: { party_a: 'Alpha SAS', party_b: 'Beta Trading LLC' },
  },
  {
    id: 'req_007',
    status: 'specialist_review',
    document_type: 'Distribution agreement',
    language: 'French',
    jurisdiction: 'Algeria',
    created_at: '2026-08-05T10:00:00Z',
    parties: { party_a: 'Alpha SAS', party_b: 'AlgerDist SARL' },
  },
  {
    id: 'req_008',
    status: 'approved',
    document_type: 'NDA / Confidentiality',
    language: 'English',
    jurisdiction: 'United Kingdom',
    created_at: '2026-08-02T09:00:00Z',
    parties: { party_a: 'Alpha SAS', party_b: 'UK Partner Ltd' },
  },
  {
    id: 'req_003',
    status: 'delivered',
    document_type: 'Service agreement',
    language: 'French',
    jurisdiction: 'France',
    created_at: '2026-08-06T09:00:00Z',
    parties: { party_a: 'Alpha SAS', party_b: 'TechStart SARL' },
  },
  {
    id: 'req_009',
    status: 'rejected',
    document_type: 'Terms & Conditions',
    language: 'French',
    jurisdiction: 'France',
    created_at: '2026-07-28T11:00:00Z',
    parties: { party_a: 'Alpha SAS', party_b: null },
    review_note:
      'Document falls outside standard scope. Our team has reached out by email with recommendations.',
  },
];
