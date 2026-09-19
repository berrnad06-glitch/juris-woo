import type { DocumentClient, JurisDocument, Lawyer, ReviewType, StatusHistoryEntry } from '../types/document';
import type { Profile } from '../types/profile';

// Shape of a row as it comes back from `select('*')`/explicit column
// selects against the real `profiles`/`lawyers` tables (Phase 2). Kept
// separate from the app-facing `Profile`/`Lawyer` types so a `role` field
// can be attached without the DB needing to store it.
export interface ProfileRow {
  id: string;
  name: string;
  email: string;
  company: string | null;
  country: string | null;
  plan: Profile['plan'];
  docs_used_standard: number;
  docs_used_premium: number;
  docs_quota_standard: number;
  docs_quota_premium: number;
  status: Profile['status'];
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  subscription_status: string | null;
  current_period_end: string | null;
  selected_jurisdictions: string[];
  jurisdiction_override: string[] | null;
  free_legal_notice_credit: boolean;
}

export function profileFromRow(row: ProfileRow): Profile {
  return { ...row, role: 'client' };
}

export interface LawyerRow {
  id: string;
  auth_user_id: string | null;
  name: string;
  email: string;
  specialization: string[];
  jurisdictions: string[];
  languages: string[];
  active_cases: number;
  avatar_initials: string;
  status: 'active' | 'inactive';
  created_by: string;
  created_at: string;
}

export function lawyerFromRow(row: LawyerRow): Lawyer {
  return { ...row, role: 'lawyer' };
}

// Shape of a row from the real `document_requests` table (Phase 3),
// extended (R2) with the new payment-gated catalog flow's statuses, and
// (R3, simplified) with 'review_requested' — assigning a review_requested
// document goes straight to 'in_review' (review is included free), so
// that's the only new status this entry path actually produces.
export type RequestStatus =
  | 'submitted'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'escalated'
  | 'delivered'
  | 'pending_payment'
  | 'paid'
  | 'generated'
  | 'review_requested';

export interface DocumentRequestRow {
  id: string;
  client_id: string;
  assigned_lawyer_id: string | null;
  document_type: string;
  jurisdiction: string;
  objective: string | null;
  party_a_name: string | null;
  party_a_country: string | null;
  party_b_name: string | null;
  party_b_country: string | null;
  relationship_type: string | null;
  contract_date: string | null;
  duration: string | null;
  amount: number | null;
  payment_terms: string | null;
  language: string | null;
  business_context: string | null;
  clauses: string[] | null;
  notes: string | null;
  review_type: ReviewType;
  generated_draft: string | null;
  review_notes: string | null; // Phase 4
  is_premium: boolean;
  status: RequestStatus;
  created_at: string;
  updated_at: string;
  catalog_id: string | null; // R2
  payment_status: 'unpaid' | 'paid' | 'refunded'; // R2
  // R3: professional-review entry path.
  review_fee_cents: number | null;
  review_requested_at: string | null;
  review_decision: 'pending' | 'accepted' | 'declined' | null;
  review_decision_at: string | null;
  review_fee_paid_cents: number | null;
  lawyer_payout_status: 'unpaid' | 'paid';
  lawyer_payout_at: string | null;
  // Postgrest embedded relation via the catalog_id FK — optional since
  // not every select embeds it; absent/null means either no catalog_id
  // (pre-catalog document) or the caller didn't ask for it. Used by
  // lawyer/admin reads, which query `document_requests` directly (a real
  // FK-backed table PostgREST can embed through).
  document_catalog?: { professional_review_available: boolean } | null;
  // Flat equivalent, selected instead of the embed above by client-facing
  // reads (ClientContext.tsx, dashboard/documents.tsx), which query
  // `document_requests_client_view` — a view can't carry the FK-based
  // embed syntax, so it exposes this as a plain column instead (see the
  // hide-document-until-delivered migration).
  professional_review_available?: boolean;
  // R2 (phase12), previously untyped despite being real DB columns.
  price_paid_cents: number | null;
  stripe_payment_intent_id: string | null;
  // Phase 17: document-detail timeline.
  delivered_at: string | null;
  vigilance_note: string | null;
  minor_revision_used: boolean;
  // Phase 19: optional — not every select requests it (e.g. ClientContext
  // doesn't need to re-display the client's own note back to them), so
  // this is undefined rather than null on rows that didn't select it.
  minor_revision_note?: string | null;
  // Deletion/queue-removal request flow — optional since not every select
  // requests these (mirrors minor_revision_note above).
  deletion_requested_at?: string | null;
  deletion_requested_by?: string | null;
  removal_from_queue_requested_at?: string | null;
  removal_from_queue_requested_by?: string | null;
}

// document_requests has no separate reviewed_at column — status_history
// is the real source of truth for "when did this change," but querying it
// for every row in a list view is more than this phase needs. `updated_at`
// (bumped on every transition) is used as a stand-in: accurate for the
// common case (no further edits after the terminal status), approximate
// if a document is edited again afterward. Flagged here rather than
// presented as exact history.
function approxReviewedAt(row: DocumentRequestRow): string | null {
  return row.status === 'approved' || row.status === 'rejected' || row.status === 'delivered'
    ? row.updated_at
    : null;
}
// Phase 17: delivered_at is now a real column (backfilled from
// status_history for pre-migration rows) — this approximation only
// still matters for a select that doesn't include the real column at
// all (falls back to `undefined`, not `null`, on such a row, so this
// treats anything falsy the same way).
function approxDeliveredAt(row: DocumentRequestRow): string | null {
  return row.delivered_at ?? (row.status === 'delivered' ? row.updated_at : null);
}

// Adapts a real `document_requests` row into the app-wide `JurisDocument`
// shape so every existing client-side consumer (DocumentsPage,
// VerificationDetail, DocumentViewerModal, documentExport,
// ClientStatusTimeline) keeps working unchanged. `status_history` is left
// empty by default — pass a mapped array in for detail views that fetch it
// (see statusHistoryEntryFromRow below).
export function jurisDocumentFromRequestRow(
  row: DocumentRequestRow,
  client: DocumentClient,
  statusHistory: StatusHistoryEntry[] = [],
): JurisDocument {
  return {
    id: row.id,
    status: row.status,
    document_type: row.document_type,
    language: row.language ?? '',
    jurisdiction: row.jurisdiction,
    created_at: row.created_at,
    client,
    parties: {
      party_a: row.party_a_name ?? '',
      party_a_country: row.party_a_country ?? '',
      party_b: row.party_b_name,
      party_b_country: row.party_b_country,
    },
    terms: {
      effective_date: row.contract_date ?? '',
      duration: row.duration,
      amount: row.amount !== null ? String(row.amount) : null,
      payment_terms: row.payment_terms,
    },
    clauses: row.clauses ?? [],
    business_context: row.business_context ?? '',
    objective: row.objective ?? '',
    notes: row.notes ?? '',
    review_type: row.review_type,
    generated_draft: row.generated_draft ?? '',
    assigned_to: row.assigned_lawyer_id,
    review_notes: row.review_notes ?? '',
    reviewed_at: approxReviewedAt(row),
    delivered_at: approxDeliveredAt(row),
    status_history: statusHistory,
    professional_review_available:
      row.document_catalog?.professional_review_available ?? row.professional_review_available ?? false,
    review_fee_cents: row.review_fee_cents,
    review_decision: row.review_decision,
    review_requested_at: row.review_requested_at,
    review_fee_paid_cents: row.review_fee_paid_cents,
    lawyer_payout_status: row.lawyer_payout_status,
    lawyer_payout_at: row.lawyer_payout_at,
    price_paid_cents: row.price_paid_cents,
    stripe_payment_intent_id: row.stripe_payment_intent_id,
    vigilance_note: row.vigilance_note,
    minor_revision_used: row.minor_revision_used,
    minor_revision_note: row.minor_revision_note ?? null,
    deletion_requested_at: row.deletion_requested_at ?? null,
    removal_from_queue_requested_at: row.removal_from_queue_requested_at ?? null,
  };
}

// A document_requests row with its client profile embedded via Postgrest's
// FK-based relationship select (`profiles!client_id(...)`) — used by admin
// (sees every client) and lawyer (sees only their assigned clients) reads,
// which — unlike ClientContext — don't already know the client's profile
// from their own session.
export interface DocumentRequestRowWithClient extends DocumentRequestRow {
  profiles: {
    name: string;
    email: string;
    plan: Profile['plan'];
    docs_used_standard: number;
    docs_quota_standard: number;
    docs_used_premium: number;
    docs_quota_premium: number;
  } | null;
}

export function jurisDocumentFromRequestRowWithClient(
  row: DocumentRequestRowWithClient,
  statusHistory: StatusHistoryEntry[] = [],
): JurisDocument {
  const p = row.profiles;
  const client: DocumentClient = p
    ? { id: row.client_id, ...p }
    : {
        id: row.client_id,
        name: 'Unknown client',
        email: '',
        plan: 'essential',
        docs_used_standard: 0,
        docs_quota_standard: 0,
        docs_used_premium: 0,
        docs_quota_premium: 0,
      };
  return jurisDocumentFromRequestRow(row, client, statusHistory);
}

// Raw shape of a row from the real `status_history` table (Phase 3 schema,
// Phase 4 first writer). `changed_by` is a bare auth uid — there's no
// `admins` table yet (Phase 2's own deferral) and lawyers don't carry a
// display name on the auth session, so resolving it to a name/role needs
// the caller's own lawyers list, done in resolveStatusHistory below.
export interface StatusHistoryRow {
  to_status: string;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

// Best-effort actor resolution: every 'assign' is done by admin (there's
// no other admin identity yet, so it's labeled plainly); everything else
// is done by the assigned lawyer, resolved by matching changed_by against
// lawyers.auth_user_id.
export function resolveStatusHistory(rows: StatusHistoryRow[], lawyers: Lawyer[]): StatusHistoryEntry[] {
  return rows.map(row => {
    const lawyer = row.changed_by ? lawyers.find(l => l.auth_user_id === row.changed_by) : undefined;
    return {
      status: row.to_status as StatusHistoryEntry['status'],
      by: lawyer?.name ?? 'Admin',
      by_role: lawyer ? 'lawyer' : 'admin',
      at: row.created_at,
      ...(row.note ? { note: row.note } : {}),
    };
  });
}
