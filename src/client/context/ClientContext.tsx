import React, { createContext, useContext, useState } from 'react';
import type { ClientDocument } from '../mock/myDocuments';
import { mockMyDocuments } from '../mock/myDocuments';

interface ClientContextValue {
  documents: ClientDocument[];
}

const ClientContext = createContext<ClientContextValue | null>(null);

// TODO: replace with Supabase client SDK reads (RLS-scoped to authenticated user)
export function ClientProvider({ children }: { children: React.ReactNode }) {
  const [documents] = useState<ClientDocument[]>(mockMyDocuments);

  return (
    <ClientContext.Provider value={{ documents }}>
      {children}
    </ClientContext.Provider>
  );
}

export function useClient() {
  const ctx = useContext(ClientContext);
  if (!ctx) throw new Error('useClient must be used within ClientProvider');
  return ctx;
}
