import React, { createContext, useContext, useState } from 'react';

interface AdminAuthContextValue {
  isAuthed: boolean;
  login: (password: string) => boolean;
  logout: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

// TODO: replace with Supabase Auth in production
const ADMIN_PASSWORD = 'Password@123';

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthed, setIsAuthed] = useState(false);

  function login(password: string) {
    const ok = password === ADMIN_PASSWORD;
    if (ok) setIsAuthed(true);
    return ok;
  }

  function logout() {
    setIsAuthed(false);
  }

  return (
    <AdminAuthContext.Provider value={{ isAuthed, login, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used within AdminAuthProvider');
  return ctx;
}
