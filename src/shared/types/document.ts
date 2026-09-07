// Unified status vocabulary shared by admin, lawyer, and client portals —
// do not fork a second parallel enum; map to friendlier labels at the display layer instead.
// received/pending_review are the pre-Phase-3 mock's vocabulary, kept
// only because old demo/seed data on file still uses them. The real
// `document_requests` table (Phase 3+) produces 'submitted' | 'in_review'
// | 'approved' | 'rejected' | 'escalated' | 'delivered' for the old
// subscription flow, plus (R2) 'pending_payment' | 'paid' | 'generated'
// for the new payment-gated catalog flow, plus (R3, simplified)
// 'review_requested' for the post-generation professional-review entry
// path — assigning a review_requested document sends it straight to
// 'in_review' (review is included free, no lawyer-priced step), so
// 'in_review' onward (approved/rejected/delivered) is shared with the
// pre-existing lawyer pipeline, reused unchanged — see
// shared/lib/dbRows.ts's RequestStatus. ('review_priced'/'review_declined'
// existed briefly for a paid-review design that was reversed before
// launch — see AUDIT_10.md / the R3 Simplification prompt — and were
// removed from this vocabulary since nothing ever produces them.)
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
  | 'delivered'
  | 'pending_payment'
  | 'paid'
  | 'review_requested';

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
  // professional_review_available comes from the matched document_catalog
  // row (false/absent for pre-catalog documents, which have no catalog_id
  // at all) — drives the "Request professional review" button.
  // review_requested_at is set when that request happens.
  //
  // The remaining fields (review_fee_cents, review_decision,
  // review_fee_paid_cents, lawyer_payout_status, lawyer_payout_at) are
  // dead: they backed a paid, lawyer-priced review design (R3) that was
  // reversed before launch — review is included free in the document's
  // price. Nothing sets or reads them anymore. Kept on the type only
  // because the underlying document_requests columns were deliberately
  // left in place rather than dropped (see the R3 Simplification prompt).
  professional_review_available: boolean;
  review_requested_at: string | null;
  review_fee_cents: number | null;
  review_decision: 'pending' | 'accepted' | 'declined' | null;
  review_fee_paid_cents: number | null;
  lawyer_payout_status: 'unpaid' | 'paid';
  lawyer_payout_at: string | null;
  // Phase 17: document-detail timeline — real payment reference (stage 1)
  // and the lawyer's client-visible risk-flagging note + one-time minor-
  // revision flag (stage 5). vigilance_note/price_paid_cents/
  // stripe_payment_intent_id are nullable columns; minor_revision_used
  // defaults false at the DB level so it's never actually null.
  price_paid_cents: number | null;
  stripe_payment_intent_id: string | null;
  vigilance_note: string | null;
  minor_revision_used: boolean;
  // Phase 19: the client's own "what would you like changed" text,
  // captured when requestMinorRevision is called — distinct from
  // review_notes (internal-only lawyer notes) and vigilance_note (the
  // lawyer's own risk-flagging note to the client). Null until a
  // revision has actually been requested; never cleared afterward.
  minor_revision_note: string | null;
  // Deletion/queue-removal request flow — set once the client (deletion)
  // or the assigned lawyer (queue removal) requests it; cleared back to
  // null on rejection, or the row is gone entirely on deletion approval.
  deletion_requested_at: string | null;
  removal_from_queue_requested_at: string | null;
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
