import React, { createContext, useContext, useState } from 'react';
import { toast } from 'sonner';
import { mockDocuments, type AdminDocument } from '../../admin/mock/documents';
import { useLawyerAuth } from './LawyerAuthContext';

interface LawyerContextValue {
  allDocs: AdminDocument[];
  myActiveDocs: AdminDocument[];
  myCompletedDocs: AdminDocument[];
  takeCase: (docId: string) => void;
  approveDoc: (docId: string) => void;
  rejectDoc: (docId: string, reason: string) => void;
  escalateDoc: (docId: string, note: string) => void;
  updateReviewNotes: (docId: string, notes: string) => void;
}

const LawyerContext = createContext<LawyerContextValue | null>(null);

export function LawyerProvider({ children }: { children: React.ReactNode }) {
  const { lawyer } = useLawyerAuth();
  const [documents, setDocuments] = useState<AdminDocument[]>(mockDocuments);

  function patchDoc(id: string, patch: Partial<AdminDocument>) {
    setDocuments(prev => prev.map(d => (d.id === id ? { ...d, ...patch } : d)));
  }

  // Docs assigned to this lawyer (in active states)
  const myActiveDocs = documents.filter(d => {
    if (!lawyer) return false;
    if (d.status === 'pending_review') return true; // all unassigned visible to all reviewers
    if (d.assigned_to !== lawyer.id) return false;
    return d.status === 'in_review' || d.status === 'escalated';
  });

  // Docs completed by this lawyer
  const myCompletedDocs = documents.filter(d => {
    if (!lawyer) return false;
    if (d.assigned_to !== lawyer.id) return false;
    return d.status === 'approved' || d.status === 'rejected' || d.status === 'delivered';
  });

  function takeCase(docId: string) {
    if (!lawyer) return;
    patchDoc(docId, { assigned_to: lawyer.id, status: 'in_review' });
    toast.success('Case taken — marked as In Review');
  }

  function approveDoc(docId: string) {
    patchDoc(docId, { status: 'approved', reviewed_at: new Date().toISOString() });
    toast.success('Document approved');
  }

  function rejectDoc(docId: string, reason: string) {
    patchDoc(docId, {
      status: 'rejected',
      review_notes: reason,
      reviewed_at: new Date().toISOString(),
    });
    toast.error('Document rejected');
  }

  function escalateDoc(docId: string, note: string) {
    patchDoc(docId, { status: 'escalated', review_notes: note });
    toast.warning('Escalated to partner');
  }

  function updateReviewNotes(docId: string, notes: string) {
    patchDoc(docId, { review_notes: notes });
  }

  return (
    <LawyerContext.Provider value={{
      allDocs: documents,
      myActiveDocs,
      myCompletedDocs,
      takeCase,
      approveDoc,
      rejectDoc,
      escalateDoc,
      updateReviewNotes,
    }}>
      {children}
    </LawyerContext.Provider>
  );
}

export function useLawyer() {
  const ctx = useContext(LawyerContext);
  if (!ctx) throw new Error('useLawyer must be used within LawyerProvider');
  return ctx;
}
