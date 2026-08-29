import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import type { DocumentClient, JurisDocument } from '../../shared/types/document';
import { useClientAuth } from '../../shared/context/AuthContext';
import { jurisDocumentFromRequestRow, type DocumentRequestRow } from '../../shared/lib/dbRows';

const REQUEST_COLUMNS =
  'id, client_id, assigned_lawyer_id, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes, review_type, generated_draft, is_premium, status, created_at, updated_at, catalog_id, payment_status, review_requested_at, document_catalog!catalog_id(professional_review_available), price_paid_cents, stripe_payment_intent_id, delivered_at, vigilance_note, minor_revision_used';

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
    const { data, error } = await supabase
      .from('document_requests')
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
