import React, { createContext, useContext, useState } from 'react';
import type { ClientUser } from '../mock/myDocuments';
import { mockClientUser } from '../mock/myDocuments';

interface ClientAuthContextValue {
  isAuthed: boolean;
  user: ClientUser | null;
  logout: () => void;
}

const ClientAuthContext = createContext<ClientAuthContextValue | null>(null);

// TODO: replace with Supabase Auth session check
export function ClientAuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthed, setIsAuthed] = useState(true);
  const [user] = useState<ClientUser>(mockClientUser);

  function logout() {
    setIsAuthed(false);
  }

  return (
    <ClientAuthContext.Provider value={{ isAuthed, user, logout }}>
      {children}
    </ClientAuthContext.Provider>
  );
}

export function useClientAuth() {
  const ctx = useContext(ClientAuthContext);
  if (!ctx) throw new Error('useClientAuth must be used within ClientAuthProvider');
  return ctx;
}
