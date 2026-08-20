import React, { createContext, useContext, useEffect, useState } from 'react';
import { mockDocuments } from '../mock/documents';
import { mockLawyers } from '../mock/lawyers';
import type { DocumentClient, JurisDocument, Lawyer, ReviewType } from '../types/document';

// Frontend-only persistence so a submitted request or an approval survives a
// page refresh during demos/testing. Isolated behind this hook so it's easy
// to rip out once a real backend exists — no other file should touch
// localStorage directly for document/lawyer state.
const DOCS_KEY = 'jw_documents';
const LAWYERS_KEY = 'jw_lawyers';

function loadInitial<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface AddDocumentInput {
  document_type: string;
  language: string;
  jurisdiction: string;
  client: DocumentClient;
  parties: JurisDocument['parties'];
  terms: JurisDocument['terms'];
  clauses: string[];
  business_context: string;
  objective: string;
  notes: string;
  review_type: ReviewType;
}

interface DocumentStoreValue {
  documents: JurisDocument[];
  lawyers: Lawyer[];
  addDocument: (input: AddDocumentInput) => string;
  assignDoc: (docId: string, lawyerId: string, actor: string) => void;
  approveDoc: (docId: string, actor: string, role?: ActorRole) => void;
  rejectDoc: (docId: string, reason: string, actor: string, role?: ActorRole) => void;
  escalateDoc: (docId: string, note: string, actor: string, role?: ActorRole) => void;
  deliverDoc: (docId: string, actor: string) => void;
  updateDraft: (docId: string, draft: string) => void;
  updateReviewNotes: (docId: string, notes: string) => void;
  addLawyer: (lawyer: Omit<Lawyer, 'id' | 'role' | 'active_cases' | 'created_at'>) => void;
  updateLawyer: (id: string, patch: Partial<Lawyer>) => void;
  setLawyerStatus: (id: string, status: Lawyer['status']) => void;
}

type ActorRole = 'admin' | 'lawyer';

const DocumentStoreContext = createContext<DocumentStoreValue | null>(null);

export function DocumentStoreProvider({ children }: { children: React.ReactNode }) {
  const [documents, setDocuments] = useState<JurisDocument[]>(() => loadInitial(DOCS_KEY, mockDocuments));
  const [lawyers, setLawyers] = useState<Lawyer[]>(() =>
    // Backfill `role` for lawyer records cached before that field existed —
    // without this, stale localStorage silently fails role-based login.
    loadInitial(LAWYERS_KEY, mockLawyers).map(l => ({ ...l, role: 'lawyer' as const })),
  );

  useEffect(() => {
    window.localStorage.setItem(DOCS_KEY, JSON.stringify(documents));
  }, [documents]);

  useEffect(() => {
    window.localStorage.setItem(LAWYERS_KEY, JSON.stringify(lawyers));
  }, [lawyers]);

  function patchDoc(id: string, patch: Partial<JurisDocument>) {
    setDocuments(prev => prev.map(d => (d.id === id ? { ...d, ...patch } : d)));
  }

  function appendHistory(id: string, entry: JurisDocument['status_history'][number]) {
    setDocuments(prev =>
      prev.map(d => (d.id === id ? { ...d, status_history: [...d.status_history, entry] } : d)),
    );
  }

  function addDocument(input: AddDocumentInput) {
    const id = `req_${Date.now()}`;
    const now = new Date().toISOString();
    // review_type: 'none' skips the lawyer queue entirely (Locked Decision,
    // reversed 2026-08-20 — see AUDIT_3.md's superseding note). It lands at
    // 'generated' instead of 'pending_review' so it never enters
    // assignDoc/approveDoc/rejectDoc/escalateDoc's flow, and Admin closes it
    // out directly via the existing deliverDoc action (canClose extended in
    // admin/queue/$id.tsx).
    const initialStatus = input.review_type === 'none' ? 'generated' : 'pending_review';
    const initialNote =
      input.review_type === 'none' ? 'Submitted via wizard — no verification requested' : 'Submitted via wizard';
    const doc: JurisDocument = {
      id,
      // TODO: once a real generation pipeline exists, this should start at
      // 'received' then move through 'generating' — skipped for now since
      // there is no backend to drive that transition.
      status: initialStatus,
      document_type: input.document_type,
      language: input.language,
      jurisdiction: input.jurisdiction,
      created_at: now,
      client: input.client,
      parties: input.parties,
      terms: input.terms,
      clauses: input.clauses,
      business_context: input.business_context,
      objective: input.objective,
      notes: input.notes,
      review_type: input.review_type,
      generated_draft: '',
      assigned_to: null,
      review_notes: '',
      reviewed_at: null,
      delivered_at: null,
      status_history: [
        { status: initialStatus, by: input.client.name, by_role: 'system', at: now, note: initialNote },
      ],
    };
    setDocuments(prev => [doc, ...prev]);
    return id;
  }

  // Assign or reassign. If the doc was unassigned or escalated, this also
  // moves it into in_review (Locked Decision: escalation reassignment is
  // Admin-only, and it puts the case back into normal in_review handling).
  function assignDoc(docId: string, lawyerId: string, actor: string) {
    setDocuments(prev =>
      prev.map(d => {
        if (d.id !== docId) return d;
        const shouldMoveToReview = d.status === 'pending_review' || d.status === 'escalated';
        const nextStatus = shouldMoveToReview ? 'in_review' : d.status;
        const lawyer = lawyers.find(l => l.id === lawyerId);
        const historyEntry = {
          status: nextStatus,
          by: actor,
          by_role: 'admin' as const,
          at: new Date().toISOString(),
          note: `Assigned to ${lawyer?.name ?? lawyerId}`,
        };
        return {
          ...d,
          assigned_to: lawyerId,
          status: nextStatus,
          status_history: [...d.status_history, historyEntry],
        };
      }),
    );
  }

  function approveDoc(docId: string, actor: string, role: ActorRole = 'lawyer') {
    const at = new Date().toISOString();
    patchDoc(docId, { status: 'approved', reviewed_at: at });
    appendHistory(docId, { status: 'approved', by: actor, by_role: role, at });
  }

  function rejectDoc(docId: string, reason: string, actor: string, role: ActorRole = 'lawyer') {
    const at = new Date().toISOString();
    patchDoc(docId, { status: 'rejected', review_notes: reason, reviewed_at: at });
    appendHistory(docId, { status: 'rejected', by: actor, by_role: role, at, note: reason });
  }

  function escalateDoc(docId: string, note: string, actor: string, role: ActorRole = 'lawyer') {
    const at = new Date().toISOString();
    patchDoc(docId, { status: 'escalated', review_notes: note });
    appendHistory(docId, { status: 'escalated', by: actor, by_role: role, at, note });
  }

  function deliverDoc(docId: string, actor: string) {
    const at = new Date().toISOString();
    patchDoc(docId, { status: 'delivered', delivered_at: at });
    appendHistory(docId, { status: 'delivered', by: actor, by_role: 'admin', at });
  }

  function updateDraft(docId: string, draft: string) {
    patchDoc(docId, { generated_draft: draft });
  }

  function updateReviewNotes(docId: string, notes: string) {
    patchDoc(docId, { review_notes: notes });
  }

  function addLawyer(lawyer: Omit<Lawyer, 'id' | 'role' | 'active_cases' | 'created_at'>) {
    const newLawyer: Lawyer = {
      ...lawyer,
      id: `law_${Date.now()}`,
      role: 'lawyer',
      active_cases: 0,
      created_at: new Date().toISOString(),
    };
    setLawyers(prev => [...prev, newLawyer]);
  }

  function updateLawyer(id: string, patch: Partial<Lawyer>) {
    setLawyers(prev => prev.map(l => (l.id === id ? { ...l, ...patch } : l)));
  }

  function setLawyerStatus(id: string, status: Lawyer['status']) {
    setLawyers(prev => prev.map(l => (l.id === id ? { ...l, status } : l)));
  }

  return (
    <DocumentStoreContext.Provider
      value={{
        documents,
        lawyers,
        addDocument,
        assignDoc,
        approveDoc,
        rejectDoc,
        escalateDoc,
        deliverDoc,
        updateDraft,
        updateReviewNotes,
        addLawyer,
        updateLawyer,
        setLawyerStatus,
      }}
    >
      {children}
    </DocumentStoreContext.Provider>
  );
}

export function useDocumentStore() {
  const ctx = useContext(DocumentStoreContext);
  if (!ctx) throw new Error('useDocumentStore must be used within DocumentStoreProvider');
  return ctx;
}
