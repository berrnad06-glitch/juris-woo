import React, { createContext, useContext, useState, useEffect } from 'react';
import type { ClientUser } from '../mock/myDocuments';
import { CLIENT_PASSWORD, mockClientUsers } from '../mock/myDocuments';

interface ClientAuthContextValue {
  isAuthed: boolean;
  isLoading: boolean;
  user: ClientUser | null;
  login: (email: string, password: string) => boolean;
  logout: () => void;
}

const ClientAuthContext = createContext<ClientAuthContextValue | null>(null);

// TODO: replace with Supabase Auth session check.
const SESSION_KEY = 'jw_client_email';

export function ClientAuthProvider({ children }: { children: React.ReactNode }) {
  const [clientEmail, setClientEmail] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const saved = window.localStorage.getItem(SESSION_KEY);
    if (saved) setClientEmail(saved);
    setIsLoading(false);
  }, []);

  const user = clientEmail
    ? (mockClientUsers.find(u => u.email === clientEmail) ?? null)
    : null;

  function login(email: string, password: string): boolean {
    if (password !== CLIENT_PASSWORD) return false;
    const match = mockClientUsers.find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!match) return false;
    setClientEmail(match.email);
    window.localStorage.setItem(SESSION_KEY, match.email);
    return true;
  }

  function logout() {
    setClientEmail(null);
    window.localStorage.removeItem(SESSION_KEY);
  }

  return (
    <ClientAuthContext.Provider value={{ isAuthed: user !== null, isLoading, user, login, logout }}>
      {children}
    </ClientAuthContext.Provider>
  );
}

export function useClientAuth() {
  const ctx = useContext(ClientAuthContext);
  if (!ctx) throw new Error('useClientAuth must be used within ClientAuthProvider');
  return ctx;
}
