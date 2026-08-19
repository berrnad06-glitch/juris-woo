import React, { createContext, useContext } from 'react';
import { useDocumentStore } from '../../shared/context/DocumentStoreContext';
import { useAdminAuth } from '../../shared/context/AuthContext';
import { mockClients, type AdminClient } from '../mock/clients';
import type { JurisDocument, Lawyer } from '../../shared/types/document';

// Admin's primary job is routing and oversight — the lawyer's queue is where
// day-to-day approve/reject/escalate happens — but Admin can also step in
// on any case (override) and is the one who closes a case out once a
// lawyer has finished with it (deliverDoc).
interface AdminContextValue {
  documents: JurisDocument[];
  clients: AdminClient[];
  lawyers: Lawyer[];
  assignDoc: (docId: string, lawyerId: string) => void;
  approveDoc: (docId: string) => void;
  rejectDoc: (docId: string, reason: string) => void;
  escalateDoc: (docId: string, note: string) => void;
  deliverDoc: (docId: string) => void;
  addLawyer: (lawyer: Omit<Lawyer, 'id' | 'role' | 'active_cases' | 'created_at'>) => void;
  updateLawyer: (id: string, patch: Partial<Lawyer>) => void;
  setLawyerStatus: (id: string, status: Lawyer['status']) => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const store = useDocumentStore();
  const { admin } = useAdminAuth();
  const clients = mockClients;
  const actor = admin?.name ?? 'Admin';

  function assignDoc(docId: string, lawyerId: string) {
    store.assignDoc(docId, lawyerId, actor);
  }

  function approveDoc(docId: string) {
    store.approveDoc(docId, actor, 'admin');
  }

  function rejectDoc(docId: string, reason: string) {
    store.rejectDoc(docId, reason, actor, 'admin');
  }

  function escalateDoc(docId: string, note: string) {
    store.escalateDoc(docId, note, actor, 'admin');
  }

  function deliverDoc(docId: string) {
    store.deliverDoc(docId, actor);
  }

  return (
    <AdminContext.Provider
      value={{
        documents: store.documents,
        clients,
        lawyers: store.lawyers,
        assignDoc,
        approveDoc,
        rejectDoc,
        escalateDoc,
        deliverDoc,
        addLawyer: store.addLawyer,
        updateLawyer: store.updateLawyer,
        setLawyerStatus: store.setLawyerStatus,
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
