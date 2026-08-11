import React, { createContext, useContext, useState, useEffect } from 'react';
import { useDocumentStore } from '../../shared/context/DocumentStoreContext';
import type { Lawyer } from '../../shared/types/document';

interface LawyerAuthContextValue {
  isAuthed: boolean;
  isLoading: boolean;
  lawyer: Lawyer | null;
  login: (email: string, password: string) => boolean;
  logout: () => void;
}

const LawyerAuthContext = createContext<LawyerAuthContextValue | null>(null);

// TODO: replace with Supabase Auth + profiles.role === 'reviewer'
// Auth is still a UI stub, deferred per this pass's scope — but the lawyer
// list itself now comes from the shared store so lawyers Admin creates can
// actually log in (see AUDIT.md Fix 9).
const REVIEWER_PASSWORD = 'Reviewer@123';
const SESSION_KEY = 'jw_reviewer_email';

export function LawyerAuthProvider({ children }: { children: React.ReactNode }) {
  const { lawyers } = useDocumentStore();
  const [lawyerEmail, setLawyerEmail] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const saved = window.localStorage.getItem(SESSION_KEY);
    if (saved) setLawyerEmail(saved);
    setIsLoading(false);
  }, []);

  const lawyer = lawyerEmail ? lawyers.find(l => l.email === lawyerEmail && l.status === 'active') ?? null : null;

  function login(email: string, password: string) {
    if (password !== REVIEWER_PASSWORD) return false;
    const match = lawyers.find(l => l.email.toLowerCase() === email.toLowerCase() && l.status === 'active');
    if (!match) return false;
    setLawyerEmail(match.email);
    window.localStorage.setItem(SESSION_KEY, match.email);
    return true;
  }

  function logout() {
    setLawyerEmail(null);
    window.localStorage.removeItem(SESSION_KEY);
  }

  return (
    <LawyerAuthContext.Provider value={{ isAuthed: lawyer !== null, isLoading, lawyer, login, logout }}>
      {children}
    </LawyerAuthContext.Provider>
  );
}

export function useLawyerAuth() {
  const ctx = useContext(LawyerAuthContext);
  if (!ctx) throw new Error('useLawyerAuth must be used within LawyerAuthProvider');
  return ctx;
}
