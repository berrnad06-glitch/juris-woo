import React, { createContext, useContext } from 'react';
import { useDocumentStore } from '../../shared/context/DocumentStoreContext';
import { mockClients, type AdminClient } from '../mock/clients';
import type { JurisDocument, Lawyer } from '../../shared/types/document';

// Admin's job is routing and oversight, not legal review — approve/reject/
// escalate/deliver live exclusively in LawyerContext (see AUDIT.md Fix 3).
interface AdminContextValue {
  documents: JurisDocument[];
  clients: AdminClient[];
  lawyers: Lawyer[];
  assignDoc: (docId: string, lawyerId: string) => void;
  addLawyer: (lawyer: Omit<Lawyer, 'id' | 'role' | 'active_cases' | 'created_at'>) => void;
  updateLawyer: (id: string, patch: Partial<Lawyer>) => void;
  setLawyerStatus: (id: string, status: Lawyer['status']) => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const store = useDocumentStore();
  const clients = mockClients;

  function assignDoc(docId: string, lawyerId: string) {
    store.assignDoc(docId, lawyerId, 'Admin');
  }

  return (
    <AdminContext.Provider
      value={{
        documents: store.documents,
        clients,
        lawyers: store.lawyers,
        assignDoc,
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
