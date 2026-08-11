import React, { createContext, useContext, useState, useEffect } from 'react';
import { mockLawyers, type Lawyer } from '../../admin/mock/lawyers';

interface LawyerAuthContextValue {
  isAuthed: boolean;
  lawyer: Lawyer | null;
  login: (email: string, password: string) => boolean;
  logout: () => void;
}

const LawyerAuthContext = createContext<LawyerAuthContextValue | null>(null);

// TODO: replace with Supabase Auth + profiles.role === 'reviewer'
const REVIEWER_PASSWORD = 'Reviewer@123';
const SESSION_KEY = 'jw_reviewer_email';

export function LawyerAuthProvider({ children }: { children: React.ReactNode }) {
  const [lawyer, setLawyer] = useState<Lawyer | null>(null);

  // Restore session from sessionStorage after mount (avoids SSR hydration mismatch)
  useEffect(() => {
    const saved = window.sessionStorage.getItem(SESSION_KEY);
    if (saved) {
      const match = mockLawyers.find(l => l.email === saved);
      if (match) setLawyer(match);
    }
  }, []);

  function login(email: string, password: string) {
    if (password !== REVIEWER_PASSWORD) return false;
    const match = mockLawyers.find(l => l.email.toLowerCase() === email.toLowerCase());
    if (!match) return false;
    setLawyer(match);
    window.sessionStorage.setItem(SESSION_KEY, match.email);
    return true;
  }

  function logout() {
    setLawyer(null);
    window.sessionStorage.removeItem(SESSION_KEY);
  }

  return (
    <LawyerAuthContext.Provider value={{ isAuthed: lawyer !== null, lawyer, login, logout }}>
      {children}
    </LawyerAuthContext.Provider>
  );
}

export function useLawyerAuth() {
  const ctx = useContext(LawyerAuthContext);
  if (!ctx) throw new Error('useLawyerAuth must be used within LawyerAuthProvider');
  return ctx;
}
