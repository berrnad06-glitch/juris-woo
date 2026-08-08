import React, { createContext, useContext, useState } from 'react';
import { toast } from 'sonner';
import { mockDocuments, type AdminDocument, type DocStatus } from '../mock/documents';
import { mockClients, type AdminClient } from '../mock/clients';
import { mockLawyers, type Lawyer } from '../mock/lawyers';

interface AdminContextValue {
  documents: AdminDocument[];
  clients: AdminClient[];
  lawyers: Lawyer[];
  assignDoc: (docId: string, lawyerId: string) => void;
  startReview: (docId: string, lawyerId: string) => void;
  approveDoc: (docId: string) => void;
  rejectDoc: (docId: string, reason: string) => void;
  escalateDoc: (docId: string, note: string) => void;
  updateReviewNotes: (docId: string, notes: string) => void;
  deliverDoc: (docId: string) => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const [documents, setDocuments] = useState<AdminDocument[]>(mockDocuments);
  const clients = mockClients;
  const lawyers = mockLawyers;

  function patchDoc(id: string, patch: Partial<AdminDocument>) {
    setDocuments(prev => prev.map(d => (d.id === id ? { ...d, ...patch } : d)));
  }

  function assignDoc(docId: string, lawyerId: string) {
    patchDoc(docId, { assigned_to: lawyerId });
    const lawyer = lawyers.find(l => l.id === lawyerId);
    toast.success(`Assigned to ${lawyer?.name ?? lawyerId}`);
  }

  function startReview(docId: string, lawyerId: string) {
    patchDoc(docId, { assigned_to: lawyerId, status: 'in_review' });
    const lawyer = lawyers.find(l => l.id === lawyerId);
    toast.success(`Review started — assigned to ${lawyer?.name ?? lawyerId}`);
  }

  function approveDoc(docId: string) {
    patchDoc(docId, {
      status: 'approved',
      reviewed_at: new Date().toISOString(),
    });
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
    patchDoc(docId, {
      status: 'escalated',
      review_notes: note,
    });
    toast.warning('Escalated to partner');
  }

  function updateReviewNotes(docId: string, notes: string) {
    patchDoc(docId, { review_notes: notes });
  }

  function deliverDoc(docId: string) {
    patchDoc(docId, {
      status: 'delivered',
      delivered_at: new Date().toISOString(),
    });
    toast.success('Document delivered to client');
  }

  return (
    <AdminContext.Provider
      value={{
        documents,
        clients,
        lawyers,
        assignDoc,
        startReview,
        approveDoc,
        rejectDoc,
        escalateDoc,
        updateReviewNotes,
        deliverDoc,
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
