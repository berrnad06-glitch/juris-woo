// TODO: replace with GET /api/document-requests once a real backend exists.
// Unified status vocabulary shared by admin, lawyer, and client portals —
// do not fork a second parallel enum; map to friendlier labels at the display layer instead.
export type DocStatus =
  | 'received'
  | 'generating'
  | 'pending_review'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'escalated'
  | 'delivered';

export interface StatusHistoryEntry {
  status: DocStatus;
  by: string;
  by_role: 'admin' | 'lawyer' | 'system';
  at: string;
  note?: string;
}

export interface DocumentClient {
  id: string;
  name: string;
  email: string;
  plan: string;
  docs_used_standard: number;
  docs_quota_standard: number;
  docs_used_premium: number;
  docs_quota_premium: number;
}

export interface JurisDocument {
  id: string;
  status: DocStatus;
  document_type: string;
  language: string;
  jurisdiction: string;
  created_at: string;
  client: DocumentClient;
  parties: {
    party_a: string;
    party_a_country: string;
    party_b: string | null;
    party_b_country: string | null;
  };
  terms: {
    effective_date: string;
    duration: string | null;
    amount: string | null;
    payment_terms: string | null;
  };
  clauses: string[];
  business_context: string;
  notes: string;
  generated_draft: string;
  assigned_to: string | null;
  review_notes: string;
  reviewed_at: string | null;
  delivered_at: string | null;
  status_history: StatusHistoryEntry[];
}

export interface Lawyer {
  id: string;
  name: string;
  email: string;
  role: 'lawyer';
  specialization: string[];
  jurisdictions: string[];
  languages: string[];
  active_cases: number;
  avatar_initials: string;
  status: 'active' | 'inactive';
  created_by: string;
  created_at: string;
}
