import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAdminAuth } from '../../shared/context/AuthContext';
import { supabase } from '../../lib/supabaseClient';
import { callDocumentTransition, type TransitionResult } from '../../shared/lib/documentTransition';
import { callAdminLawyerAccount, type AdminLawyerAccountResult } from '../../shared/lib/adminLawyerAccount';
import { callAdminClientAccount, type AdminClientAccountResult } from '../../shared/lib/adminClientAccount';
import type { JurisDocument, Lawyer } from '../../shared/types/document';
import type { Profile } from '../../shared/types/profile';
import {
  profileFromRow,
  lawyerFromRow,
  jurisDocumentFromRequestRowWithClient,
  type ProfileRow,
  type LawyerRow,
  type DocumentRequestRowWithClient,
} from '../../shared/lib/dbRows';

const PROFILE_COLUMNS =
  'id, name, email, company, country, plan, docs_used_standard, docs_used_premium, docs_quota_standard, docs_quota_premium, status, stripe_customer_id, stripe_subscription_id, subscription_status, current_period_end, selected_jurisdictions, jurisdiction_override';

const REQUEST_COLUMNS_WITH_CLIENT =
  'id, client_id, assigned_lawyer_id, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes, review_type, generated_draft, review_notes, is_premium, status, created_at, updated_at, profiles!client_id(name, email, plan, docs_used_standard, docs_quota_standard, docs_used_premium, docs_quota_premium)';

// Admin's job is routing and oversight: assign documents to a lawyer, watch
// the queue, manage clients/lawyers. Phase 4 moves approve/reject/escalate/
// deliver to lawyer-only (enforced server-side by the document-transition
// edge function) — the old "admin override" actions from the mock are
// gone, not hidden; calling them as admin now 403s, so they're removed
// from the UI rather than left as dead buttons.
interface AdminContextValue {
  documents: JurisDocument[];
  documentsLoading: boolean;
  refetchDocuments: () => Promise<void>;
  clients: Profile[];
  lawyers: Lawyer[];
  clientsLoading: boolean;
  lawyersLoading: boolean;
  assignDoc: (docId: string, lawyerId: string) => Promise<TransitionResult>;
  addLawyer: (lawyer: {
    name: string;
    email: string;
    specialization: string[];
    jurisdictions: string[];
    languages: string[];
  }) => Promise<AdminLawyerAccountResult>;
  provisionLawyer: (lawyerId: string) => Promise<AdminLawyerAccountResult>;
  updateLawyer: (id: string, patch: Partial<Pick<Lawyer, 'name' | 'email' | 'specialization' | 'jurisdictions' | 'languages' | 'avatar_initials'>>) => Promise<void>;
  setLawyerStatus: (id: string, status: Lawyer['status']) => Promise<AdminLawyerAccountResult>;
  updateClient: (
    id: string,
    patch: Partial<
      Pick<
        Profile,
        | 'name'
        | 'email'
        | 'company'
        | 'country'
        | 'plan'
        | 'docs_quota_standard'
        | 'docs_quota_premium'
        | 'jurisdiction_override'
      >
    >,
  ) => Promise<void>;
  setClientStatus: (id: string, status: Profile['status']) => Promise<AdminClientAccountResult>;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const { isAuthed } = useAdminAuth();

  const [documents, setDocuments] = useState<JurisDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [clients, setClients] = useState<Profile[]>([]);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [lawyers, setLawyers] = useState<Lawyer[]>([]);
  const [lawyersLoading, setLawyersLoading] = useState(true);

  const refetchDocuments = useCallback(async () => {
    setDocumentsLoading(true);
    const { data, error } = await supabase
      .from('document_requests')
      .select(REQUEST_COLUMNS_WITH_CLIENT)
      .order('created_at', { ascending: false });
    setDocuments(
      !error && data ? (data as unknown as DocumentRequestRowWithClient[]).map(row => jurisDocumentFromRequestRowWithClient(row)) : [],
    );
    setDocumentsLoading(false);
  }, []);

  const refetchClients = useCallback(async () => {
    setClientsLoading(true);
    const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS);
    setClients(!error && data ? (data as ProfileRow[]).map(profileFromRow) : []);
    setClientsLoading(false);
  }, []);

  const refetchLawyers = useCallback(async () => {
    setLawyersLoading(true);
    const { data, error } = await supabase.from('lawyers').select('*').order('created_at');
    setLawyers(!error && data ? (data as LawyerRow[]).map(lawyerFromRow) : []);
    setLawyersLoading(false);
  }, []);

  useEffect(() => {
    if (!isAuthed) return;
    void refetchDocuments();
    void refetchClients();
    void refetchLawyers();
  }, [isAuthed, refetchDocuments, refetchClients, refetchLawyers]);

  async function updateClient(
    id: string,
    patch: Partial<
      Pick<
        Profile,
        | 'name'
        | 'email'
        | 'company'
        | 'country'
        | 'plan'
        | 'docs_quota_standard'
        | 'docs_quota_premium'
        | 'jurisdiction_override'
      >
    >,
  ) {
    const { error } = await supabase.from('profiles').update(patch).eq('id', id);
    if (!error) setClients(cs => cs.map(c => (c.id === id ? { ...c, ...patch } : c)));
  }

  async function addLawyer(lawyer: {
    name: string;
    email: string;
    specialization: string[];
    jurisdictions: string[];
    languages: string[];
  }) {
    const result = await callAdminLawyerAccount('create', lawyer);
    if (result.ok) await refetchLawyers();
    return result;
  }

  async function provisionLawyer(lawyerId: string) {
    const result = await callAdminLawyerAccount('provision', { lawyerId });
    if (result.ok) await refetchLawyers();
    return result;
  }

  async function updateLawyer(
    id: string,
    patch: Partial<Pick<Lawyer, 'name' | 'email' | 'specialization' | 'jurisdictions' | 'languages' | 'avatar_initials'>>,
  ) {
    const { error } = await supabase.from('lawyers').update(patch).eq('id', id);
    if (!error) setLawyers(ls => ls.map(l => (l.id === id ? { ...l, ...patch } : l)));
  }

  async function setLawyerStatus(id: string, status: Lawyer['status']) {
    // Real ban/unban at the auth layer, not just a table column — see
    // supabase/functions/admin-lawyer-account.
    const result = await callAdminLawyerAccount(status === 'active' ? 'reactivate' : 'deactivate', { lawyerId: id });
    if (result.ok) await refetchLawyers();
    return result;
  }

  async function setClientStatus(id: string, status: Profile['status']) {
    // Real ban/unban at the auth layer, not just a table column — see
    // supabase/functions/admin-client-account. Does not touch
    // document_requests: a deactivated client's documents stay exactly
    // as they were.
    const result = await callAdminClientAccount(status === 'active' ? 'reactivate' : 'deactivate', { clientId: id });
    if (result.ok) await refetchClients();
    return result;
  }

  async function assignDoc(docId: string, lawyerId: string): Promise<TransitionResult> {
    const result = await callDocumentTransition(docId, 'assign', { lawyerId });
    if (result.ok) await refetchDocuments();
    return result;
  }

  return (
    <AdminContext.Provider
      value={{
        documents,
        documentsLoading,
        refetchDocuments,
        clients,
        lawyers,
        clientsLoading,
        lawyersLoading,
        assignDoc,
        addLawyer,
        provisionLawyer,
        updateLawyer,
        setLawyerStatus,
        updateClient,
        setClientStatus,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used within AdminProvider');
  return ctx;
}
