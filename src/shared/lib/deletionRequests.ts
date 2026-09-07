import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type ItemType = 'document' | 'incorporation';

export type SimpleResult = { ok: true } | { ok: false; message: string };

async function invoke(action: string, payload: Record<string, unknown>): Promise<SimpleResult> {
  const { error } = await supabase.functions.invoke('deletion-requests', { body: { action, payload } });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  return { ok: true };
}

// Client-only — a document past pending_payment, or a paid/in-progress
// incorporation case. Sets deletion_requested_at/_by; the real delete only
// happens once admin approves (see admin/deletion-requests).
export function requestDeletion(itemType: ItemType, itemId: string): Promise<SimpleResult> {
  return invoke('request_deletion', { itemType, itemId });
}

// Lawyer-only — removes one of their own assigned documents from their
// personal queue once admin approves. Never touches the document itself;
// approval just clears assigned_lawyer_id.
export function requestQueueRemoval(documentId: string): Promise<SimpleResult> {
  return invoke('request_queue_removal', { documentId });
}

// ─── Admin-only ────────────────────────────────────────────────────────────

export function approveDeletion(itemType: ItemType, itemId: string): Promise<SimpleResult> {
  return invoke('approve_deletion', { itemType, itemId });
}

export function rejectDeletion(itemType: ItemType, itemId: string): Promise<SimpleResult> {
  return invoke('reject_deletion', { itemType, itemId });
}

export function approveQueueRemoval(documentId: string): Promise<SimpleResult> {
  return invoke('approve_queue_removal', { documentId });
}

export function rejectQueueRemoval(documentId: string): Promise<SimpleResult> {
  return invoke('reject_queue_removal', { documentId });
}

// Admin's independent, always-available direct delete — unaffected by
// whether a deletion request exists on the item.
export function adminDeleteItem(itemType: ItemType, itemId: string): Promise<SimpleResult> {
  return invoke('admin_delete', { itemType, itemId });
}

// ─── Admin pending-requests list ───────────────────────────────────────────
// Plain client-side reads, not routed through the edge function — admin
// already has full SELECT-all RLS on both tables plus profiles/lawyers, so
// there's nothing here an edge function would add beyond what a direct
// query already gets for free.

export interface PendingDeletionRequest {
  kind: 'document_deletion' | 'incorporation_deletion';
  itemId: string;
  itemType: ItemType;
  requestedAt: string;
  requesterName: string;
  requesterEmail: string;
  detail: string;
}

export interface PendingQueueRemovalRequest {
  kind: 'queue_removal';
  documentId: string;
  requestedAt: string;
  requesterName: string;
  requesterEmail: string;
  detail: string;
}

export type PendingRequest = PendingDeletionRequest | PendingQueueRemovalRequest;

export async function fetchPendingRequests(): Promise<PendingRequest[]> {
  const [docsRes, incorpRes, queueRes] = await Promise.all([
    supabase
      .from('document_requests')
      .select('id, document_type, deletion_requested_at, deletion_requested_by, profiles!client_id(name, email)')
      .not('deletion_requested_at', 'is', null),
    supabase
      .from('company_incorporation_requests')
      .select('id, country, legal_form, deletion_requested_at, deletion_requested_by, profiles!client_id(name, email)')
      .not('deletion_requested_at', 'is', null),
    supabase
      .from('document_requests')
      .select('id, document_type, removal_from_queue_requested_at, removal_from_queue_requested_by, lawyers!assigned_lawyer_id(name, email)')
      .not('removal_from_queue_requested_at', 'is', null),
  ]);

  const results: PendingRequest[] = [];

  type DocDeletionRow = {
    id: string;
    document_type: string;
    deletion_requested_at: string;
    profiles: { name: string; email: string } | null;
  };
  for (const row of (docsRes.data as unknown as DocDeletionRow[] | null) ?? []) {
    results.push({
      kind: 'document_deletion',
      itemId: row.id,
      itemType: 'document',
      requestedAt: row.deletion_requested_at,
      requesterName: row.profiles?.name ?? 'Unknown client',
      requesterEmail: row.profiles?.email ?? '',
      detail: row.document_type,
    });
  }

  type IncorpDeletionRow = {
    id: string;
    country: string;
    legal_form: string | null;
    deletion_requested_at: string;
    profiles: { name: string; email: string } | null;
  };
  for (const row of (incorpRes.data as unknown as IncorpDeletionRow[] | null) ?? []) {
    results.push({
      kind: 'incorporation_deletion',
      itemId: row.id,
      itemType: 'incorporation',
      requestedAt: row.deletion_requested_at,
      requesterName: row.profiles?.name ?? 'Unknown client',
      requesterEmail: row.profiles?.email ?? '',
      detail: `${row.country}${row.legal_form ? ` — ${row.legal_form}` : ''}`,
    });
  }

  type QueueRemovalRow = {
    id: string;
    document_type: string;
    removal_from_queue_requested_at: string;
    lawyers: { name: string; email: string } | null;
  };
  for (const row of (queueRes.data as unknown as QueueRemovalRow[] | null) ?? []) {
    results.push({
      kind: 'queue_removal',
      documentId: row.id,
      requestedAt: row.removal_from_queue_requested_at,
      requesterName: row.lawyers?.name ?? 'Unknown lawyer',
      requesterEmail: row.lawyers?.email ?? '',
      detail: row.document_type,
    });
  }

  return results.sort((a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime());
}
