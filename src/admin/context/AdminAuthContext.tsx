import React, { createContext, useContext, useState, useEffect } from 'react';

interface AdminAuthContextValue {
  isAuthed: boolean;
  isLoading: boolean;
  login: (password: string) => boolean;
  logout: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

// TODO: replace with Supabase Auth in production
const ADMIN_PASSWORD = 'Password@123';
const SESSION_KEY = 'jw_admin_session';

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthed, setIsAuthed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const saved = window.localStorage.getItem(SESSION_KEY);
    if (saved === '1') setIsAuthed(true);
    setIsLoading(false);
  }, []);

  function login(password: string) {
    const ok = password === ADMIN_PASSWORD;
    if (ok) {
      setIsAuthed(true);
      window.localStorage.setItem(SESSION_KEY, '1');
    }
    return ok;
  }

  function logout() {
    setIsAuthed(false);
    window.localStorage.removeItem(SESSION_KEY);
  }

  return (
    <AdminAuthContext.Provider value={{ isAuthed, isLoading, login, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used within AdminAuthProvider');
  return ctx;
}
