import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import type { DocumentClient, JurisDocument } from '../../shared/types/document';
import { useClientAuth } from '../../shared/context/AuthContext';
import { jurisDocumentFromRequestRow, type DocumentRequestRow } from '../../shared/lib/dbRows';

// Reads document_requests_client_view, not document_requests directly —
// the view nulls out generated_draft while a document is anywhere in the
// review pipeline (review_requested/in_review/approved), so the content
// genuinely never reaches the client's browser until delivered (or,
// for a catalog entry with no professional review offered, once
// generated). See the hide-document-until-delivered migration.
// professional_review_available is a flat column here instead of the
// document_catalog!catalog_id(...) embed the base table supports — a
// view can't carry that FK-based embed syntax.
const REQUEST_COLUMNS =
  'id, client_id, assigned_lawyer_id, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes, review_type, generated_draft, is_premium, status, created_at, updated_at, catalog_id, payment_status, review_requested_at, professional_review_available, price_paid_cents, stripe_payment_intent_id, delivered_at, vigilance_note, minor_revision_used';

interface ClientContextValue {
  documents: JurisDocument[];
  documentsLoading: boolean;
  refetchDocuments: () => Promise<void>;
}

const ClientContext = createContext<ClientContextValue | null>(null);

// Phase 3: real `document_requests` rows (own only, via RLS) instead of the
// shared mock array — admin/lawyer views still read the old mock until
// Phase 4 migrates their read paths too, so a freshly submitted document
// won't show up there yet. That's expected for this phase, not a bug.
export function ClientProvider({ children }: { children: React.ReactNode }) {
  const { user } = useClientAuth();
  const [documents, setDocuments] = useState<JurisDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);

  const refetchDocuments = useCallback(async () => {
    if (!user) {
      setDocuments([]);
      setDocumentsLoading(false);
      return;
    }
    setDocumentsLoading(true);
    if (user.id === 'usr_demo_001') {
      const client: DocumentClient = {
        id: user.id,
        name: user.name,
        email: user.email,
        plan: user.plan,
        docs_used_standard: 0,
        docs_quota_standard: 5,
        docs_used_premium: 0,
        docs_quota_premium: 2,
      };
      const commonFields = {
        terms: { effective_date: '2026-09-02', duration: null, amount: null, payment_terms: null },
        clauses: [],
        business_context: '',
        notes: '',
        generated_draft: '',
        assigned_to: null,
        review_notes: '',
        reviewed_at: null,
        delivered_at: null,
        status_history: [],
        professional_review_available: false,
        client,
      };
      setDocuments([
        {
          id: 'doc_demo_01',
          document_type: 'Employment Contract',
          jurisdiction: 'Spain',
          objective: 'Employment agreement for team member',
          parties: { party_a: 'DK EVEN', party_a_country: 'Spain', party_b: 'Omar T', party_b_country: 'Spain' },
          status: 'pending_payment',
          review_type: 'none',
          language: 'Spanish',
          created_at: '2026-09-02T10:00:00Z',
          ...commonFields,
        },
        {
          id: 'doc_demo_02',
          document_type: 'Articles of Association',
          jurisdiction: 'Spain',
          objective: 'Company bylaws and structure',
          parties: { party_a: 'Nadir Algeria SarL', party_a_country: 'Algeria', party_b: 'jurisvisa', party_b_country: 'Spain' },
          status: 'pending_payment',
          review_type: 'none',
          language: 'French',
          created_at: '2026-09-02T09:00:00Z',
          ...commonFields,
        },
        {
          id: 'doc_demo_03',
          document_type: 'International Commercial Contract',
          jurisdiction: 'Algeria',
          objective: 'Cross-border sales and distribution agreement',
          parties: { party_a: 'omar', party_a_country: 'Algeria', party_b: 'nadir', party_b_country: 'France' },
          status: 'pending_payment',
          review_type: 'none',
          language: 'French',
          created_at: '2026-09-01T12:00:00Z',
          ...commonFields,
        },
      ] as unknown as JurisDocument[]);
      setDocumentsLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('document_requests_client_view')
      .select(REQUEST_COLUMNS)
      .order('created_at', { ascending: false });
    if (error || !data) {
      setDocuments([]);
    } else {
      const client: DocumentClient = {
        id: user.id,
        name: user.name,
        email: user.email,
        plan: user.plan,
        docs_used_standard: user.docs_used_standard,
        docs_quota_standard: user.docs_quota_standard,
        docs_used_premium: user.docs_used_premium,
        docs_quota_premium: user.docs_quota_premium,
      };
      setDocuments((data as unknown as DocumentRequestRow[]).map(row => jurisDocumentFromRequestRow(row, client)));
    }
    setDocumentsLoading(false);
  }, [user]);

  useEffect(() => {
    void refetchDocuments();
  }, [refetchDocuments]);

  return (
    <ClientContext.Provider value={{ documents, documentsLoading, refetchDocuments }}>
      {children}
    </ClientContext.Provider>
  );
}

export function useClient() {
  const ctx = useContext(ClientContext);
  if (!ctx) throw new Error('useClient must be used within ClientProvider');
  return ctx;
}
