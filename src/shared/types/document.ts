// Unified status vocabulary shared by admin, lawyer, and client portals —
// do not fork a second parallel enum; map to friendlier labels at the display layer instead.
// received/generating/generated/pending_review are the pre-Phase-3 mock's
// vocabulary, kept only because old demo/seed data on file still uses
// them; the real `document_requests` table (Phase 3+) only ever produces
// 'submitted' | 'in_review' | 'approved' | 'rejected' | 'escalated' |
// 'delivered' — see shared/lib/dbRows.ts's RequestStatus.
export type DocStatus =
  | 'received'
  | 'generating'
  | 'generated'
  | 'submitted'
  | 'pending_review'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'escalated'
  | 'delivered';

// Client-selected verification level, chosen in the wizard's Verification
// step. NOTE (Phase 4): 'none' was meant to skip the internal lawyer queue
// entirely, but the real transition graph (document-transition edge
// function) has no path from 'submitted' straight to 'delivered' — every
// document currently must go through assign → in_review → approve →
// deliver regardless of review_type. A 'none' document has no way to
// reach 'delivered' yet. Flagged for Phase 5, which is expected to give
// 'none' documents an auto-deliver path once generation completes.
export type ReviewType = 'included' | 'extra_requested' | 'none';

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
  plan: string | null;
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
  objective: string;
  notes: string;
  review_type: ReviewType;
  generated_draft: string;
  assigned_to: string | null;
  review_notes: string;
  reviewed_at: string | null;
  delivered_at: string | null;
  status_history: StatusHistoryEntry[];
}

export interface Lawyer {
  id: string;
  auth_user_id: string | null; // null until Phase 6 gives lawyers real Supabase accounts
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
