import React, { createContext, useContext } from 'react';
import { useDocumentStore } from '../../shared/context/DocumentStoreContext';
import type { JurisDocument } from '../../shared/types/document';
import { useClientAuth } from '../../shared/context/AuthContext';

interface ClientContextValue {
  documents: JurisDocument[];
}

const ClientContext = createContext<ClientContextValue | null>(null);

export function ClientProvider({ children }: { children: React.ReactNode }) {
  const { documents } = useDocumentStore();
  const { user } = useClientAuth();

  const myDocuments = documents.filter(d => user && d.client.id === user.id);

  return (
    <ClientContext.Provider value={{ documents: myDocuments }}>
      {children}
    </ClientContext.Provider>
  );
}

export function useClient() {
  const ctx = useContext(ClientContext);
  if (!ctx) throw new Error('useClient must be used within ClientProvider');
  return ctx;
}
