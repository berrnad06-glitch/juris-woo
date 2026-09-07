import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import type { DocumentClient, JurisDocument } from '../../shared/types/document';
import { useLawyerAuth } from '../../shared/context/AuthContext';
import { callDocumentTransition, type TransitionResult } from '../../shared/lib/documentTransition';
import { jurisDocumentFromRequestRow, type DocumentRequestRow } from '../../shared/lib/dbRows';

// No `profiles!client_id(...)` embed here, unlike Admin's query — lawyers
// have no `profiles` SELECT policy at all (by design: "lawyers never see
// billing/quota/plan data"), so that embed would just come back null for
// every row. Client name/email is filled in below via
// get_document_client_basic, a security-definer function that reveals
// only those two columns, and only for a lawyer's own assigned documents.
const REQUEST_COLUMNS =
  'id, client_id, assigned_lawyer_id, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes, review_type, generated_draft, review_notes, is_premium, status, created_at, updated_at, catalog_id, payment_status, review_requested_at, delivered_at, vigilance_note, minor_revision_used, minor_revision_note, removal_from_queue_requested_at';

interface LawyerContextValue {
  // Only this lawyer's own assigned documents — RLS (Phase 3) already
  // restricts the query to rows where assigned_lawyer_id resolves to the
  // caller via lawyers.auth_user_id, so there's no separate client-side
  // filter needed for "own documents only" the way the old mock had one.
  myActiveDocs: JurisDocument[];
  myCompletedDocs: JurisDocument[];
  documentsLoading: boolean;
  getMyDoc: (docId: string) => JurisDocument | undefined;
  refetchDocuments: () => Promise<void>;
  approveDoc: (docId: string) => Promise<TransitionResult>;
  rejectDoc: (docId: string, reason: string) => Promise<TransitionResult>;
  escalateDoc: (docId: string, note: string) => Promise<TransitionResult>;
  deliverDoc: (docId: string) => Promise<TransitionResult>;
  updateReviewNotes: (docId: string, notes: string) => Promise<TransitionResult>;
  updateDraft: (docId: string, draft: string) => Promise<TransitionResult>;
  updateVigilanceNote: (docId: string, note: string) => Promise<TransitionResult>;
}

const LawyerContext = createContext<LawyerContextValue | null>(null);

export function LawyerProvider({ children }: { children: React.ReactNode }) {
  const { isAuthed } = useLawyerAuth();
  const [documents, setDocuments] = useState<JurisDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);

  const refetchDocuments = useCallback(async () => {
    if (!isAuthed) {
      setDocuments([]);
      setDocumentsLoading(false);
      return;
    }
    setDocumentsLoading(true);
    const { data, error } = await supabase
      .from('document_requests')
      .select(REQUEST_COLUMNS)
      .order('created_at', { ascending: false });
    const rows = !error && data ? (data as unknown as DocumentRequestRow[]) : [];

    const mapped = await Promise.all(
      rows.map(async row => {
        const { data: basic } = await supabase.rpc('get_document_client_basic', { p_document_id: row.id });
        const info = Array.isArray(basic) ? basic[0] : basic;
        const client: DocumentClient = {
          id: row.client_id,
          name: info?.name ?? 'Unknown client',
          email: info?.email ?? '',
          // Lawyers never see billing/quota/plan data — placeholders only,
          // never read by lawyer-side UI (ClientInfoPanel showBilling={false}).
          plan: 'essential',
          docs_used_standard: 0,
          docs_quota_standard: 0,
          docs_used_premium: 0,
          docs_quota_premium: 0,
        };
        return jurisDocumentFromRequestRow(row, client);
      }),
    );
    setDocuments(mapped);
    setDocumentsLoading(false);
  }, [isAuthed]);

  useEffect(() => {
    void refetchDocuments();
  }, [refetchDocuments]);

  // R3 (simplified): review_requested documents are handed to a lawyer
  // already sitting at 'in_review' (assign sends them straight there —
  // review is included free, no priced hand-off to wait for), so a
  // lawyer never actually sees a document at 'review_requested' in their
  // own queue. No filter change needed here.
  //
  // Phase 20: 'approved' now stays in the ACTIVE list, not completed —
  // approve and deliver are two separate actions, and a document that's
  // approved but not yet delivered is genuinely unfinished business
  // (paid, correct, and just never sent). Filtering it out the moment
  // in_review ends risked it silently dropping out of view entirely. It
  // only moves to "completed" once truly delivered (or rejected, which
  // is terminal on its own). Approved docs are also sorted first within
  // the active list so the reminder isn't just technically present in a
  // long list — see the sort in myActiveDocs below.
  const myActiveDocs = documents
    .filter(d => d.status === 'in_review' || d.status === 'escalated' || d.status === 'approved')
    .sort((a, b) => (a.status === 'approved' ? -1 : 0) - (b.status === 'approved' ? -1 : 0));
  const myCompletedDocs = documents.filter(d => d.status === 'rejected' || d.status === 'delivered');

  function getMyDoc(docId: string) {
    return documents.find(d => d.id === docId);
  }

  async function approveDoc(docId: string) {
    const result = await callDocumentTransition(docId, 'approve');
    if (result.ok) await refetchDocuments();
    return result;
  }

  async function rejectDoc(docId: string, reason: string) {
    const result = await callDocumentTransition(docId, 'reject', { reason });
    if (result.ok) await refetchDocuments();
    return result;
  }

  async function escalateDoc(docId: string, note: string) {
    const result = await callDocumentTransition(docId, 'escalate', { reason: note });
    if (result.ok) await refetchDocuments();
    return result;
  }

  async function deliverDoc(docId: string) {
    const result = await callDocumentTransition(docId, 'deliver');
    if (result.ok) await refetchDocuments();
    return result;
  }

  async function updateReviewNotes(docId: string, notes: string) {
    const result = await callDocumentTransition(docId, 'updateReviewNotes', { reviewNotes: notes });
    if (result.ok) await refetchDocuments();
    return result;
  }

  async function updateDraft(docId: string, draft: string) {
    const result = await callDocumentTransition(docId, 'updateDraft', { draftText: draft });
    if (result.ok) await refetchDocuments();
    return result;
  }

  async function updateVigilanceNote(docId: string, note: string) {
    const result = await callDocumentTransition(docId, 'updateVigilanceNote', { vigilanceNote: note });
    if (result.ok) await refetchDocuments();
    return result;
  }

  return (
    <LawyerContext.Provider
      value={{
        myActiveDocs,
        myCompletedDocs,
        documentsLoading,
        getMyDoc,
        refetchDocuments,
        approveDoc,
        rejectDoc,
        escalateDoc,
        deliverDoc,
        updateReviewNotes,
        updateDraft,
        updateVigilanceNote,
      }}
    >
      {children}
    </LawyerContext.Provider>
  );
}

export function useLawyer() {
  const ctx = useContext(LawyerContext);
  if (!ctx) throw new Error('useLawyer must be used within LawyerProvider');
  return ctx;
}
