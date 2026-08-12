import React, { createContext, useContext } from 'react';
import { useDocumentStore } from '../../shared/context/DocumentStoreContext';
import type { JurisDocument } from '../../shared/types/document';
import { useLawyerAuth } from '../../shared/context/AuthContext';

interface LawyerContextValue {
  // Only this lawyer's own assigned documents — no unassigned-queue
  // visibility (Locked Decision: a document only becomes visible to a
  // specific lawyer once Admin explicitly assigns it).
  myActiveDocs: JurisDocument[];
  myCompletedDocs: JurisDocument[];
  getMyDoc: (docId: string) => JurisDocument | undefined;
  approveDoc: (docId: string) => void;
  rejectDoc: (docId: string, reason: string) => void;
  escalateDoc: (docId: string, note: string) => void;
  updateReviewNotes: (docId: string, notes: string) => void;
  updateDraft: (docId: string, draft: string) => void;
}

const LawyerContext = createContext<LawyerContextValue | null>(null);

export function LawyerProvider({ children }: { children: React.ReactNode }) {
  const { lawyer } = useLawyerAuth();
  const store = useDocumentStore();

  const myDocs = store.documents.filter(d => lawyer && d.assigned_to === lawyer.id);

  const myActiveDocs = myDocs.filter(d => d.status === 'in_review' || d.status === 'escalated');
  const myCompletedDocs = myDocs.filter(
    d => d.status === 'approved' || d.status === 'rejected' || d.status === 'delivered',
  );

  function getMyDoc(docId: string) {
    return myDocs.find(d => d.id === docId);
  }

  function approveDoc(docId: string) {
    if (!lawyer) return;
    store.approveDoc(docId, lawyer.name);
  }

  function rejectDoc(docId: string, reason: string) {
    if (!lawyer) return;
    store.rejectDoc(docId, reason, lawyer.name);
  }

  function escalateDoc(docId: string, note: string) {
    if (!lawyer) return;
    store.escalateDoc(docId, note, lawyer.name);
  }

  function updateReviewNotes(docId: string, notes: string) {
    store.updateReviewNotes(docId, notes);
  }

  function updateDraft(docId: string, draft: string) {
    store.updateDraft(docId, draft);
  }

  return (
    <LawyerContext.Provider
      value={{
        myActiveDocs,
        myCompletedDocs,
        getMyDoc,
        approveDoc,
        rejectDoc,
        escalateDoc,
        updateReviewNotes,
        updateDraft,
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
